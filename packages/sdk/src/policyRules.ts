export type PolicyRuleEffect = "allow" | "deny" | "require_approval";

export type PolicyRuleMatch = {
  agentIds?: string[];
  principalIds?: string[];
  capabilities?: string[];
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

export type PolicyRule = {
  name: string;
  effect: PolicyRuleEffect;
  description?: string;
  priority?: number;
  match: PolicyRuleMatch;
};

export type PolicyRuleVerdict =
  | {
      matched: false;
    }
  | {
      matched: true;
      rule: PolicyRule;
      blocked: boolean;
      reason: string;
      guardTriggered: string;
    };

function parsePattern(pattern: string): RegExp | null {
  try {
    return new RegExp(pattern, "i");
  } catch {
    return null;
  }
}

function normalize(value: string) {
  return value.trim().toLowerCase();
}

function getToolName(metadata: Record<string, unknown> | undefined) {
  const value = metadata?.toolName;
  return typeof value === "string" ? value : undefined;
}

function getMetadataString(metadata: Record<string, unknown> | undefined, key: string) {
  const value = metadata?.[key];
  return typeof value === "string" ? value : undefined;
}

function hasFreshApproval(metadata: Record<string, unknown> | undefined) {
  const candidate = metadata?.limitrumApproval ?? metadata?.approval;
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return false;

  const approval = candidate as Record<string, unknown>;
  if (approval.approved !== true) return false;
  if (typeof approval.approvedBy !== "string" || approval.approvedBy.trim() === "") return false;
  if (typeof approval.approvalId !== "string" || approval.approvalId.trim() === "") return false;

  if (approval.expiresAt !== undefined) {
    if (typeof approval.expiresAt !== "string") return false;
    const expiresAt = Date.parse(approval.expiresAt);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;
  }

  return true;
}

function matchesAnyExact(value: string, candidates: string[] | undefined) {
  if (!candidates || candidates.length === 0) return true;
  const normalized = normalize(value);
  return candidates.some((candidate) => normalize(candidate) === normalized);
}

function matchesDomain(targetHost: string, domains: string[] | undefined) {
  if (!domains || domains.length === 0) return true;
  const normalizedHost = normalize(targetHost);
  return domains.some((domain) => {
    const normalizedDomain = normalize(domain);
    return normalizedHost === normalizedDomain || normalizedHost.endsWith(`.${normalizedDomain}`);
  });
}

function matchesPattern(value: string, pattern: string | undefined) {
  if (!pattern) return true;
  const regex = parsePattern(pattern);
  return regex ? regex.test(value) : false;
}

function ruleMatches(input: {
  rule: PolicyRule;
  agentId: string;
  action: string;
  target: string;
  targetHost: string;
  amount: number;
  metadata?: Record<string, unknown>;
  metadataString: string;
}) {
  const { rule, action, target, targetHost, amount, metadata, metadataString } = input;
  const match = rule.match ?? {};
  const toolName = getToolName(metadata);
  const principalId = getMetadataString(metadata, "principalId");
  const capability = getMetadataString(metadata, "capability");

  if (!matchesAnyExact(input.agentId, match.agentIds)) return false;
  if (match.principalIds && (!principalId || !matchesAnyExact(principalId, match.principalIds))) {
    return false;
  }
  if (match.capabilities && (!capability || !matchesAnyExact(capability, match.capabilities))) {
    return false;
  }
  if (!matchesAnyExact(action, match.actions)) return false;
  if (!matchesPattern(action, match.actionPattern)) return false;
  if (!matchesDomain(targetHost, match.domains)) return false;
  if (!matchesAnyExact(target, match.targets)) return false;
  if (!matchesPattern(target, match.targetPattern)) return false;
  if (match.toolNames && (!toolName || !matchesAnyExact(toolName, match.toolNames))) return false;
  if (typeof match.amountGte === "number" && amount < match.amountGte) return false;
  if (typeof match.amountGt === "number" && amount <= match.amountGt) return false;
  if (!matchesPattern(metadataString, match.metadataPattern)) return false;

  return true;
}

export function parsePolicyRules(raw: string | null | undefined): PolicyRule[] {
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter((entry): entry is Partial<PolicyRule> & { name: string; effect: string } => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
        return typeof entry.name === "string" && typeof entry.effect === "string";
      })
      .filter((entry) =>
        entry.effect === "allow" ||
        entry.effect === "deny" ||
        entry.effect === "require_approval",
      )
      .map((entry) => ({
        name: entry.name,
        effect: entry.effect as PolicyRuleEffect,
        description: typeof entry.description === "string" ? entry.description : undefined,
        priority: typeof entry.priority === "number" ? entry.priority : 0,
        match:
          entry.match && typeof entry.match === "object" && !Array.isArray(entry.match)
            ? (entry.match as PolicyRuleMatch)
            : {},
      }))
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  } catch {
    return [];
  }
}

export function evaluatePolicyRules(input: {
  rules: PolicyRule[];
  agentId: string;
  action: string;
  target: string;
  targetHost: string;
  amount: number;
  metadata?: Record<string, unknown>;
  metadataString: string;
}): PolicyRuleVerdict {
  for (const rule of input.rules) {
    if (!ruleMatches({ ...input, rule })) continue;

    if (rule.effect === "allow") {
      return {
        matched: true,
        rule,
        blocked: false,
        reason: rule.description ?? `Policy rule '${rule.name}' allowed this action.`,
        guardTriggered: `rule:${rule.name}`,
      };
    }

    if (rule.effect === "require_approval" && hasFreshApproval(input.metadata)) {
      return {
        matched: true,
        rule,
        blocked: false,
        reason: `Policy rule '${rule.name}' required approval and a valid approval was provided.`,
        guardTriggered: `rule:${rule.name}`,
      };
    }

    return {
      matched: true,
      rule,
      blocked: true,
      reason:
        rule.description ??
        (rule.effect === "require_approval"
          ? `Policy rule '${rule.name}' requires human approval.`
          : `Policy rule '${rule.name}' denied this action.`),
      guardTriggered: rule.effect === "require_approval" ? "approval-required" : `rule:${rule.name}`,
    };
  }

  return { matched: false };
}
