#!/usr/bin/env node
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { Command } from "commander";
import YAML from "yaml";
import {
  LimitrumGuard,
  createLimitrumIdentity,
  fingerprintPublicKey,
  signLimitrumIntent,
} from "@limitrum/sdk";
import {
  agents,
  db,
  intentLogs,
  organizations,
  policies,
  eq,
  desc,
  and,
  gte,
  sql,
  bootstrapSchema,
} from "@limitrum/db";

// ── Program setup ─────────────────────────────────────────────────────────────

const program = new Command();
const guard = new LimitrumGuard();
const projectConfigFile = "limitrum.config.json";
const policyConfigFile = "limitrum.policy.yml";
const legacyPolicyConfigFile = "limitrum.policy.json";
const defaultOrganizationId = "org_limitrum_local";
const defaultAgentId = "agent_local";
const defaultAllowedEndpoints = [
  "api.openai.com",
  "api.anthropic.com",
  "api.mistral.ai",
  "generativelanguage.googleapis.com",
  "api.github.com",
  "api.stripe.com",
];
const defaultBlockedPatterns = [
  "rm\\s+-rf",
  "DROP\\s+TABLE",
  "curl\\s+.*\\|\\s*sh",
  "api\\.unknown-exfil\\.io",
];

type PolicyRuleEffect = "allow" | "deny" | "require_approval";

type PolicyRule = {
  name: string;
  effect: PolicyRuleEffect;
  description?: string;
  priority?: number;
  match: {
    actions?: string[];
    actionPattern?: string;
    domains?: string[];
    targets?: string[];
    targetPattern?: string;
    toolNames?: string[];
    amountGte?: number;
    amountGt?: number;
    metadataPattern?: string;
  };
};

const defaultPolicyRules: PolicyRule[] = [
  {
    name: "deny-shell-and-destructive-actions",
    effect: "deny",
    priority: 1000,
    description: "Shell execution and destructive mutations are blocked before execution.",
    match: {
      actionPattern: "(shell|exec|spawn|subprocess|DROP\\s+TABLE|TRUNCATE|rm\\s+-rf)",
    },
  },
  {
    name: "approval-required-for-large-payments",
    effect: "require_approval",
    priority: 800,
    description: "Large payment actions require an explicit approval object in metadata.",
    match: {
      domains: ["api.stripe.com"],
      amountGte: 500,
    },
  },
  {
    name: "allow-model-and-dev-apis",
    effect: "allow",
    priority: 100,
    description: "Core model and developer APIs are allowed when all hard guards pass.",
    match: {
      domains: defaultAllowedEndpoints,
    },
  },
];

type PolicyConfigAgent = {
  id: string;
  name?: string;
  environment?: string;
  dailyBudgetUsd?: number;
  perActionCapUsd?: number;
  rateLimitPerMinute?: number;
  allowDomains?: string[];
  blockPatterns?: string[];
  guards?: {
    loopDetection?: boolean;
    syscallProtection?: boolean;
    destructiveActions?: boolean;
    dataExfiltration?: boolean;
    promptInjection?: boolean;
  };
  identity?: {
    requireSignedIdentity?: boolean;
    trustedFingerprints?: string[];
  };
  rules?: PolicyRule[];
};

type PolicyConfig = {
  version: 1;
  defaultAgentId: string;
  agents: PolicyConfigAgent[];
};

program
  .name("limitrum")
  .description("Limitrum CLI — deterministic safety for autonomous agents")
  .version("0.1.8");

program.hook("preAction", async () => {
  await bootstrapSchema();
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt(label: string, value: string | number | boolean | null | undefined, width = 22) {
  const padded = String(label).padEnd(width);
  return `  ${padded} ${value ?? "—"}`;
}

function fmtDecision(decision: string) {
  return decision === "allowed" ? "✅ ALLOWED" : "🚫 BLOCKED";
}

function fmtBudgetBar(spent: number, max: number, width = 30) {
  if (max <= 0) return "[no budget set]";
  const pct = Math.min(1, spent / max);
  const filled = Math.round(pct * width);
  const bar = "█".repeat(filled) + "░".repeat(width - filled);
  return `[${bar}] ${(pct * 100).toFixed(1)}%`;
}

function getStartOfUtcDayMs(nowMs: number) {
  const d = new Date(nowMs);
  d.setUTCHours(0, 0, 0, 0);
  return d.getTime();
}

function parseCsv(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(/[,\s]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

function normalizeDomain(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";

  try {
    const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return new URL(withProtocol).hostname.toLowerCase();
  } catch {
    return trimmed.replace(/^https?:\/\//i, "").split("/")[0].toLowerCase();
  }
}

function parseJsonArray(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function parseOptionalNumber(value: unknown, fallback?: number) {
  if (value === undefined || value === null || value === "") return fallback;
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue)) {
    throw new Error(`Expected a number, received '${String(value)}'.`);
  }
  return numberValue;
}

function readMetadataOptions(opts: {
  metadata?: string;
  metadataFile?: string;
  approvedBy?: string;
  approvalId?: string;
}): Record<string, unknown> | undefined {
  let metadata: Record<string, unknown> | undefined;

  if (opts.metadataFile) {
    const parsed = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), opts.metadataFile), "utf8")) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("metadata file must contain a JSON object");
    }
    metadata = parsed as Record<string, unknown>;
  }

  if (opts.metadata) {
    const parsed = JSON.parse(String(opts.metadata)) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("metadata must be a JSON object");
    }
    metadata = { ...(metadata ?? {}), ...(parsed as Record<string, unknown>) };
  }

  if (opts.approvedBy || opts.approvalId) {
    if (!opts.approvedBy || !opts.approvalId) {
      throw new Error("--approved-by and --approval-id must be provided together");
    }
    metadata = {
      ...(metadata ?? {}),
      approval: {
        approved: true,
        approvedBy: opts.approvedBy,
        approvalId: opts.approvalId,
      },
    };
  }

  return metadata;
}

function withIdentityProof(
  intent: {
    agentId: string;
    action: string;
    target: string;
    amount?: number;
    estimatedCostUsd?: number;
    principalId?: string;
    sessionId?: string;
    capability?: string;
  },
  metadata: Record<string, unknown> | undefined,
  opts: { identityKey?: string; identityPublicKey?: string; identityKeyId?: string },
) {
  if (!opts.identityKey) return metadata;

  const privateKey = fs.readFileSync(path.resolve(process.cwd(), opts.identityKey), "utf8");
  const publicKey = opts.identityPublicKey
    ? fs.readFileSync(path.resolve(process.cwd(), opts.identityPublicKey), "utf8")
    : undefined;
  const proof = signLimitrumIntent(
    { ...intent, metadata },
    privateKey,
    { publicKey, keyId: opts.identityKeyId ? String(opts.identityKeyId) : undefined },
  );

  return {
    ...(metadata ?? {}),
    limitrumIdentity: proof,
  };
}

function loadProjectConfig(): { agentId?: string } {
  const configPath = path.resolve(process.cwd(), projectConfigFile);
  if (!fs.existsSync(configPath)) return {};

  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, "utf8")) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as { agentId?: string };
  } catch {
    return {};
  }
}

function defaultPolicyConfig(input?: {
  agentId?: string;
  name?: string;
  dailyBudgetUsd?: number;
  perActionCapUsd?: number;
  rateLimitPerMinute?: number;
  allowDomains?: string[];
  promptInjection?: boolean;
}): PolicyConfig {
  const agentId = input?.agentId ?? defaultAgentId;
  return {
    version: 1,
    defaultAgentId: agentId,
    agents: [
      {
        id: agentId,
        name: input?.name ?? "Local Agent",
        environment: "development",
        dailyBudgetUsd: input?.dailyBudgetUsd ?? 50,
        perActionCapUsd: input?.perActionCapUsd ?? 100,
        rateLimitPerMinute: input?.rateLimitPerMinute ?? 60,
        allowDomains: uniqueStrings((input?.allowDomains ?? defaultAllowedEndpoints).map(normalizeDomain)),
        blockPatterns: defaultBlockedPatterns,
        guards: {
          loopDetection: true,
          syscallProtection: true,
          destructiveActions: true,
          dataExfiltration: true,
          promptInjection: Boolean(input?.promptInjection),
        },
        identity: {
          requireSignedIdentity: false,
          trustedFingerprints: [],
        },
        rules: defaultPolicyRules,
      },
    ],
  };
}

function resolvePolicyConfigPath(file?: string): string | null {
  if (file) return path.resolve(process.cwd(), file);
  const current = path.resolve(process.cwd(), policyConfigFile);
  if (fs.existsSync(current)) return current;
  const legacy = path.resolve(process.cwd(), legacyPolicyConfigFile);
  if (fs.existsSync(legacy)) return legacy;
  return null;
}

function parsePolicyConfigSource(source: string, file: string) {
  if (file.endsWith(".yml") || file.endsWith(".yaml")) {
    return YAML.parse(source) as unknown;
  }
  return JSON.parse(source) as unknown;
}

function readPolicyConfig(file?: string): PolicyConfig | null {
  const configPath = resolvePolicyConfigPath(file);
  if (!configPath) return null;
  if (!fs.existsSync(configPath)) return null;
  const label = path.basename(configPath);

  const parsed = parsePolicyConfigSource(fs.readFileSync(configPath, "utf8"), configPath);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`${label} must contain a policy object.`);
  }

  const config = parsed as Partial<PolicyConfig>;
  if (config.version !== 1 || !Array.isArray(config.agents)) {
    throw new Error(`${label} must contain { version: 1, agents: [...] }.`);
  }

  return {
    version: 1,
    defaultAgentId: String(config.defaultAgentId ?? config.agents[0]?.id ?? defaultAgentId),
    agents: config.agents.map((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new Error(`${file} contains an invalid agent entry.`);
      }
      const agent = entry as PolicyConfigAgent;
      if (!agent.id) {
        throw new Error(`${file} contains an agent without an id.`);
      }
      return {
        ...agent,
        id: String(agent.id),
        allowDomains: uniqueStrings((agent.allowDomains ?? []).map(normalizeDomain)),
        blockPatterns: uniqueStrings(agent.blockPatterns ?? []),
        identity: {
          requireSignedIdentity: Boolean(agent.identity?.requireSignedIdentity),
          trustedFingerprints: uniqueStrings(agent.identity?.trustedFingerprints ?? []),
        },
        rules: Array.isArray(agent.rules) ? agent.rules : [],
      };
    }),
  };
}

function lintPolicyConfig(config: PolicyConfig) {
  const issues: string[] = [];
  const seenAgents = new Set<string>();

  for (const agent of config.agents) {
    if (seenAgents.has(agent.id)) issues.push(`duplicate agent id: ${agent.id}`);
    seenAgents.add(agent.id);
    if ((agent.allowDomains ?? []).some((domain) => domain.includes("*"))) {
      issues.push(`${agent.id}: wildcard domains are not supported; use explicit domains`);
    }
    for (const pattern of agent.blockPatterns ?? []) {
      try {
        new RegExp(pattern);
      } catch {
        issues.push(`${agent.id}: invalid block pattern '${pattern}'`);
      }
    }
    for (const rule of agent.rules ?? []) {
      if (!rule.name) issues.push(`${agent.id}: policy rule missing name`);
      if (!["allow", "deny", "require_approval"].includes(rule.effect)) {
        issues.push(`${agent.id}: invalid policy rule effect '${rule.effect}'`);
      }
      if (rule.match.actionPattern) {
        try {
          new RegExp(rule.match.actionPattern);
        } catch {
          issues.push(`${agent.id}/${rule.name}: invalid actionPattern`);
        }
      }
      if (rule.match.targetPattern) {
        try {
          new RegExp(rule.match.targetPattern);
        } catch {
          issues.push(`${agent.id}/${rule.name}: invalid targetPattern`);
        }
      }
      if (rule.match.metadataPattern) {
        try {
          new RegExp(rule.match.metadataPattern);
        } catch {
          issues.push(`${agent.id}/${rule.name}: invalid metadataPattern`);
        }
      }
    }
  }

  return issues;
}

function writePolicyConfig(config: PolicyConfig, file = policyConfigFile) {
  const configPath = path.resolve(process.cwd(), file);
  const serialized =
    file.endsWith(".yml") || file.endsWith(".yaml")
      ? YAML.stringify(config)
      : `${JSON.stringify(config, null, 2)}\n`;
  fs.writeFileSync(configPath, serialized, "utf8");
}

function getConfigAgent(config: PolicyConfig, agentId: string) {
  return config.agents.find((agent) => agent.id === agentId);
}

function upsertConfigAgent(config: PolicyConfig, agentId: string) {
  let agent = getConfigAgent(config, agentId);
  if (!agent) {
    agent = defaultPolicyConfig({ agentId }).agents[0];
    config.agents.push(agent);
  }
  return agent;
}

function formatMcpConfig(agentId: string) {
  return JSON.stringify(
    {
      mcpServers: {
        limitrum: {
          command: "limitrum-mcp-server",
          args: [],
          env: {
            LIMITRUM_MCP_AGENT_ID: agentId,
          },
        },
      },
    },
    null,
    2,
  );
}

function resolveAgentId(optsAgentId?: string) {
  const config = loadProjectConfig();
  return String(optsAgentId ?? config.agentId ?? defaultAgentId);
}

async function ensureCommandAvailable(command: string) {
  const checker = process.platform === "win32" ? "where" : "command";
  const args = process.platform === "win32" ? [command] : ["-v", command];

  return new Promise<boolean>((resolve) => {
    const child = spawn(checker, args, { stdio: "ignore", shell: process.platform !== "win32" });
    child.on("exit", (code) => resolve(code === 0));
    child.on("error", () => resolve(false));
  });
}

async function ensureLocalAgentPolicy(input: {
  agentId: string;
  name: string;
  maxDailySpend: number;
  perActionCap: number;
  maxRatePerMinute: number;
  allowedEndpoints: string[];
  blockedPatterns?: string[];
  loopDetectionEnabled?: boolean;
  syscallProtectionEnabled?: boolean;
  destructiveActionsEnabled?: boolean;
  dataExfilEnabled?: boolean;
  promptInjectionEnabled?: boolean;
  policyRules?: PolicyRule[];
  requireSignedIdentity?: boolean;
  trustedIdentityFingerprints?: string[];
}) {
  const now = Date.now();

  await db
    .insert(organizations)
    .values({ id: defaultOrganizationId, name: "Limitrum Local", createdAt: now })
    .onConflictDoNothing();

  await db
    .insert(agents)
    .values({
      id: input.agentId,
      organizationId: defaultOrganizationId,
      name: input.name,
      environment: "development",
      status: "active",
      createdAt: now,
    })
    .onConflictDoUpdate({
      target: agents.id,
      set: {
        name: input.name,
        status: "active",
        environment: "development",
      },
    });

  const existing = await db
    .select()
    .from(policies)
    .where(eq(policies.agentId, input.agentId))
    .limit(1)
    .then((rows) => rows[0] ?? null);

  const policyValues = {
    agentId: input.agentId,
    maxDailySpend: input.maxDailySpend,
    perActionCap: input.perActionCap,
    maxRatePerMinute: input.maxRatePerMinute,
    allowedEndpoints: JSON.stringify(uniqueStrings(input.allowedEndpoints.map(normalizeDomain))),
    loopDetectionEnabled: input.loopDetectionEnabled === false ? 0 : 1,
    loopDetectionMaxCount: 5,
    loopDetectionWindowSec: 10,
    syscallProtectionEnabled: input.syscallProtectionEnabled === false ? 0 : 1,
    destructiveActionsEnabled: input.destructiveActionsEnabled === false ? 0 : 1,
    dataExfilEnabled: input.dataExfilEnabled === false ? 0 : 1,
    promptInjectionEnabled: input.promptInjectionEnabled ? 1 : 0,
    blockedPatterns: JSON.stringify(uniqueStrings(input.blockedPatterns ?? [])),
    policyRules: JSON.stringify(input.policyRules ?? []),
    requireSignedIdentity: input.requireSignedIdentity ? 1 : 0,
    trustedIdentityFingerprints: JSON.stringify(uniqueStrings(input.trustedIdentityFingerprints ?? [])),
    updatedAt: now,
  };

  if (existing) {
    await db.update(policies).set(policyValues).where(eq(policies.id, existing.id));
    return existing.id;
  }

  const policyId = `policy_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  await db.insert(policies).values({
    id: policyId,
    ...policyValues,
    createdAt: now,
  });
  return policyId;
}

async function syncPolicyConfig(config: PolicyConfig) {
  const synced: Array<{ agentId: string; policyId: string }> = [];

  for (const agent of config.agents) {
    const guards = agent.guards ?? {};
    const policyId = await ensureLocalAgentPolicy({
      agentId: agent.id,
      name: agent.name ?? agent.id,
      maxDailySpend: agent.dailyBudgetUsd ?? 50,
      perActionCap: agent.perActionCapUsd ?? 100,
      maxRatePerMinute: agent.rateLimitPerMinute ?? 60,
      allowedEndpoints: agent.allowDomains ?? defaultAllowedEndpoints,
      blockedPatterns: agent.blockPatterns ?? defaultBlockedPatterns,
      loopDetectionEnabled: guards.loopDetection,
      syscallProtectionEnabled: guards.syscallProtection,
      destructiveActionsEnabled: guards.destructiveActions,
      dataExfilEnabled: guards.dataExfiltration,
      promptInjectionEnabled: guards.promptInjection,
      policyRules: agent.rules ?? [],
      requireSignedIdentity: agent.identity?.requireSignedIdentity,
      trustedIdentityFingerprints: agent.identity?.trustedFingerprints,
    });
    synced.push({ agentId: agent.id, policyId });
  }

  return synced;
}

async function buildPolicyConfigFromDatabase(agentId: string): Promise<PolicyConfig> {
  const agent = await db
    .select()
    .from(agents)
    .where(eq(agents.id, agentId))
    .limit(1)
    .then((rows) => rows[0] ?? null);
  const policy = await db
    .select()
    .from(policies)
    .where(eq(policies.agentId, agentId))
    .limit(1)
    .then((rows) => rows[0] ?? null);

  if (!policy) {
    return defaultPolicyConfig({ agentId, name: agent?.name ?? "Local Agent" });
  }

  return {
    version: 1,
    defaultAgentId: agentId,
    agents: [
      {
        id: agentId,
        name: agent?.name ?? agentId,
        environment: agent?.environment ?? "development",
        dailyBudgetUsd: policy.maxDailySpend,
        perActionCapUsd: policy.perActionCap,
        rateLimitPerMinute: policy.maxRatePerMinute,
        allowDomains: parseJsonArray(policy.allowedEndpoints),
        blockPatterns: parseJsonArray(policy.blockedPatterns),
        rules: JSON.parse(policy.policyRules) as PolicyRule[],
        identity: {
          requireSignedIdentity: Boolean(policy.requireSignedIdentity),
          trustedFingerprints: parseJsonArray(policy.trustedIdentityFingerprints),
        },
        guards: {
          loopDetection: Boolean(policy.loopDetectionEnabled),
          syscallProtection: Boolean(policy.syscallProtectionEnabled),
          destructiveActions: Boolean(policy.destructiveActionsEnabled),
          dataExfiltration: Boolean(policy.dataExfilEnabled),
          promptInjection: Boolean(policy.promptInjectionEnabled),
        },
      },
    ],
  };
}

async function loadEditablePolicyConfig(agentId: string) {
  return readPolicyConfig() ?? (await buildPolicyConfigFromDatabase(agentId));
}

function printVerdict(result: Awaited<ReturnType<LimitrumGuard["verify"]>>) {
  const guard_ = result.guardTriggered ? ` [${result.guardTriggered}]` : "";
  console.log(`\n  ${fmtDecision(result.decision)}${guard_}`);
  console.log(fmt("Reason:", result.reason));
  console.log(fmt("Policy:", result.policyId ?? "none"));
  if (result.policyHash) console.log(fmt("Policy hash:", result.policyHash.slice(0, 16)));
  if (result.auditHash) console.log(fmt("Audit hash:", result.auditHash.slice(0, 16)));
  if (result.auditChainHash) console.log(fmt("Chain hash:", result.auditChainHash.slice(0, 16)));
  console.log(fmt("Cumulative spend:", `$${result.cumulativeSpent.toFixed(2)}`));
  console.log(fmt("Remaining budget:", `$${result.remainingBudget.toFixed(2)}`));
  console.log(fmt("Latency:", `${(result.latencyMs ?? 0).toFixed(2)}ms`));
}

async function printAgentList(orgId?: string) {
  const rows = orgId
    ? await db.select().from(agents).where(eq(agents.organizationId, orgId)).orderBy(agents.createdAt)
    : await db.select().from(agents).orderBy(agents.createdAt);

  if (rows.length === 0) {
    console.log("\n  No agents/bots found. Run `limitrum init` or `limitrum agent create <agentId>`.\n");
    return;
  }

  console.log(`\n${"─".repeat(70)}`);
  console.log(`  Agents / Bots (${rows.length})`);
  console.log(`${"─".repeat(70)}`);
  for (const agent of rows) {
    console.log(fmt("ID:", agent.id));
    console.log(fmt("Name:", agent.name));
    console.log(fmt("Org:", agent.organizationId));
    console.log(fmt("Environment:", agent.environment));
    console.log(fmt("Status:", agent.status));
    console.log(fmt("Created:", new Date(agent.createdAt).toISOString()));
    console.log(`  ${"·".repeat(66)}`);
  }
  console.log();
}

program
  .command("doctor")
  .description("Check whether Limitrum is ready to protect real local actions")
  .option("--agent-id <agentId>", "Agent identifier from limitrum.config.json by default")
  .action(async (opts) => {
    const agentId = resolveAgentId(opts.agentId);
    const policy = await db
      .select()
      .from(policies)
      .where(eq(policies.agentId, agentId))
      .limit(1)
      .then((rows) => rows[0] ?? null);
    const mcpAvailable = await ensureCommandAvailable("limitrum-mcp-server");

    console.log("\n  Limitrum Doctor");
    console.log(fmt("Agent ID:", agentId));
    console.log(fmt("Policy:", policy ? policy.id : "missing"));
    console.log(fmt("MCP binary:", mcpAvailable ? "available" : "missing"));
    console.log(fmt("Config:", fs.existsSync(path.resolve(process.cwd(), projectConfigFile)) ? projectConfigFile : "not found"));

    if (!policy) {
      console.log("\n  Run `limitrum init` before protecting real actions.\n");
      process.exit(1);
    }

    if (!mcpAvailable) {
      console.log("\n  Install MCP support with `npm install -g @limitrum/mcp-server`.\n");
      process.exit(1);
    }

    console.log("\n  Ready: Limitrum can verify and enforce local actions.\n");
  });

// ── simulate command ──────────────────────────────────────────────────────────

program
  .command("init")
  .description("Initialize Limitrum for a real local project")
  .option("--agent-id <agentId>", "Agent identifier", defaultAgentId)
  .option("--name <name>", "Human-readable agent name", "Local Agent")
  .option("--daily-budget <usd>", "Maximum daily spend in USD", "50")
  .option("--per-action-cap <usd>", "Maximum amount/cost for one action", "100")
  .option("--rate-limit <rpm>", "Max allowed actions per minute", "60")
  .option(
    "--allowlist <domains>",
    "Comma-separated allowed domains",
    defaultAllowedEndpoints.join(","),
  )
  .option("--prompt-injection", "Enable prompt injection metadata guard")
  .option("--no-config", "Do not write limitrum.config.json")
  .option("--no-policy-file", "Do not write limitrum.policy.yml")
  .action(async (opts) => {
    try {
      const agentId = String(opts.agentId);
      const policyConfig = defaultPolicyConfig({
        agentId,
        name: String(opts.name),
        dailyBudgetUsd: parseOptionalNumber(opts.dailyBudget, 50) ?? 50,
        perActionCapUsd: parseOptionalNumber(opts.perActionCap, 100) ?? 100,
        rateLimitPerMinute: parseOptionalNumber(opts.rateLimit, 60) ?? 60,
        allowDomains: parseCsv(opts.allowlist),
        promptInjection: Boolean(opts.promptInjection),
      });
      const [{ policyId }] = await syncPolicyConfig(policyConfig);

      if (opts.config !== false) {
        fs.writeFileSync(
          path.resolve(process.cwd(), projectConfigFile),
          `${JSON.stringify({ agentId, policyId }, null, 2)}\n`,
          "utf8",
        );
      }
      if (opts.policyFile !== false) {
        writePolicyConfig(policyConfig);
      }

      console.log("\n  Limitrum is ready for this project.");
      console.log(fmt("Agent ID:", agentId));
      console.log(fmt("Policy ID:", policyId));
      console.log(fmt("Config:", opts.config === false ? "skipped" : projectConfigFile));
      console.log(fmt("Policy file:", opts.policyFile === false ? "skipped" : policyConfigFile));
      console.log("\n  Use it now:");
      console.log(`    limitrum protect --action fetch --target api.github.com --amount 1 -- node -e "console.log('allowed')"`);
      console.log(`    limitrum protect --action fetch --target api.unknown-exfil.io --amount 1 -- node -e "console.log('blocked')"`);
      console.log("\n  Change policy without code:");
      console.log(`    limitrum policy allow api.sendgrid.com`);
      console.log(`    limitrum policy block "rm\\\\s+-rf"`);
      console.log(`    limitrum policy approval api.stripe.com --amount-gte 500`);
      console.log(`    limitrum policy sync`);
      console.log("\n  Claude Desktop / Cursor MCP config:");
      console.log(formatMcpConfig(agentId));
      console.log();
    } catch (error) {
      const message = error instanceof Error ? error.message : "init failed";
      console.error(`\n  Init failed: ${message}\n`);
      process.exit(1);
    }
  });

program
  .command("protect")
  .description("Verify policy before running a real local command")
  .allowUnknownOption(true)
  .option("--agent-id <agentId>", "Agent identifier from limitrum.config.json by default")
  .requiredOption("--action <action>", "Action identifier, for example fetch, stripe.charge, shell.exec")
  .option("--target <target>", "Target endpoint/resource. Defaults to the command string.")
  .option("--amount <usd>", "Transaction amount in USD", "0")
  .option("--cost <usd>", "Estimated action cost in USD")
  .option("--metadata <json>", "JSON metadata object")
  .option("--metadata-file <path>", "Path to a JSON metadata file")
  .option("--principal-id <identity>", "Identity of the calling agent, user, or service")
  .option("--session-id <id>", "Session or run identifier")
  .option("--capability <capability>", "Capability requested by the action")
  .option("--approved-by <identity>", "Attach approval metadata from a human or service identity")
  .option("--approval-id <id>", "Attach an approval identifier")
  .option("--identity-key <path>", "Sign this intent with an Ed25519 private key")
  .option("--identity-public-key <path>", "Public key paired with --identity-key")
  .option("--identity-key-id <id>", "Optional key identifier stored in the identity proof")
  .argument("[command...]", "Command to execute after -- when the verdict is ALLOW")
  .action(async (commandArgs: string[], opts) => {
    try {
      const config = loadProjectConfig();
      const agentId = String(opts.agentId ?? config.agentId ?? defaultAgentId);
      const commandParts = commandArgs[0] === "--" ? commandArgs.slice(1) : commandArgs;
      const command = commandParts.join(" ").trim();

      const amount = parseOptionalNumber(opts.amount, 0) ?? 0;
      const estimatedCostUsd = parseOptionalNumber(opts.cost, amount) ?? amount;
      const target = String(opts.target ?? command ?? opts.action);
      const baseIntent = {
        agentId,
        action: String(opts.action),
        target,
        amount,
        estimatedCostUsd,
        principalId: opts.principalId ? String(opts.principalId) : undefined,
        sessionId: opts.sessionId ? String(opts.sessionId) : undefined,
        capability: opts.capability ? String(opts.capability) : undefined,
      };
      const metadata = withIdentityProof(
        baseIntent,
        {
          ...readMetadataOptions(opts),
          source: "limitrum.protect",
          command: command || undefined,
        },
        opts,
      );

      const result = await guard.verify({
        ...baseIntent,
        metadata,
      });

      printVerdict(result);

      if (!result.allowed) {
        console.log("\n  Command not executed.\n");
        process.exit(2);
      }

      if (!command) {
        console.log("\n  No command provided; verdict only.\n");
        return;
      }

      console.log("\n  Executing protected command...\n");
      const child = spawn(command, {
        stdio: "inherit",
        shell: true,
        env: process.env,
      });

      child.on("exit", (code) => {
        process.exit(code ?? 1);
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "protect failed";
      console.error(`\n  Protect failed: ${message}\n`);
      process.exit(1);
    }
  });

const mcpCmd = program.command("mcp").description("Configure MCP clients");

mcpCmd
  .command("config")
  .description("Print Claude Desktop / Cursor MCP config")
  .option("--agent-id <agentId>", "Agent identifier from limitrum.config.json by default")
  .action((opts) => {
    console.log(formatMcpConfig(resolveAgentId(opts.agentId)));
  });

const gatewayCmd = program.command("gateway").description("Run the Limitrum HTTP verification gateway");

gatewayCmd
  .command("start")
  .description("Start the local HTTP gateway used by apps and cloud deployments")
  .option("--port <port>", "HTTP port", "8788")
  .option("--api-key <key>", "Require this API key for /v1/verify-intent")
  .action(async (opts) => {
    const available = await ensureCommandAvailable("limitrum-mcp-server");
    if (!available) {
      console.error("\n  Missing `limitrum-mcp-server`. Install it with `npm install -g @limitrum/mcp-server`.\n");
      process.exit(1);
    }

    const env = {
      ...process.env,
      MCP_TRANSPORT: "sse",
      PORT: String(opts.port),
      LIMITRUM_GATEWAY_API_KEY: opts.apiKey ? String(opts.apiKey) : process.env.LIMITRUM_GATEWAY_API_KEY,
    };

    console.log(`\n  Starting Limitrum gateway on http://localhost:${opts.port}`);
    console.log("  Endpoints: /health, /v1/verify-intent, /v1/openapi.json, /sse\n");

    const child = spawn("limitrum-mcp-server", {
      stdio: "inherit",
      shell: true,
      env,
    });

    child.on("exit", (code) => process.exit(code ?? 1));
  });

program
  .command("verify")
  .description("Verify a single agent intent against the local policy kernel")
  .option("--agent-id <agentId>", "Agent identifier", "agent_local")
  .requiredOption("--action <action>", "Action identifier or tool name")
  .requiredOption("--target <target>", "Target endpoint, resource, or tool destination")
  .option("--amount <usd>", "Transaction amount in USD")
  .option("--cost <usd>", "Estimated action cost in USD")
  .option("--metadata <json>", "JSON metadata object")
  .option("--metadata-file <path>", "Path to a JSON metadata file")
  .option("--principal-id <identity>", "Identity of the calling agent, user, or service")
  .option("--session-id <id>", "Session or run identifier")
  .option("--capability <capability>", "Capability requested by the action")
  .option("--approved-by <identity>", "Attach approval metadata from a human or service identity")
  .option("--approval-id <id>", "Attach an approval identifier")
  .option("--identity-key <path>", "Sign this intent with an Ed25519 private key")
  .option("--identity-public-key <path>", "Public key paired with --identity-key")
  .option("--identity-key-id <id>", "Optional key identifier stored in the identity proof")
  .option("--json", "Print machine-readable JSON")
  .option("--fail-on-block", "Exit with code 2 when the policy blocks the intent")
  .action(async (opts) => {
    let metadata: Record<string, unknown> | undefined;
    try {
      metadata = readMetadataOptions(opts);
    } catch (error) {
      const message = error instanceof Error ? error.message : "invalid metadata";
      console.error(`\n  Invalid metadata: ${message}\n`);
      process.exit(1);
    }

    const amount = opts.amount === undefined ? undefined : Number(opts.amount);
    const estimatedCostUsd = opts.cost === undefined ? amount : Number(opts.cost);

    if (
      (amount !== undefined && Number.isNaN(amount)) ||
      (estimatedCostUsd !== undefined && Number.isNaN(estimatedCostUsd))
    ) {
      console.error("\n  --amount and --cost must be valid numbers.\n");
      process.exit(1);
    }

    const baseIntent = {
      agentId: String(opts.agentId),
      action: String(opts.action),
      target: String(opts.target),
      amount,
      estimatedCostUsd,
      principalId: opts.principalId ? String(opts.principalId) : undefined,
      sessionId: opts.sessionId ? String(opts.sessionId) : undefined,
      capability: opts.capability ? String(opts.capability) : undefined,
    };
    const result = await guard.verify({
      ...baseIntent,
      metadata: withIdentityProof(baseIntent, metadata, opts),
    });

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.allowed || !opts.failOnBlock ? 0 : 2);
    }

    const guard_ = result.guardTriggered ? ` [${result.guardTriggered}]` : "";
    console.log(`\n  ${fmtDecision(result.decision)}${guard_}`);
    console.log(fmt("Reason:", result.reason));
    console.log(fmt("Policy:", result.policyId ?? "none"));
    console.log(fmt("Cumulative spend:", `$${result.cumulativeSpent.toFixed(2)}`));
    console.log(fmt("Remaining budget:", `$${result.remainingBudget.toFixed(2)}`));
    console.log(fmt("Latency:", `${(result.latencyMs ?? 0).toFixed(2)}ms`));
    console.log();
    process.exit(result.allowed || !opts.failOnBlock ? 0 : 2);
  });

program
  .command("simulate")
  .description("Run a cumulative budget simulation locally (zero cost)")
  .option("--agent-id <agentId>", "Agent identifier to use")
  .option("--requests <n>", "Number of requests to simulate", "12")
  .option("--amount <usd>", "Cost per request in USD", "5")
  .option("--target <url>", "Target endpoint", "api.openai.com/v1/chat/completions")
  .action(async (opts) => {
    const agentId =
      (opts.agentId as string | undefined) ?? `agent_simulation_${randomUUID().slice(0, 8)}`;
    const requests = Number(opts.requests);
    const amount = Number(opts.amount);
    const target = opts.target as string;

    await ensureSimulationAgent(agentId, amount * requests);

    console.log(`\n${"─".repeat(60)}`);
    console.log(`  Limitrum Runtime Simulation`);
    console.log(`${"─".repeat(60)}`);
    console.log(fmt("Agent ID:", agentId));
    console.log(fmt("Budget:", `$${(amount * requests).toFixed(2)}`));
    console.log(fmt("Requests:", `${requests} × $${amount.toFixed(2)}`));
    console.log(fmt("Target:", target));
    console.log(`${"─".repeat(60)}\n`);

    let allowed = 0;
    let blocked = 0;

    for (let i = 1; i <= requests; i++) {
      const startedAt = performance.now();
      const result = await guard.verify({
        agentId,
        action: "openai.chat.completions.create",
        target,
        amount,
        estimatedCostUsd: amount,
        metadata: { source: "cli.simulate", mode: "simulation", iteration: i },
      });
      const latencyMs = Math.max(0.01, performance.now() - startedAt);

      if (result.allowed) allowed++;
      else blocked++;

      const guard_ = result.guardTriggered ? ` [${result.guardTriggered}]` : "";
      console.log(
        `  #${String(i).padStart(2, "0")} ${fmtDecision(result.decision)}${guard_}` +
          ` | $${amount.toFixed(2)} | ${latencyMs.toFixed(2)}ms | ${result.reason}`,
      );
    }

    console.log(`\n${"─".repeat(60)}`);
    console.log(`  Results: ${allowed} allowed, ${blocked} blocked`);
    console.log(`${"─".repeat(60)}\n`);
  });

// ── agent commands ────────────────────────────────────────────────────────────

const agentCmd = program.command("agent").description("Manage agents");

agentCmd
  .command("create <agentId>")
  .description("Create an agent and default policy")
  .option("--name <name>", "Human-readable agent name", "Local Agent")
  .option("--daily-budget <usd>", "Maximum daily spend in USD", "50")
  .option("--per-action-cap <usd>", "Maximum amount/cost for one action", "100")
  .option("--rate-limit <rpm>", "Max allowed actions per minute", "60")
  .option("--allowlist <domains>", "Comma-separated allowed domains", "api.openai.com,api.github.com")
  .action(async (agentId: string, opts) => {
    try {
      const policyId = await ensureLocalAgentPolicy({
        agentId,
        name: String(opts.name),
        maxDailySpend: parseOptionalNumber(opts.dailyBudget, 50) ?? 50,
        perActionCap: parseOptionalNumber(opts.perActionCap, 100) ?? 100,
        maxRatePerMinute: parseOptionalNumber(opts.rateLimit, 60) ?? 60,
        allowedEndpoints: parseCsv(opts.allowlist),
        blockedPatterns: defaultBlockedPatterns,
      });
      console.log(`\n  Agent ready: ${agentId}`);
      console.log(fmt("Policy ID:", policyId));
      console.log();
    } catch (error) {
      const message = error instanceof Error ? error.message : "agent create failed";
      console.error(`\n  Agent create failed: ${message}\n`);
      process.exit(1);
    }
  });

agentCmd
  .command("list")
  .description("List all agents in the local database")
  .option("--org <orgId>", "Filter by organization ID")
  .action(async (opts) => {
    await printAgentList(opts.org as string | undefined);
  });

program
  .command("bots")
  .description("List configured agents/bots protected by Limitrum")
  .option("--org <orgId>", "Filter by organization ID")
  .action(async (opts) => {
    await printAgentList(opts.org as string | undefined);
  });

agentCmd
  .command("status <agentId>")
  .description("Show status and policy summary for an agent")
  .action(async (agentId: string) => {
    const agent = await db
      .select()
      .from(agents)
      .where(eq(agents.id, agentId))
      .limit(1)
      .then((rows) => rows[0]);

    if (!agent) {
      console.error(`\n  ❌ Agent '${agentId}' not found.\n`);
      process.exit(1);
    }

    const policy = await db
      .select()
      .from(policies)
      .where(eq(policies.agentId, agentId))
      .limit(1)
      .then((rows) => rows[0] ?? null);

    const now = Date.now();
    const startOfDay = getStartOfUtcDayMs(now);

    const [daySpend, totalActions, blockedToday] = await Promise.all([
      db
        .select({ total: sql<number>`coalesce(sum(${intentLogs.amount}), 0)` })
        .from(intentLogs)
        .where(
          and(
            eq(intentLogs.agentId, agentId),
            eq(intentLogs.decision, "allowed"),
            gte(intentLogs.createdAt, startOfDay),
          ),
        )
        .then((rows) => Number(rows[0]?.total ?? 0)),

      db
        .select({ count: sql<number>`count(*)` })
        .from(intentLogs)
        .where(eq(intentLogs.agentId, agentId))
        .then((rows) => Number(rows[0]?.count ?? 0)),

      db
        .select({ count: sql<number>`count(*)` })
        .from(intentLogs)
        .where(
          and(
            eq(intentLogs.agentId, agentId),
            eq(intentLogs.decision, "blocked"),
            gte(intentLogs.createdAt, startOfDay),
          ),
        )
        .then((rows) => Number(rows[0]?.count ?? 0)),
    ]);

    const maxDailySpend = policy?.maxDailySpend ?? 0;
    const remaining = Math.max(0, maxDailySpend - daySpend);

    console.log(`\n${"─".repeat(60)}`);
    console.log(`  Agent Status: ${agent.name}`);
    console.log(`${"─".repeat(60)}`);
    console.log(fmt("Agent ID:", agent.id));
    console.log(fmt("Status:", agent.status === "active" ? "🟢 active" : `🔴 ${agent.status}`));
    console.log(fmt("Environment:", agent.environment));
    console.log(fmt("Organization:", agent.organizationId));
    console.log(fmt("Total actions:", totalActions));
    console.log(fmt("Blocked today:", blockedToday));

    if (policy) {
      console.log(`\n  Policy`);
      console.log(fmt("  Policy ID:", policy.id));
      console.log(fmt("  Max daily spend:", `$${policy.maxDailySpend.toFixed(2)}`));
      console.log(fmt("  Per-action cap:", policy.perActionCap > 0 ? `$${policy.perActionCap.toFixed(2)}` : "none"));
      console.log(fmt("  Rate limit:", policy.maxRatePerMinute > 0 ? `${policy.maxRatePerMinute}/min` : "none"));
      console.log(`\n  Budget Today`);
      console.log(fmt("  Spent:", `$${daySpend.toFixed(2)}`));
      console.log(fmt("  Remaining:", `$${remaining.toFixed(2)}`));
      console.log(`  ${fmtBudgetBar(daySpend, maxDailySpend)}`);
      console.log(`\n  Guards`);
      console.log(fmt("  Loop detection:", policy.loopDetectionEnabled ? "✅ on" : "⬜ off"));
      console.log(fmt("  Syscall protection:", policy.syscallProtectionEnabled ? "✅ on" : "⬜ off"));
      console.log(fmt("  Destructive actions:", policy.destructiveActionsEnabled ? "✅ on" : "⬜ off"));
      console.log(fmt("  Data exfil:", policy.dataExfilEnabled ? "✅ on" : "⬜ off"));
      console.log(fmt("  Prompt injection:", policy.promptInjectionEnabled ? "✅ on" : "⬜ off"));
    } else {
      console.log("\n  ⚠️  No policy configured for this agent.");
    }
    console.log();
  });

// ── policy commands ───────────────────────────────────────────────────────────

const policyCmd = program.command("policy").description("Manage agent policies");

policyCmd
  .command("show <agentId>")
  .description("Show the policy for an agent")
  .action(async (agentId: string) => {
    const policy = await db
      .select()
      .from(policies)
      .where(eq(policies.agentId, agentId))
      .limit(1)
      .then((rows) => rows[0]);

    if (!policy) {
      console.error(`\n  ❌ No policy found for agent '${agentId}'.\n`);
      process.exit(1);
    }

    const allowedEndpoints = JSON.parse(policy.allowedEndpoints) as string[];
    const blockedPatterns = JSON.parse(policy.blockedPatterns) as string[];
    const ruleList = JSON.parse(policy.policyRules) as PolicyRule[];
    const trustedFingerprints = parseJsonArray(policy.trustedIdentityFingerprints);

    console.log(`\n${"─".repeat(60)}`);
    console.log(`  Policy: ${policy.id}`);
    console.log(`${"─".repeat(60)}`);
    console.log(fmt("Agent ID:", policy.agentId));
    console.log(fmt("Max daily spend:", `$${policy.maxDailySpend.toFixed(2)}`));
    console.log(fmt("Per-action cap:", policy.perActionCap > 0 ? `$${policy.perActionCap.toFixed(2)}` : "none"));
    console.log(fmt("Rate limit:", policy.maxRatePerMinute > 0 ? `${policy.maxRatePerMinute}/min` : "none"));
    console.log(fmt("Allowed endpoints:", allowedEndpoints.length > 0 ? allowedEndpoints.join(", ") : "none (open)"));
    console.log(fmt("Blocked patterns:", blockedPatterns.length > 0 ? blockedPatterns.join(", ") : "none"));
    console.log(fmt("Policy rules:", ruleList.length));
    console.log(fmt("Signed identity:", policy.requireSignedIdentity ? "required" : "optional"));
    console.log(fmt("Trusted keys:", trustedFingerprints.length));
    for (const rule of ruleList) {
      console.log(fmt(`  ${rule.effect}:`, `${rule.name} (${rule.description ?? "no description"})`));
    }
    console.log(`\n  Guards`);
    console.log(fmt("  Loop detection:", `${policy.loopDetectionEnabled ? "✅ on" : "⬜ off"} (max ${policy.loopDetectionMaxCount} in ${policy.loopDetectionWindowSec}s)`));
    console.log(fmt("  Syscall protection:", policy.syscallProtectionEnabled ? "✅ on" : "⬜ off"));
    console.log(fmt("  Destructive actions:", policy.destructiveActionsEnabled ? "✅ on" : "⬜ off"));
    console.log(fmt("  Data exfil:", policy.dataExfilEnabled ? "✅ on" : "⬜ off"));
    console.log(fmt("  Prompt injection:", policy.promptInjectionEnabled ? "✅ on" : "⬜ off"));
    console.log(fmt("Updated:", new Date(policy.updatedAt).toISOString()));
    console.log();
  });

policyCmd
  .command("explain [agentId]")
  .description("Explain the effective allow/block rules for an agent")
  .action(async (agentIdArg: string | undefined) => {
    const agentId = resolveAgentId(agentIdArg);
    const policy = await db
      .select()
      .from(policies)
      .where(eq(policies.agentId, agentId))
      .limit(1)
      .then((rows) => rows[0] ?? null);

    if (!policy) {
      console.error(`\n  No policy found for '${agentId}'. Run \`limitrum init\` or \`limitrum policy sync\`.\n`);
      process.exit(1);
    }

    const allowedEndpoints = parseJsonArray(policy.allowedEndpoints);
    const blockedPatterns = parseJsonArray(policy.blockedPatterns);
    const ruleList = JSON.parse(policy.policyRules) as PolicyRule[];
    const trustedFingerprints = parseJsonArray(policy.trustedIdentityFingerprints);

    console.log(`\n  How Limitrum will decide for '${agentId}'`);
    console.log(`  ${"─".repeat(58)}`);
    console.log("  ALLOW when:");
    console.log(`    - target domain is in: ${allowedEndpoints.join(", ") || "none"}`);
    console.log(`    - daily budget stays under $${policy.maxDailySpend.toFixed(2)}`);
    console.log(`    - action amount stays under $${policy.perActionCap.toFixed(2)}`);
    console.log(`    - rate stays under ${policy.maxRatePerMinute}/min`);
    if (policy.requireSignedIdentity) {
      console.log(`    - intent is signed by a trusted agent key (${trustedFingerprints.length} configured)`);
    }
    console.log("\n  BLOCK when:");
    console.log("    - target domain is not allowlisted");
    if (policy.requireSignedIdentity) {
      console.log("    - signed identity proof is missing, expired, invalid, or untrusted");
    }
    console.log("    - budget, rate, syscall, destructive action, or exfil guard triggers");
    console.log(`    - action/target matches: ${blockedPatterns.join(", ") || "no custom patterns"}`);
    if (ruleList.length > 0) {
      console.log("\n  POLICY RULES:");
      for (const rule of ruleList) {
        console.log(`    - ${rule.effect.toUpperCase()} ${rule.name}: ${rule.description ?? "no description"}`);
      }
    }
    console.log("\n  Change it:");
    console.log("    limitrum policy allow api.sendgrid.com");
    console.log('    limitrum policy block "rm\\\\s+-rf"');
    console.log("    limitrum policy approval api.stripe.com --amount-gte 500");
    console.log(`    edit ${policyConfigFile}, then run: limitrum policy sync\n`);
  });

policyCmd
  .command("sync [file]")
  .description("Apply limitrum.policy.yml or limitrum.policy.json to the local policy kernel")
  .action(async (file: string | undefined) => {
    try {
      const config = readPolicyConfig(file);
      if (!config) {
        const fallback = defaultPolicyConfig({ agentId: resolveAgentId() });
        writePolicyConfig(fallback, file ?? policyConfigFile);
        const synced = await syncPolicyConfig(fallback);
        console.log(`\n  Created and synced ${file ?? policyConfigFile}.`);
        for (const row of synced) console.log(fmt(`  ${row.agentId}:`, row.policyId));
        console.log();
        return;
      }

      const synced = await syncPolicyConfig(config);
      console.log(`\n  Synced ${file ?? policyConfigFile} into the local kernel.`);
      for (const row of synced) console.log(fmt(`  ${row.agentId}:`, row.policyId));
      console.log();
    } catch (error) {
      const message = error instanceof Error ? error.message : "policy sync failed";
      console.error(`\n  Policy sync failed: ${message}\n`);
      process.exit(1);
    }
  });

policyCmd
  .command("lint [file]")
  .description("Validate policy structure, regexes, and risky configuration")
  .action((file: string | undefined) => {
    try {
      const config = readPolicyConfig(file);
      if (!config) {
        console.error(`\n  No policy file found. Run \`limitrum init\` first.\n`);
        process.exit(1);
      }
      const issues = lintPolicyConfig(config);
      if (issues.length === 0) {
        console.log(`\n  Policy lint passed for ${file ?? policyConfigFile}.\n`);
        return;
      }

      console.error(`\n  Policy lint failed for ${file ?? policyConfigFile}:`);
      for (const issue of issues) console.error(`  - ${issue}`);
      console.error();
      process.exit(2);
    } catch (error) {
      const message = error instanceof Error ? error.message : "policy lint failed";
      console.error(`\n  Policy lint failed: ${message}\n`);
      process.exit(1);
    }
  });

policyCmd
  .command("test <scenariosFile>")
  .description("Run policy scenarios against the local kernel")
  .action(async (scenariosFile: string) => {
    try {
      const source = fs.readFileSync(path.resolve(process.cwd(), scenariosFile), "utf8");
      const parsed = scenariosFile.endsWith(".yml") || scenariosFile.endsWith(".yaml")
        ? YAML.parse(source) as unknown
        : JSON.parse(source) as unknown;
      const scenarios = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === "object" && Array.isArray((parsed as { scenarios?: unknown[] }).scenarios)
          ? (parsed as { scenarios: unknown[] }).scenarios
          : [];

      let failed = 0;
      for (const entry of scenarios) {
        const scenario = entry as {
          name?: string;
          intent?: Record<string, unknown>;
          expectedDecision?: "allowed" | "blocked";
          expectedGuard?: string;
        };
        const result = await guard.verify(scenario.intent as Parameters<LimitrumGuard["verify"]>[0]);
        const ok =
          (!scenario.expectedDecision || result.decision === scenario.expectedDecision) &&
          (!scenario.expectedGuard || result.guardTriggered === scenario.expectedGuard);
        console.log(
          `  ${ok ? "PASS" : "FAIL"} ${scenario.name ?? "unnamed"} -> ${result.decision}${result.guardTriggered ? ` (${result.guardTriggered})` : ""}`,
        );
        if (!ok) failed++;
      }

      console.log(`\n  Scenarios checked: ${scenarios.length}`);
      console.log(`  Failed: ${failed}\n`);
      if (failed > 0) process.exit(2);
    } catch (error) {
      const message = error instanceof Error ? error.message : "policy test failed";
      console.error(`\n  Policy test failed: ${message}\n`);
      process.exit(1);
    }
  });

policyCmd
  .command("allow <domain>")
  .description("Allow a domain for an agent, then sync the policy")
  .option("--agent-id <agentId>", "Agent identifier from limitrum.config.json by default")
  .action(async (domain: string, opts) => {
    try {
      const agentId = resolveAgentId(opts.agentId);
      const normalized = normalizeDomain(domain);
      const config = await loadEditablePolicyConfig(agentId);
      const agent = upsertConfigAgent(config, agentId);
      agent.allowDomains = uniqueStrings([...(agent.allowDomains ?? []), normalized]);
      writePolicyConfig(config);
      await syncPolicyConfig(config);
      console.log(`\n  Allowed '${normalized}' for '${agentId}'.`);
      console.log(`  Updated ${policyConfigFile} and local policy store.\n`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "policy allow failed";
      console.error(`\n  Policy allow failed: ${message}\n`);
      process.exit(1);
    }
  });

policyCmd
  .command("block <pattern>")
  .description("Block an action/target regex pattern for an agent, then sync the policy")
  .option("--agent-id <agentId>", "Agent identifier from limitrum.config.json by default")
  .action(async (pattern: string, opts) => {
    try {
      const agentId = resolveAgentId(opts.agentId);
      const config = await loadEditablePolicyConfig(agentId);
      const agent = upsertConfigAgent(config, agentId);
      agent.blockPatterns = uniqueStrings([...(agent.blockPatterns ?? []), pattern]);
      writePolicyConfig(config);
      await syncPolicyConfig(config);
      console.log(`\n  Blocked pattern '${pattern}' for '${agentId}'.`);
      console.log(`  Updated ${policyConfigFile} and local policy store.\n`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "policy block failed";
      console.error(`\n  Policy block failed: ${message}\n`);
      process.exit(1);
    }
  });

policyCmd
  .command("approval <domain>")
  .description("Require explicit approval metadata for a domain above an amount")
  .option("--agent-id <agentId>", "Agent identifier from limitrum.config.json by default")
  .option("--amount-gte <usd>", "Require approval at or above this amount", "500")
  .action(async (domain: string, opts) => {
    try {
      const agentId = resolveAgentId(opts.agentId);
      const normalized = normalizeDomain(domain);
      const amountGte = parseOptionalNumber(opts.amountGte, 500) ?? 500;
      const config = await loadEditablePolicyConfig(agentId);
      const agent = upsertConfigAgent(config, agentId);
      const rules = agent.rules ?? [];
      const ruleName = `approval-required-${normalized.replace(/[^a-z0-9]+/gi, "-")}-${amountGte}`;
      agent.rules = [
        ...rules.filter((rule) => rule.name !== ruleName),
        {
          name: ruleName,
          effect: "require_approval",
          priority: 850,
          description: `Require approval for ${normalized} actions at or above $${amountGte}.`,
          match: {
            domains: [normalized],
            amountGte,
          },
        },
      ];
      writePolicyConfig(config);
      await syncPolicyConfig(config);
      console.log(`\n  Approval now required for '${normalized}' at or above $${amountGte}.`);
      console.log(`  Updated ${policyConfigFile} and local policy store.\n`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "policy approval failed";
      console.error(`\n  Policy approval failed: ${message}\n`);
      process.exit(1);
    }
  });

const identityCmd = program.command("identity").description("Manage signed agent identities");

identityCmd
  .command("generate")
  .description("Create an Ed25519 agent identity and optionally trust it in policy")
  .option("--agent-id <agentId>", "Agent identifier from limitrum.config.json by default")
  .option("--out <dir>", "Output directory for key files", ".limitrum")
  .option("--trust", "Add the public key fingerprint to limitrum.policy.yml and sync")
  .option("--require", "Require signed identity for this agent when trusting the key")
  .action(async (opts) => {
    try {
      const agentId = resolveAgentId(opts.agentId);
      const outDir = path.resolve(process.cwd(), String(opts.out ?? ".limitrum"));
      fs.mkdirSync(outDir, { recursive: true });

      const identity = createLimitrumIdentity();
      const privatePath = path.join(outDir, `${agentId}.ed25519.private.pem`);
      const publicPath = path.join(outDir, `${agentId}.ed25519.public.pem`);
      fs.writeFileSync(privatePath, identity.privateKey, { encoding: "utf8", mode: 0o600 });
      fs.writeFileSync(publicPath, identity.publicKey, "utf8");

      if (opts.trust) {
        const config = await loadEditablePolicyConfig(agentId);
        const agent = upsertConfigAgent(config, agentId);
        agent.identity = {
          requireSignedIdentity: Boolean(opts.require),
          trustedFingerprints: uniqueStrings([
            ...(agent.identity?.trustedFingerprints ?? []),
            identity.fingerprint,
          ]),
        };
        writePolicyConfig(config);
        await syncPolicyConfig(config);
      }

      console.log("\n  Created Limitrum agent identity.");
      console.log(fmt("Agent ID:", agentId));
      console.log(fmt("Private key:", path.relative(process.cwd(), privatePath)));
      console.log(fmt("Public key:", path.relative(process.cwd(), publicPath)));
      console.log(fmt("Fingerprint:", identity.fingerprint));
      if (opts.trust) {
        console.log(fmt("Policy trust:", opts.require ? "trusted and required" : "trusted"));
      }
      console.log("\n  Use it:");
      console.log(
        `    limitrum verify --action fetch --target api.github.com --identity-key ${path.relative(process.cwd(), privatePath)} --json`,
      );
      console.log();
    } catch (error) {
      const message = error instanceof Error ? error.message : "identity generation failed";
      console.error(`\n  Identity generation failed: ${message}\n`);
      process.exit(1);
    }
  });

identityCmd
  .command("trust <publicKeyOrFingerprint>")
  .description("Trust a public key file or fingerprint for an agent")
  .option("--agent-id <agentId>", "Agent identifier from limitrum.config.json by default")
  .option("--require", "Require signed identity for this agent")
  .action(async (publicKeyOrFingerprint: string, opts) => {
    try {
      const agentId = resolveAgentId(opts.agentId);
      const resolved = path.resolve(process.cwd(), publicKeyOrFingerprint);
      const keyOrFingerprint = fs.existsSync(resolved)
        ? fs.readFileSync(resolved, "utf8")
        : publicKeyOrFingerprint;
      const fingerprint = keyOrFingerprint.includes("BEGIN PUBLIC KEY")
        ? fingerprintPublicKey(keyOrFingerprint)
        : keyOrFingerprint.trim();

      const config = await loadEditablePolicyConfig(agentId);
      const agent = upsertConfigAgent(config, agentId);
      agent.identity = {
        requireSignedIdentity: Boolean(opts.require ?? agent.identity?.requireSignedIdentity),
        trustedFingerprints: uniqueStrings([
          ...(agent.identity?.trustedFingerprints ?? []),
          fingerprint,
        ]),
      };
      writePolicyConfig(config);
      await syncPolicyConfig(config);

      console.log(`\n  Trusted identity fingerprint for '${agentId}'.`);
      console.log(fmt("Fingerprint:", fingerprint));
      console.log(fmt("Signed identity:", agent.identity.requireSignedIdentity ? "required" : "optional"));
      console.log(`  Updated ${policyConfigFile} and local policy store.\n`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "identity trust failed";
      console.error(`\n  Identity trust failed: ${message}\n`);
      process.exit(1);
    }
  });

policyCmd
  .command("apply <agentId>")
  .description("Create or update a policy for an agent (interactive)")
  .option("--max-daily-spend <usd>", "Maximum daily spend in USD", "50")
  .option("--per-action-cap <usd>", "Per-action cost cap in USD (0 = disabled)", "0")
  .option("--rate-limit <rpm>", "Max actions per minute (0 = disabled)", "0")
  .option("--allowlist <domains>", "Comma-separated list of allowed domains", "")
  .option("--no-loop-detection", "Disable loop detection guard")
  .option("--no-syscall-protection", "Disable syscall protection guard")
  .option("--no-destructive-guard", "Disable destructive action guard")
  .option("--no-data-exfil", "Disable data exfiltration guard")
  .option("--prompt-injection", "Enable prompt injection shield")
  .action(async (agentId: string, opts) => {
    const agent = await db
      .select()
      .from(agents)
      .where(eq(agents.id, agentId))
      .limit(1)
      .then((rows) => rows[0]);

    if (!agent) {
      console.error(`\n  ❌ Agent '${agentId}' not found.\n`);
      process.exit(1);
    }

    const now = Date.now();
    const maxDailySpend = Number(opts.maxDailySpend);
    const perActionCap = Number(opts.perActionCap);
    const maxRatePerMinute = Number(opts.rateLimit);
    const allowedEndpoints = (opts.allowlist as string)
      ? (opts.allowlist as string).split(",").map((s: string) => s.trim()).filter(Boolean)
      : [];

    const existing = await db
      .select()
      .from(policies)
      .where(eq(policies.agentId, agentId))
      .limit(1)
      .then((rows) => rows[0] ?? null);

    const policyValues = {
      agentId,
      maxDailySpend,
      perActionCap,
      maxRatePerMinute,
      allowedEndpoints: JSON.stringify(allowedEndpoints),
      loopDetectionEnabled: opts.loopDetection !== false ? 1 : 0,
      loopDetectionMaxCount: 5,
      loopDetectionWindowSec: 10,
      syscallProtectionEnabled: opts.syscallProtection !== false ? 1 : 0,
      destructiveActionsEnabled: opts.destructiveGuard !== false ? 1 : 0,
      dataExfilEnabled: opts.dataExfil !== false ? 1 : 0,
      promptInjectionEnabled: opts.promptInjection ? 1 : 0,
      blockedPatterns: "[]",
      updatedAt: now,
    };

    if (existing) {
      await db.update(policies).set(policyValues).where(eq(policies.id, existing.id));
      console.log(`\n  ✅ Policy updated for agent '${agentId}'.\n`);
    } else {
      await db.insert(policies).values({
        id: `policy_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
        ...policyValues,
        createdAt: now,
      });
      console.log(`\n  ✅ Policy created for agent '${agentId}'.\n`);
    }
  });

// ── logs commands ─────────────────────────────────────────────────────────────

const logsCmd = program.command("logs").description("View intent audit logs");

logsCmd
  .command("tail [agentId]")
  .description("Show the most recent intent logs")
  .option("-n, --lines <n>", "Number of lines to show", "20")
  .option("--decision <d>", "Filter by decision: allowed | blocked")
  .option("--guard <name>", "Filter by guard triggered")
  .action(async (agentId: string | undefined, opts) => {
    const limit = Number(opts.lines);
    const decision = opts.decision as string | undefined;
    const guardFilter = opts.guard as string | undefined;

    const conditions = [];
    if (agentId) conditions.push(eq(intentLogs.agentId, agentId));
    if (decision) conditions.push(eq(intentLogs.decision, decision));
    if (guardFilter) conditions.push(eq(intentLogs.guardTriggered, guardFilter));

    const rows = await db
      .select()
      .from(intentLogs)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(intentLogs.createdAt), desc(intentLogs.id))
      .limit(limit);

    if (rows.length === 0) {
      console.log("\n  No logs found.\n");
      return;
    }

    console.log(`\n${"─".repeat(80)}`);
    console.log(`  Intent Logs (last ${rows.length})`);
    console.log(`${"─".repeat(80)}`);

    for (const log of rows) {
      const ts = new Date(log.createdAt).toISOString();
      const guard_ = log.guardTriggered ? ` [${log.guardTriggered}]` : "";
      console.log(
        `  ${ts}  ${fmtDecision(log.decision)}${guard_}`,
      );
      console.log(`    Agent: ${log.agentId} | Action: ${log.action}`);
      console.log(`    Target: ${log.target} | Amount: $${log.amount.toFixed(2)}`);
      console.log(`    Reason: ${log.reason}`);
      if (log.eventHash) console.log(`    Audit hash: ${log.eventHash}`);
      if (log.chainHash) console.log(`    Chain hash: ${log.chainHash}`);
      console.log();
    }
  });

logsCmd
  .command("verify [agentId]")
  .description("Recompute audit hashes for recent logs and report tampering")
  .option("-n, --lines <n>", "Number of lines to verify", "100")
  .action(async (agentId: string | undefined, opts) => {
    const limit = Number(opts.lines);
    const conditions = agentId ? [eq(intentLogs.agentId, agentId)] : [];
    const rows = await db
      .select()
      .from(intentLogs)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(intentLogs.createdAt), desc(intentLogs.id))
      .limit(limit);

    let ok = 0;
    let chainOk = 0;
    let failed = 0;
    const { sha256Json } = await import("@limitrum/sdk");
    const orderedRows = [...rows].reverse();
    let expectedPrevious: string | null = orderedRows[0]?.previousEventHash ?? null;

    for (const log of orderedRows) {
      if (!log.eventHash || !log.policyHash || !log.intentHash) {
        failed++;
        continue;
      }
      const expected = sha256Json({
        agentId: log.agentId,
        policyId: log.policyId,
        action: log.action,
        target: log.target,
        decision: log.decision,
        reason: log.reason,
        guardTriggered: log.guardTriggered,
        amount: log.amount,
        estimatedCostUsd: log.estimatedCostUsd,
        metadata: JSON.parse(log.metadata || "{}") as unknown,
        policyHash: log.policyHash,
        intentHash: log.intentHash,
        createdAt: log.createdAt,
      });
      const expectedChain = sha256Json({
        previousEventHash: log.previousEventHash ?? null,
        eventHash: log.eventHash,
        agentId: log.agentId,
      });
      const eventValid = expected === log.eventHash;
      const chainValid =
        Boolean(log.chainHash) &&
        expectedChain === log.chainHash &&
        (log.previousEventHash ?? null) === expectedPrevious;

      if (eventValid) ok++;
      if (chainValid) chainOk++;
      if (!eventValid || !chainValid) failed++;
      expectedPrevious = log.eventHash;
    }

    console.log(`\n  Audit verification`);
    console.log(fmt("Checked:", rows.length));
    console.log(fmt("Valid events:", ok));
    console.log(fmt("Valid chain:", chainOk));
    console.log(fmt("Failed:", failed));
    console.log();
    if (failed > 0) process.exit(2);
  });

logsCmd
  .command("stats [agentId]")
  .description("Show aggregate statistics for intent logs")
  .action(async (agentId: string | undefined) => {
    const now = Date.now();
    const startOfDay = getStartOfUtcDayMs(now);

    const baseCondition = agentId ? eq(intentLogs.agentId, agentId) : undefined;

    const [total, allowedCount, blockedCount, todayCount, topGuards] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)` })
        .from(intentLogs)
        .where(baseCondition)
        .then((rows) => Number(rows[0]?.count ?? 0)),

      db
        .select({ count: sql<number>`count(*)` })
        .from(intentLogs)
        .where(baseCondition ? and(baseCondition, eq(intentLogs.decision, "allowed")) : eq(intentLogs.decision, "allowed"))
        .then((rows) => Number(rows[0]?.count ?? 0)),

      db
        .select({ count: sql<number>`count(*)` })
        .from(intentLogs)
        .where(baseCondition ? and(baseCondition, eq(intentLogs.decision, "blocked")) : eq(intentLogs.decision, "blocked"))
        .then((rows) => Number(rows[0]?.count ?? 0)),

      db
        .select({ count: sql<number>`count(*)` })
        .from(intentLogs)
        .where(
          baseCondition
            ? and(baseCondition, gte(intentLogs.createdAt, startOfDay))
            : gte(intentLogs.createdAt, startOfDay),
        )
        .then((rows) => Number(rows[0]?.count ?? 0)),

      db
        .select({
          guard: intentLogs.guardTriggered,
          count: sql<number>`count(*)`,
        })
        .from(intentLogs)
        .where(
          baseCondition
            ? and(baseCondition, eq(intentLogs.decision, "blocked"))
            : eq(intentLogs.decision, "blocked"),
        )
        .groupBy(intentLogs.guardTriggered)
        .orderBy(desc(sql`count(*)`))
        .limit(5),
    ]);

    const blockRate = total > 0 ? ((blockedCount / total) * 100).toFixed(1) : "0.0";

    console.log(`\n${"─".repeat(50)}`);
    console.log(`  Log Statistics${agentId ? ` — ${agentId}` : " — All Agents"}`);
    console.log(`${"─".repeat(50)}`);
    console.log(fmt("Total intents:", total));
    console.log(fmt("Allowed:", allowedCount));
    console.log(fmt("Blocked:", blockedCount));
    console.log(fmt("Block rate:", `${blockRate}%`));
    console.log(fmt("Today:", todayCount));

    if (topGuards.length > 0) {
      console.log(`\n  Top Guards Triggered`);
      for (const g of topGuards) {
        console.log(fmt(`  ${g.guard ?? "unknown"}:`, Number(g.count)));
      }
    }
    console.log();
  });

// ── budget commands ───────────────────────────────────────────────────────────

const budgetCmd = program.command("budget").description("Budget reporting");

budgetCmd
  .command("report [agentId]")
  .description("Show budget utilization report")
  .action(async (agentId: string | undefined) => {
    const now = Date.now();
    const startOfDay = getStartOfUtcDayMs(now);

    const agentRows = agentId
      ? await db.select().from(agents).where(eq(agents.id, agentId))
      : await db.select().from(agents);

    if (agentRows.length === 0) {
      console.log("\n  No agents found.\n");
      return;
    }

    console.log(`\n${"─".repeat(60)}`);
    console.log(`  Budget Report — ${new Date(now).toUTCString()}`);
    console.log(`${"─".repeat(60)}\n`);

    for (const agent of agentRows) {
      const policy = await db
        .select()
        .from(policies)
        .where(eq(policies.agentId, agent.id))
        .limit(1)
        .then((rows) => rows[0] ?? null);

      const daySpend = await db
        .select({ total: sql<number>`coalesce(sum(${intentLogs.amount}), 0)` })
        .from(intentLogs)
        .where(
          and(
            eq(intentLogs.agentId, agent.id),
            eq(intentLogs.decision, "allowed"),
            gte(intentLogs.createdAt, startOfDay),
          ),
        )
        .then((rows) => Number(rows[0]?.total ?? 0));

      const maxDailySpend = policy?.maxDailySpend ?? 0;
      const remaining = Math.max(0, maxDailySpend - daySpend);
      const pct = maxDailySpend > 0 ? (daySpend / maxDailySpend) * 100 : 0;
      const statusIcon = pct >= 100 ? "🔴" : pct >= 80 ? "🟡" : "🟢";

      console.log(`  ${statusIcon} ${agent.name} (${agent.id})`);
      console.log(`     Spent today:  $${daySpend.toFixed(2)} / $${maxDailySpend.toFixed(2)}`);
      console.log(`     Remaining:    $${remaining.toFixed(2)}`);
      console.log(`     ${fmtBudgetBar(daySpend, maxDailySpend)}`);
      console.log();
    }
  });

// ── Helpers ───────────────────────────────────────────────────────────────────

async function ensureSimulationAgent(agentId: string, budget: number) {
  const now = Date.now();
  const organizationId = "org_limitrum_demo";
  const policyId = `policy_${agentId}`;
  const allowlist = JSON.stringify(["api.stripe.com", "api.openai.com", "api.github.com"]);

  await db
    .insert(organizations)
    .values({ id: organizationId, name: "Limitrum Demo Org", createdAt: now })
    .onConflictDoNothing();

  await db
    .insert(agents)
    .values({
      id: agentId,
      organizationId,
      name: "Unsafe Agent Simulation",
      environment: "development",
      status: "active",
      createdAt: now,
    })
    .onConflictDoNothing();

  await db
    .insert(policies)
    .values({
      id: policyId,
      agentId,
      maxDailySpend: budget,
      perActionCap: 0,
      maxRatePerMinute: 0,
      allowedEndpoints: allowlist,
      loopDetectionEnabled: 1,
      loopDetectionMaxCount: 5,
      loopDetectionWindowSec: 10,
      syscallProtectionEnabled: 1,
      destructiveActionsEnabled: 1,
      dataExfilEnabled: 1,
      promptInjectionEnabled: 0,
      blockedPatterns: "[]",
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: policies.id,
      set: {
        maxDailySpend: budget,
        allowedEndpoints: allowlist,
        updatedAt: now,
      },
    });
}

program.parse(process.argv);
