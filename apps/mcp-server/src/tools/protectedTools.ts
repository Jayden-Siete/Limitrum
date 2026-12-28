import type { Tenant } from "../tenants.js";
import { serverGuard } from "../governance.js";
import type { VerifyIntentResult } from "@limitrum/sdk";


const defaultAgentId = process.env.LIMITRUM_MCP_AGENT_ID ?? "agent_local";
const maxOutputChars = 4_000;

type ProtectedToolInput = {
  agentId?: string;
  amount?: number;
  estimatedCostUsd?: number;
  dryRun?: boolean;
  [key: string]: unknown;
};

type ProtectedToolResult = {
  tool: string;
  executed: boolean;
  dryRun: boolean;
  verdict: VerifyIntentResult;
  output?: unknown;
  timestamp: string;
};

type ProtectedToolDefinition = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
};

function getString(input: Record<string, unknown>, key: string, fallback = "") {
  const value = input[key];
  return typeof value === "string" ? value : fallback;
}

function shouldExecute(input: ProtectedToolInput, envName: string) {
  return input.dryRun === false && process.env[envName] === "true";
}

async function verify(guard: typeof serverGuard, input: ProtectedToolInput, action: string, target: string) {
  const amount = Math.max(input.amount ?? 0, input.estimatedCostUsd ?? 0);
  return guard.verify({
    agentId: input.agentId ?? defaultAgentId,
    action,
    target,
    amount,
    estimatedCostUsd: input.estimatedCostUsd ?? amount,
    metadata: {
      integration: "limitrum-mcp-protected-tool",
      rawInput: input,
    },
  });
}

function result(tool: string, verdict: VerifyIntentResult, executed: boolean, dryRun: boolean, output?: unknown): ProtectedToolResult {
  return {
    tool,
    executed,
    dryRun,
    verdict,
    output,
    timestamp: new Date().toISOString(),
  };
}

async function runHttpFetch(rawInput: ProtectedToolInput, guard: typeof serverGuard): Promise<ProtectedToolResult> {
  const url = getString(rawInput, "url");
  const method = getString(rawInput, "method", "GET").toUpperCase();
  const verdict = await verify(guard, rawInput, `fetch.${method.toLowerCase()}`, url);
  if (!verdict.allowed) return result("limitrum_http_fetch", verdict, false, true);

  const dryRun = !shouldExecute(rawInput, "LIMITRUM_MCP_ENABLE_NETWORK");
  if (dryRun) {
    return result("limitrum_http_fetch", verdict, false, true, {
      message: "Network execution is disabled. Set LIMITRUM_MCP_ENABLE_NETWORK=true and dryRun=false to execute.",
      wouldFetch: { method, url },
    });
  }

  const destination = new URL(url);
  const origins = (process.env.LIMITRUM_MCP_FETCH_ORIGINS ?? "").split(",").map(value => value.trim());
  if (destination.protocol !== "https:" || destination.username || destination.password ||
      !origins.includes(destination.origin) || !["GET", "HEAD"].includes(method)) {
    throw new Error("Only GET and HEAD on configured HTTPS origins are enabled.");
  }
  const response = await fetch(destination, { method, redirect: "error", signal: AbortSignal.timeout(10_000) });
  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  let body = "";
  if (reader) {
    try {
      while (body.length < maxOutputChars) {
        const chunk = await reader.read();
        if (chunk.done) break;
        body += decoder.decode(chunk.value, { stream: true });
      }
      body = (body + decoder.decode()).slice(0, maxOutputChars);
    } finally {
      await reader.cancel();
    }
  }
  return result("limitrum_http_fetch", verdict, true, false, {
    status: response.status,
    contentType: response.headers.get("content-type"),
    body,
  });
}

async function runShellExec(rawInput: ProtectedToolInput, guard: typeof serverGuard): Promise<ProtectedToolResult> {
  const command = getString(rawInput, "command");
  const verdict = await verify(guard, rawInput, "shell.exec", "local.safe-shell");
  if (!verdict.allowed) return result("limitrum_shell_exec", verdict, false, true);

  return result("limitrum_shell_exec", verdict, false, true, {
    message: "Shell commands are preview-only. Use an isolated application runner for execution.",
    wouldRun: command,
  });
}

async function runGithubCreateIssue(rawInput: ProtectedToolInput, guard: typeof serverGuard): Promise<ProtectedToolResult> {
  const repo = getString(rawInput, "repo");
  const title = getString(rawInput, "title");
  const body = getString(rawInput, "body");
  const target = `api.github.com/repos/${repo}/issues`;
  const verdict = await verify(guard, rawInput, "github.createIssue", target);
  if (!verdict.allowed) return result("limitrum_github_create_issue", verdict, false, true);

  const dryRun = !shouldExecute(rawInput, "LIMITRUM_MCP_ENABLE_GITHUB") || !process.env.GITHUB_TOKEN;
  if (dryRun) {
    return result("limitrum_github_create_issue", verdict, false, true, {
      message: "GitHub execution is disabled or GITHUB_TOKEN is missing.",
      wouldCreateIssue: { repo, title, body },
    });
  }

  if (!/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(repo) || /\/\.{1,2}$/.test(repo) ||
      repo !== process.env.LIMITRUM_MCP_GITHUB_REPO || !title.trim()) {
    throw new Error("A title and the configured GitHub repository are required.");
  }
  const response = await fetch(`https://${target}`, {
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
    method: "POST",
    headers: {
      "Accept": "application/vnd.github+json",
      "Authorization": `Bearer ${process.env.GITHUB_TOKEN}`,
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify({ title, body }),
  });
  const payload = await response.json();
  return result("limitrum_github_create_issue", verdict, response.ok, false, payload);
}

async function runStripeCreateCharge(rawInput: ProtectedToolInput, guard: typeof serverGuard): Promise<ProtectedToolResult> {
  const amount = rawInput.amount;
  if (amount === undefined || amount <= 0) throw new Error("Positive amount required");
  const customerId = getString(rawInput, "customerId");
  const currency = getString(rawInput, "currency", "usd");
  const verdict = await verify(guard,
    {
      ...rawInput,
      amount,
      estimatedCostUsd: rawInput.estimatedCostUsd ?? amount,
    },
    "stripe.createCharge",
    "api.stripe.com/v1/charges",
  );
  if (!verdict.allowed) return result("limitrum_stripe_create_charge", verdict, false, true);

  return result("limitrum_stripe_create_charge", verdict, false, true, {
    message: "Stripe execution is intentionally dry-run in the public MCP server.",
    wouldCreateCharge: { customerId, amount, currency },
  });
}

export const protectedToolDefinitions: ProtectedToolDefinition[] = [
  {
    name: "limitrum_http_fetch",
    description: "Protected HTTP fetch. Limitrum checks domain policy before network execution.",
    inputSchema: {
      type: "object",
      properties: {
        agentId: { type: "string" },
        url: { type: "string" },
        method: { type: "string", default: "GET" },
        estimatedCostUsd: { type: "number", default: 1 },
        dryRun: { type: "boolean", default: true },
      },
      required: ["url"],
      additionalProperties: true,
    },
  },
  {
    name: "limitrum_shell_exec",
    description: "Preview a shell command against policy. Never executes commands.",
    inputSchema: {
      type: "object",
      properties: {
        agentId: { type: "string" },
        command: { type: "string" },
        cwd: { type: "string" },
        dryRun: { type: "boolean", default: true },
      },
      required: ["command"],
      additionalProperties: true,
    },
  },
  {
    name: "limitrum_github_create_issue",
    description: "Protected GitHub issue creation. Limitrum checks policy before touching GitHub.",
    inputSchema: {
      type: "object",
      properties: {
        agentId: { type: "string" },
        repo: { type: "string", description: "owner/repo" },
        title: { type: "string" },
        body: { type: "string" },
        dryRun: { type: "boolean", default: true },
      },
      required: ["repo", "title"],
      additionalProperties: true,
    },
  },
  {
    name: "limitrum_stripe_create_charge",
    description: "Protected Stripe charge dry-run. Limitrum enforces spend limits before charging.",
    inputSchema: {
      type: "object",
      properties: {
        agentId: { type: "string" },
        customerId: { type: "string" },
        amount: { type: "number" },
        currency: { type: "string", default: "usd" },
      },
      required: ["customerId", "amount"],
      additionalProperties: true,
    },
  },
];

export async function runProtectedTool(name: string, rawArgs: unknown, tenant?: Tenant) {
  const input = structuredClone(rawArgs ?? {}) as ProtectedToolInput;
  const guard = tenant?.guard ?? serverGuard;
  if (tenant) {
    if (input.agentId !== undefined && input.agentId !== tenant.agentId) throw Error("Invalid agent");
    if (input.dryRun === false) throw Error("Tenant gateway tools are preview-only");
    input.agentId = tenant.agentId;
    input.dryRun = true;
  }
  for (const value of [input.amount, input.estimatedCostUsd]) {
    if (value !== undefined && (typeof value !== "number" || !Number.isFinite(value) || value < 0)) {
      throw new Error("Invalid cost");
    }
  }
  if (input.dryRun === false && input.agentId !== undefined && input.agentId !== defaultAgentId) {
    throw new Error("Execution requires the server-configured agent.");
  }
  switch (name) {
    case "limitrum_http_fetch":
      return runHttpFetch(input, guard);
    case "limitrum_shell_exec":
      return runShellExec(input, guard);
    case "limitrum_github_create_issue":
      return runGithubCreateIssue(input, guard);
    case "limitrum_stripe_create_charge":
      return runStripeCreateCharge(input, guard);
    default:
      throw new Error(`Unknown protected Limitrum tool: ${name}`);
  }
}

export function isProtectedTool(name: string) {
  return protectedToolDefinitions.some((tool) => tool.name === name);
}
