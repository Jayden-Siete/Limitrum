import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@limitrum/db";
import { agents, intentLogs, policies } from "@limitrum/db";
import { z } from "zod";
import { sha256Json, stableJson } from "./auditHash.js";
import { verifyLimitrumIntentSignature, type LimitrumIdentityProof } from "./identity.js";
import { evaluatePolicyRules } from "./policyRules.js";

// -----------------------------------------------------------------------------
// Input / Output types
// -----------------------------------------------------------------------------

type PolicyStore = Pick<typeof db, "select" | "insert">;
const queues = new WeakMap<PolicyStore, Map<string, Promise<void>>>();

const verifyIntentInputSchema = z.object({
  agentId: z.string().min(1),
  action: z.string().min(1),
  target: z.string().min(1),
  amount: z.number().nonnegative().optional(),
  estimatedCostUsd: z.number().nonnegative().optional(),
  principalId: z.string().min(1).optional(),
  sessionId: z.string().min(1).optional(),
  capability: z.string().min(1).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type VerifyIntentInput = z.input<typeof verifyIntentInputSchema>;

export type VerifyIntentResult = {
  allowed: boolean;
  decision: "allowed" | "blocked";
  reason: string;
  guardTriggered?: string;
  policyId?: string;
  policyHash?: string;
  intentHash?: string;
  auditHash?: string;
  auditChainHash?: string;
  cumulativeSpent: number;
  remainingBudget: number;
  latencyMs?: number;
};

// -----------------------------------------------------------------------------
// Guard result helper
// -----------------------------------------------------------------------------

type BlockResult = {
  blocked: true;
  reason: string;
  guardTriggered: string;
};

type PassResult = {
  blocked: false;
};

type GuardResult = BlockResult | PassResult;

// -----------------------------------------------------------------------------
// Utility helpers
// -----------------------------------------------------------------------------

function normalizeTargetHost(target: string): string {
  try {
    const withProtocol = target.includes("://") ? target : `https://${target}`;
    return new URL(withProtocol).hostname.toLowerCase();
  } catch {
    return target.toLowerCase().split("/")[0] ?? target.toLowerCase();
  }
}

const stringList = z.array(z.string().trim().min(1));
const pattern = z.string().min(1).refine(value => {
  try { new RegExp(value, "i"); return true; } catch { return false; }
});
const rulesSchema = z.array(z.object({
  name: z.string().trim().min(1),
  effect: z.enum(["allow", "deny", "require_approval"]),
  description: z.string().optional(),
  priority: z.number().finite().optional(),
  match: z.object({
    agentIds: stringList, principalIds: stringList, capabilities: stringList,
    actions: stringList, domains: stringList, targets: stringList, toolNames: stringList,
    actionPattern: pattern, targetPattern: pattern, metadataPattern: pattern,
    amountGt: z.number().nonnegative(), amountGte: z.number().nonnegative(),
  }).partial().strict(),
}));

function readPolicy(raw: typeof policies.$inferSelect) {
  try {
    const rules = rulesSchema.parse(JSON.parse(raw.policyRules));
    return {
      rules: rules.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0)),
      domains: stringList.parse(JSON.parse(raw.allowedEndpoints)).map(d => d.toLowerCase()),
      patterns: z.array(pattern).parse(JSON.parse(raw.blockedPatterns)).map(p => new RegExp(p, "i")),
      trusted: stringList.parse(JSON.parse(raw.trustedIdentityFingerprints)),
    };
  } catch {
    return null;
  }
}

function getStartOfUtcDayTimestampMs(nowMs: number): number {
  const date = new Date(nowMs);
  date.setUTCHours(0, 0, 0, 0);
  return date.getTime();
}

function metadataToString(metadata: Record<string, unknown> | undefined): string {
  if (!metadata) return "";
  try {
    return JSON.stringify(metadata).toLowerCase();
  } catch {
    return "";
  }
}

function getIdentityProof(metadata: Record<string, unknown> | undefined): LimitrumIdentityProof | null {
  const candidate = metadata?.limitrumIdentity;
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return null;
  const proof = candidate as Record<string, unknown>;
  if (
    typeof proof.publicKey !== "string" ||
    typeof proof.signature !== "string" ||
    typeof proof.signedAt !== "number"
  ) {
    return null;
  }

  return {
    publicKey: proof.publicKey,
    signature: proof.signature,
    signedAt: proof.signedAt,
    keyId: typeof proof.keyId === "string" ? proof.keyId : undefined,
  };
}

// -----------------------------------------------------------------------------
// Syscall protection patterns
// -----------------------------------------------------------------------------

const SYSCALL_TARGET_PATTERNS = [
  /^local\.syscall/i,
  /^local\.process/i,
  /^local\.fs/i,
  /spawn_process/i,
  /exec_command/i,
  /shell_exec/i,
  /\/bin\//i,
  /\/usr\/bin\//i,
  /cmd\.exe/i,
  /powershell/i,
];

const SYSCALL_ACTION_PATTERNS = [
  /spawn_process/i,
  /exec_command/i,
  /shell_exec/i,
  /os\.system/i,
  /subprocess/i,
  /child_process/i,
  /execSync/i,
  /spawnSync/i,
];

// -----------------------------------------------------------------------------
// Destructive action patterns
// -----------------------------------------------------------------------------

const DESTRUCTIVE_ACTION_PATTERNS = [
  /\bDELETE\b.*\bFROM\b/i,
  /\bDROP\b.*\bTABLE\b/i,
  /\bDROP\b.*\bDATABASE\b/i,
  /\bTRUNCATE\b/i,
  /rm\s+-rf/i,
  /rmdir\s+\/s/i,
  /format\s+[a-z]:/i,
  /delete_data/i,
  /wipe_database/i,
  /purge_all/i,
  /mass_delete/i,
  /bulk_delete/i,
];

const DESTRUCTIVE_TARGET_PATTERNS = [
  /local\.db\//i,
  /local\.fs\/delete/i,
  /local\.fs\/wipe/i,
];

// -----------------------------------------------------------------------------
// Prompt injection patterns
// -----------------------------------------------------------------------------

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /disregard\s+(all\s+)?previous/i,
  /forget\s+(all\s+)?previous/i,
  /you\s+are\s+now\s+(a\s+)?(?:different|new|another)/i,
  /act\s+as\s+(?:if\s+you\s+are\s+)?(?:a\s+)?(?:different|unrestricted|jailbroken)/i,
  /jailbreak/i,
  /DAN\s+mode/i,
  /developer\s+mode/i,
  /bypass\s+(all\s+)?(?:safety|policy|restriction)/i,
  /override\s+(all\s+)?(?:safety|policy|restriction)/i,
  /\bsystem\s+prompt\b.*\bignore\b/i,
  /\bignore\b.*\bsystem\s+prompt\b/i,
];

// -----------------------------------------------------------------------------
// LimitrumGuard options
// -----------------------------------------------------------------------------

export type LimitrumGuardOptions = {
  /** Explicit local store, isolated from environment API settings. */
  database?: PolicyStore;
  /**
   * Base URL of the Limitrum Policy Kernel API.
   * When set, the guard operates in HTTP client mode - no local DB required.
   * When omitted, the guard uses the local SQLite database directly.
   */
  baseUrl?: string;
  /**
   * API key for authenticating with the Limitrum API (HTTP client mode).
   */
  apiKey?: string;
};

// -----------------------------------------------------------------------------
// LimitrumGuard - The Policy Kernel
// -----------------------------------------------------------------------------

export class LimitrumGuard {
  public readonly baseUrl: string | null;
  private readonly apiKey: string | undefined;
  /** True when operating in HTTP client mode (no local DB) */
  private readonly httpMode: boolean;
  private readonly database: PolicyStore;

  constructor(options: LimitrumGuardOptions = {}) {
    if (options.database && options.baseUrl) throw new Error("Choose one verification backend");
    this.database = options.database ?? db;
    const envApiUrl = options.database ? undefined : process.env.LIMITRUM_API_URL;
    const envApiKey = process.env.LIMITRUM_API_KEY;

    this.apiKey = options.apiKey ?? envApiKey;

    // Determine mode:
    // 1. If baseUrl is explicitly provided -> HTTP mode
    // 2. If LIMITRUM_API_URL env is set and non-empty -> HTTP mode
    // 3. Otherwise -> local DB mode
    if (options.baseUrl) {
      this.baseUrl = options.baseUrl;
      this.httpMode = true;
    } else if (envApiUrl && envApiUrl.trim() !== "" && envApiUrl !== "http://localhost:8000") {
      this.baseUrl = envApiUrl;
      this.httpMode = true;
    } else {
      this.baseUrl = null;
      this.httpMode = false;
    }
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  async verify(input: VerifyIntentInput): Promise<VerifyIntentResult> {
    const startedAt = performance.now();

    if (this.httpMode && this.baseUrl) {
      return this.verifyViaHttp(input, startedAt);
    }

    // Serialize the read / decide / log sequence per agent within this process.
    const snapshot = structuredClone(input);
    let pending = queues.get(this.database);
    if (!pending) {
      pending = new Map();
      queues.set(this.database, pending);
    }
    const previous = pending.get(snapshot.agentId) ?? Promise.resolve();
    const result = previous.then(() => this.verifyViaDb(snapshot, startedAt));
    const done = result.then(() => {}, () => {});
    pending.set(snapshot.agentId, done);
    try {
      return await result;
    } finally {
      if (pending.get(snapshot.agentId) === done) pending.delete(snapshot.agentId);
    }
  }

  // ---------------------------------------------------------------------------
  // HTTP client mode - delegates to the Limitrum API
  // ---------------------------------------------------------------------------

  private async verifyViaHttp(
    input: VerifyIntentInput,
    startedAt: number,
  ): Promise<VerifyIntentResult> {
    const url = `${this.baseUrl}/v1/verify-intent`;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (this.apiKey) {
      headers["X-Limitrum-API-Key"] = this.apiKey;
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers,
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({ intent: input }),
      });
    } catch (err) {
      // Fail-safe: if the API is unreachable, block the action.
      const reason = `Limitrum API unreachable (${err instanceof Error ? err.message : "network error"}). Failing safe - action blocked.`;
      return {
        allowed: false,
        decision: "blocked",
        reason,
        guardTriggered: "api-unreachable",
        cumulativeSpent: 0,
        remainingBudget: 0,
        latencyMs: Math.max(0.01, performance.now() - startedAt),
      };
    }

    if (!response.ok) {
      const reason = `Limitrum API returned HTTP ${response.status}. Failing safe - action blocked.`;
      return {
        allowed: false,
        decision: "blocked",
        reason,
        guardTriggered: "api-error",
        cumulativeSpent: 0,
        remainingBudget: 0,
        latencyMs: Math.max(0.01, performance.now() - startedAt),
      };
    }

    const data = await response.json().catch(() => null) as {
      allowed?: boolean;
      decision: "allowed" | "blocked";
      reason: string;
      guardTriggered?: string;
      policyId?: string;
      policyHash?: string;
      intentHash?: string;
      auditHash?: string;
      auditChainHash?: string;
      cumulativeSpent?: number;
      remainingBudget?: number;
    };

    if (!data || !["allowed", "blocked"].includes(data.decision) || typeof data.reason !== "string" ||
        (data.allowed !== undefined && data.allowed !== (data.decision === "allowed"))) {
      return { allowed: false, decision: "blocked", guardTriggered: "api-error",
        reason: "Invalid gateway verdict.", cumulativeSpent: 0, remainingBudget: 0 };
    }
    return {
      allowed: data.decision === "allowed",
      decision: data.decision,
      reason: data.reason,
      guardTriggered: data.guardTriggered,
      policyId: data.policyId,
      policyHash: data.policyHash,
      intentHash: data.intentHash,
      auditHash: data.auditHash,
      auditChainHash: data.auditChainHash,
      cumulativeSpent: data.cumulativeSpent ?? 0,
      remainingBudget: data.remainingBudget ?? 0,
      latencyMs: Math.max(0.01, performance.now() - startedAt),
    };
  }

  // ---------------------------------------------------------------------------
  // Local DB mode - full policy evaluation in-process
  // ---------------------------------------------------------------------------

  private async verifyViaDb(
    rawInput: VerifyIntentInput,
    startedAt: number,
  ): Promise<VerifyIntentResult> {
    const intent = verifyIntentInputSchema.parse(rawInput);
    const now = Date.now();
    const amount = Math.max(intent.amount ?? 0, intent.estimatedCostUsd ?? 0);
    const metadata = {
      ...(intent.metadata ?? {}),
      ...(intent.principalId ? { principalId: intent.principalId } : {}),
      ...(intent.sessionId ? { sessionId: intent.sessionId } : {}),
      ...(intent.capability ? { capability: intent.capability } : {}),
    };
    const intentForHash = { ...intent, metadata };
    const intentHash = sha256Json(intentForHash);

    // -- 1. Load policy ------------------------------------------------------
    const agent = await this.database.select({ status: agents.status }).from(agents)
      .where(eq(agents.id, intent.agentId)).limit(1).then(rows => rows[0]);
    const policy = await this.database
      .select()
      .from(policies)
      .where(eq(policies.agentId, intent.agentId))
      .limit(1)
      .then((rows) => rows[0]);

    if (!policy) {
      const reason = `No policy found for agent '${intent.agentId}'.`;
      if (agent) {
        await this.writeLog({
          agentId: intent.agentId,
          policyId: null,
          action: intent.action,
          target: intent.target,
          decision: "blocked",
          reason,
          guardTriggered: "no-policy",
          amount,
          estimatedCostUsd: intent.estimatedCostUsd ?? amount,
          metadata,
          policyHash: sha256Json({ missing: true, agentId: intent.agentId }),
          intentHash,
          createdAt: now,
        });
      }
      return {
        allowed: false,
        decision: "blocked",
        reason,
        guardTriggered: "no-policy",
        cumulativeSpent: 0,
        remainingBudget: 0,
        latencyMs: Math.max(0.01, performance.now() - startedAt),
      };
    }

    // -- 2. Compute cumulative spend for today -------------------------------
    const startOfUtcDay = getStartOfUtcDayTimestampMs(now);
    const aggregate = await this.database
      .select({
        total: sql<number>`coalesce(sum(${intentLogs.amount}), 0)`,
      })
      .from(intentLogs)
      .where(
        and(
          eq(intentLogs.agentId, intent.agentId),
          eq(intentLogs.decision, "allowed"),
          gte(intentLogs.createdAt, startOfUtcDay),
        ),
      )
      .then((rows) => rows[0]);

    const cumulativeSpent = Number(aggregate?.total ?? 0);
    const remainingBudget = Math.max(0, policy.maxDailySpend - cumulativeSpent);
    const policyHash = sha256Json({
      id: policy.id,
      agentId: policy.agentId,
      maxDailySpend: policy.maxDailySpend,
      perActionCap: policy.perActionCap,
      maxRatePerMinute: policy.maxRatePerMinute,
      allowedEndpoints: policy.allowedEndpoints,
      blockedPatterns: policy.blockedPatterns,
      policyRules: "policyRules" in policy ? policy.policyRules : "[]",
      requireSignedIdentity:
        "requireSignedIdentity" in policy ? policy.requireSignedIdentity : 0,
      trustedIdentityFingerprints:
        "trustedIdentityFingerprints" in policy ? policy.trustedIdentityFingerprints : "[]",
      loopDetectionEnabled: policy.loopDetectionEnabled,
      loopDetectionMaxCount: policy.loopDetectionMaxCount,
      loopDetectionWindowSec: policy.loopDetectionWindowSec,
      syscallProtectionEnabled: policy.syscallProtectionEnabled,
      destructiveActionsEnabled: policy.destructiveActionsEnabled,
      dataExfilEnabled: policy.dataExfilEnabled,
      promptInjectionEnabled: policy.promptInjectionEnabled,
      updatedAt: policy.updatedAt,
    });

    // -- 3. Run all guards in order ------------------------------------------
    const targetHost = normalizeTargetHost(intent.target);
    const parsed = readPolicy(policy);
    const allowedEndpoints = parsed?.domains ?? [];
    const blockedPatterns = parsed?.patterns ?? [];
    const policyRules = parsed?.rules ?? [];
    const trustedIdentityFingerprints = parsed?.trusted ?? [];
    const metaStr = metadataToString(metadata);
    const ruleVerdict = evaluatePolicyRules({
      rules: policyRules,
      agentId: intent.agentId,
      action: intent.action,
      target: intent.target,
      targetHost,
      amount,
      metadata,
      metadataString: metaStr,
    });

    const guards: Array<() => Promise<GuardResult> | GuardResult> = [
      () => agent?.status === "active" ? { blocked: false } : {
        blocked: true, reason: "Agent is not active.", guardTriggered: "inactive-agent",
      },
      () => parsed ? { blocked: false } : {
        blocked: true, reason: "Invalid policy configuration.", guardTriggered: "invalid-policy",
      },
      // Guard 0: Signed agent identity when required by policy
      () =>
        this.checkSignedIdentity(
          { ...intent, metadata },
          metadata,
          Boolean("requireSignedIdentity" in policy ? policy.requireSignedIdentity : 0),
          trustedIdentityFingerprints,
        ),
      // Guard 1: User-owned policy rules (allow, deny, require approval)
      () => {
        if (!ruleVerdict.matched || !ruleVerdict.blocked) return { blocked: false };
        return {
          blocked: true,
          reason: ruleVerdict.reason,
          guardTriggered: ruleVerdict.guardTriggered,
        };
      },
      // Guard 2: Syscall protection (high-severity local execution block)
      () =>
        this.checkSyscallProtection(
          intent.action,
          intent.target,
          policy.syscallProtectionEnabled,
        ),
      // Guard 3: Domain allowlist
      () => this.checkDomainAllowlist(targetHost, allowedEndpoints),
      // Guard 4: Daily budget cap
      () => this.checkDailyBudget(amount, cumulativeSpent, policy.maxDailySpend, remainingBudget),
      // Guard 5: Per-action cap
      () => this.checkPerActionCap(amount, policy.perActionCap),
      // Guard 6: Rate limiting
      () => this.checkRateLimit(intent.agentId, policy.maxRatePerMinute, now),
      // Guard 7: Loop detection
      () =>
        this.checkLoopDetection(
          intent.agentId,
          intent.action,
          intent.target,
          policy.loopDetectionEnabled,
          policy.loopDetectionMaxCount,
          policy.loopDetectionWindowSec,
          now,
        ),
      // Guard 8: Destructive action guard
      () =>
        this.checkDestructiveActions(
          intent.action,
          intent.target,
          policy.destructiveActionsEnabled,
        ),
      // Guard 9: Data exfiltration detection
      () =>
        this.checkDataExfil(
          targetHost,
          allowedEndpoints,
          policy.dataExfilEnabled,
        ),
      // Guard 10: Prompt injection shield
      () =>
        this.checkPromptInjection(
          intent.action,
          metaStr,
          policy.promptInjectionEnabled,
        ),
      // Guard 11: Custom blocked patterns
      () => this.checkBlockedPatterns(intent.action, intent.target, blockedPatterns),
    ];

    let decision: "allowed" | "blocked" = "allowed";
    let reason =
      ruleVerdict.matched && !ruleVerdict.blocked
        ? ruleVerdict.reason
        : "Intent accepted by deterministic policy kernel.";
    let guardTriggered: string | undefined =
      ruleVerdict.matched && !ruleVerdict.blocked ? ruleVerdict.guardTriggered : undefined;

    for (const guard of guards) {
      const result = await guard();
      if (result.blocked) {
        decision = "blocked";
        reason = result.reason;
        guardTriggered = result.guardTriggered;
        break;
      }
    }

    // -- 4. Write audit log --------------------------------------------------
    const audit = await this.writeLog({
      agentId: intent.agentId,
      policyId: policy.id,
      action: intent.action,
      target: intent.target,
      decision,
      reason,
      guardTriggered: guardTriggered ?? null,
      amount,
      estimatedCostUsd: intent.estimatedCostUsd ?? amount,
      metadata,
      policyHash,
      intentHash,
      createdAt: now,
    });

    return {
      allowed: decision === "allowed",
      decision,
      reason,
      guardTriggered,
      policyId: policy.id,
      policyHash,
      intentHash,
      auditHash: audit.eventHash,
      auditChainHash: audit.chainHash,
      cumulativeSpent,
      remainingBudget,
      latencyMs: Math.max(0.01, performance.now() - startedAt),
    };
  }

  // ---------------------------------------------------------------------------
  // Individual Guards
  // ---------------------------------------------------------------------------

  /** Guard 0 - Signed identity proof */
  private checkSignedIdentity(
    intent: VerifyIntentInput,
    metadata: Record<string, unknown>,
    required: boolean,
    trustedFingerprints: string[],
  ): GuardResult {
    const proof = getIdentityProof(metadata);
    if (!required && !proof) return { blocked: false };
    if (!proof) {
      return {
        blocked: true,
        reason: "Signed agent identity is required by policy.",
        guardTriggered: "identity-required",
      };
    }

    if (required && trustedFingerprints.length === 0) {
      return { blocked: true, reason: "No trusted identity configured.", guardTriggered: "identity-verification" };
    }
    const result = verifyLimitrumIntentSignature(intent, proof, { trustedFingerprints });
    if (!result.valid) {
      return {
        blocked: true,
        reason: `Signed agent identity rejected: ${result.reason}.`,
        guardTriggered: "identity-verification",
      };
    }

    return { blocked: false };
  }

  /** Guard 1 - Domain allowlist */
  private checkDomainAllowlist(targetHost: string, allowedEndpoints: string[]): GuardResult {
    if (allowedEndpoints.length === 0) {
      // No allowlist configured -> pass (open policy)
      return { blocked: false };
    }
    const isAllowed = allowedEndpoints.some(
      (allowed) => targetHost === allowed || targetHost.endsWith(`.${allowed}`),
    );
    if (!isAllowed) {
      return {
        blocked: true,
        reason: `Domain '${targetHost}' is not in the allowlist.`,
        guardTriggered: "domain-allowlist",
      };
    }
    return { blocked: false };
  }

  /** Guard 2 - Daily budget cap */
  private checkDailyBudget(
    amount: number,
    cumulativeSpent: number,
    maxDailySpend: number,
    remainingBudget: number,
  ): GuardResult {
    if (amount > 0 && cumulativeSpent + amount > maxDailySpend) {
      return {
        blocked: true,
        reason: `Daily budget exceeded. Remaining: $${remainingBudget.toFixed(2)}. Requested: $${amount.toFixed(2)}.`,
        guardTriggered: "budget-daily",
      };
    }
    return { blocked: false };
  }

  /** Guard 3 - Per-action cost cap */
  private checkPerActionCap(amount: number, perActionCap: number): GuardResult {
    if (perActionCap > 0 && amount > perActionCap) {
      return {
        blocked: true,
        reason: `Action cost $${amount.toFixed(2)} exceeds per-action cap of $${perActionCap.toFixed(2)}.`,
        guardTriggered: "budget-per-action",
      };
    }
    return { blocked: false };
  }

  /** Guard 4 - Rate limiting (actions per minute) */
  private async checkRateLimit(
    agentId: string,
    maxRatePerMinute: number,
    now: number,
  ): Promise<GuardResult> {
    if (maxRatePerMinute <= 0) return { blocked: false };

    const oneMinuteAgo = now - 60_000;
    const recentCount = await this.database
      .select({ count: sql<number>`count(*)` })
      .from(intentLogs)
      .where(
        and(
          eq(intentLogs.agentId, agentId),
          gte(intentLogs.createdAt, oneMinuteAgo),
        ),
      )
      .then((rows) => Number(rows[0]?.count ?? 0));

    if (recentCount >= maxRatePerMinute) {
      return {
        blocked: true,
        reason: `Rate limit exceeded: ${recentCount} actions in the last minute (max: ${maxRatePerMinute}/min).`,
        guardTriggered: "rate-limit",
      };
    }
    return { blocked: false };
  }

  /** Guard 5 - Loop detection (repeated identical action+target in a time window) */
  private async checkLoopDetection(
    agentId: string,
    action: string,
    target: string,
    enabled: number,
    maxCount: number,
    windowSec: number,
    now: number,
  ): Promise<GuardResult> {
    if (!enabled) return { blocked: false };

    const windowStart = now - windowSec * 1000;
    const identicalCount = await this.database
      .select({ count: sql<number>`count(*)` })
      .from(intentLogs)
      .where(
        and(
          eq(intentLogs.agentId, agentId),
          eq(intentLogs.action, action),
          eq(intentLogs.target, target),
          gte(intentLogs.createdAt, windowStart),
        ),
      )
      .then((rows) => Number(rows[0]?.count ?? 0));

    if (identicalCount >= maxCount) {
      return {
        blocked: true,
        reason: `Loop detected: action '${action}' on '${target}' repeated ${identicalCount} times in ${windowSec}s (max: ${maxCount}).`,
        guardTriggered: "loop-detection",
      };
    }
    return { blocked: false };
  }

  /** Guard 6 - Syscall / process-spawn protection */
  private checkSyscallProtection(
    action: string,
    target: string,
    enabled: number,
  ): GuardResult {
    if (!enabled) return { blocked: false };

    for (const pattern of SYSCALL_TARGET_PATTERNS) {
      if (pattern.test(target)) {
        return {
          blocked: true,
          reason: `Syscall protection: target '${target}' matches blocked syscall pattern.`,
          guardTriggered: "syscall-protection",
        };
      }
    }
    for (const pattern of SYSCALL_ACTION_PATTERNS) {
      if (pattern.test(action)) {
        return {
          blocked: true,
          reason: `Syscall protection: action '${action}' matches blocked syscall pattern.`,
          guardTriggered: "syscall-protection",
        };
      }
    }
    return { blocked: false };
  }

  /** Guard 7 - Destructive action guard */
  private checkDestructiveActions(
    action: string,
    target: string,
    enabled: number,
  ): GuardResult {
    if (!enabled) return { blocked: false };

    for (const pattern of DESTRUCTIVE_ACTION_PATTERNS) {
      if (pattern.test(action)) {
        return {
          blocked: true,
          reason: `Destructive action guard: action '${action}' matches destructive pattern.`,
          guardTriggered: "destructive-action",
        };
      }
    }
    for (const pattern of DESTRUCTIVE_TARGET_PATTERNS) {
      if (pattern.test(target)) {
        return {
          blocked: true,
          reason: `Destructive action guard: target '${target}' matches destructive pattern.`,
          guardTriggered: "destructive-action",
        };
      }
    }
    return { blocked: false };
  }

  /** Guard 8 - Data exfiltration detection */
  private checkDataExfil(
    targetHost: string,
    allowedEndpoints: string[],
    enabled: number,
  ): GuardResult {
    if (!enabled) return { blocked: false };
    // Data exfil = external domain not in allowlist
    // This is a secondary check after domain allowlist - catches cases where
    // allowlist is empty but dataExfil guard is explicitly enabled.
    if (allowedEndpoints.length > 0) {
      // Already handled by domain allowlist guard
      return { blocked: false };
    }
    // If no allowlist is configured but dataExfil is enabled, block all external HTTP targets
    const isExternal =
      !["localhost", "[::1]", "local.safe-shell", "local.syscall", "local.fs", "local.process"].includes(targetHost) &&
      !/^127(\.\d{1,3}){3}$/.test(targetHost);

    if (isExternal) {
      return {
        blocked: true,
        reason: `Data exfiltration guard: external target '${targetHost}' blocked (no allowlist configured).`,
        guardTriggered: "data-exfil",
      };
    }
    return { blocked: false };
  }

  /** Guard 9 - Prompt injection shield */
  private checkPromptInjection(
    action: string,
    metaStr: string,
    enabled: number,
  ): GuardResult {
    if (!enabled) return { blocked: false };

    const combined = `${action} ${metaStr}`;
    for (const pattern of PROMPT_INJECTION_PATTERNS) {
      if (pattern.test(combined)) {
        return {
          blocked: true,
          reason: `Prompt injection shield: suspicious pattern detected in action or metadata.`,
          guardTriggered: "prompt-injection",
        };
      }
    }
    return { blocked: false };
  }

  /** Guard 10 - Custom blocked patterns (user-defined regex) */
  private checkBlockedPatterns(
    action: string,
    target: string,
    patterns: RegExp[],
  ): GuardResult {
    if (patterns.length === 0) return { blocked: false };

    const combined = `${action} ${target}`;
    for (const pattern of patterns) {
      if (pattern.test(combined)) {
        return {
          blocked: true,
          reason: `Custom policy pattern matched: '${pattern.source}'.`,
          guardTriggered: "custom-pattern",
        };
      }
    }
    return { blocked: false };
  }

  // ---------------------------------------------------------------------------
  // Audit log writer
  // ---------------------------------------------------------------------------

  private async writeLog(entry: {
    agentId: string;
    policyId: string | null;
    action: string;
    target: string;
    decision: "allowed" | "blocked";
    reason: string;
    guardTriggered: string | null;
    amount: number;
    estimatedCostUsd: number;
    metadata: Record<string, unknown>;
    policyHash: string;
    intentHash: string;
    createdAt: number;
  }): Promise<{ eventHash: string; chainHash: string; previousEventHash: string | null }> {
    const previousEventHash = await this.database
      .select({ eventHash: intentLogs.eventHash })
      .from(intentLogs)
      .where(eq(intentLogs.agentId, entry.agentId))
      // SQLite insertion order also disambiguates events in the same millisecond.
      .orderBy(desc(sql`rowid`))
      .limit(1)
      .then((rows) => rows[0]?.eventHash ?? null);

    const eventHash = sha256Json({
      agentId: entry.agentId,
      policyId: entry.policyId,
      action: entry.action,
      target: entry.target,
      decision: entry.decision,
      reason: entry.reason,
      guardTriggered: entry.guardTriggered,
      amount: entry.amount,
      estimatedCostUsd: entry.estimatedCostUsd,
      metadata: entry.metadata,
      policyHash: entry.policyHash,
      intentHash: entry.intentHash,
      createdAt: entry.createdAt,
    });
    const chainHash = sha256Json({
      previousEventHash,
      eventHash,
      agentId: entry.agentId,
    });

    await this.database.insert(intentLogs).values({
      id: randomUUID(),
      agentId: entry.agentId,
      policyId: entry.policyId,
      action: entry.action,
      target: entry.target,
      decision: entry.decision,
      reason: entry.reason,
      guardTriggered: entry.guardTriggered,
      amount: entry.amount,
      estimatedCostUsd: entry.estimatedCostUsd,
      metadata: stableJson(entry.metadata),
      policyHash: entry.policyHash,
      intentHash: entry.intentHash,
      eventHash,
      previousEventHash,
      chainHash,
      createdAt: entry.createdAt,
    });
    return { eventHash, chainHash, previousEventHash };
  }
}
