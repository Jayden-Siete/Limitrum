import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { LimitrumGuard, type VerifyIntentResult } from "@limitrum/sdk";

const execFileAsync = promisify(execFile);
const guard = new LimitrumGuard();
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

function getNumber(input: Record<string, unknown>, key: string, fallback = 0) {
  const value = input[key];
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

function shouldExecute(input: ProtectedToolInput, envName: string) {
  return input.dryRun === false && process.env[envName] === "true";
}

async function verify(input: ProtectedToolInput, action: string, target: string) {
  const amount = input.amount ?? input.estimatedCostUsd ?? 0;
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

async function runHttpFetch(rawInput: ProtectedToolInput): Promise<ProtectedToolResult> {
  const url = getString(rawInput, "url");
  const method = getString(rawInput, "method", "GET").toUpperCase();
  const verdict = await verify(rawInput, `fetch.${method.toLowerCase()}`, url);
  if (!verdict.allowed) return result("limitrum_http_fetch", verdict, false, true);

  const dryRun = !shouldExecute(rawInput, "LIMITRUM_MCP_ENABLE_NETWORK");
  if (dryRun) {
    return result("limitrum_http_fetch", verdict, false, true, {
      message: "Network execution is disabled. Set LIMITRUM_MCP_ENABLE_NETWORK=true and dryRun=false to execute.",
      wouldFetch: { method, url },
    });
  }

  const response = await fetch(url, { method });
  const body = (await response.text()).slice(0, maxOutputChars);
  return result("limitrum_http_fetch", verdict, true, false, {
    status: response.status,
    headers: Object.fromEntries(response.headers.entries()),
    body,
  });
}

async function runShellExec(rawInput: ProtectedToolInput): Promise<ProtectedToolResult> {
  const command = getString(rawInput, "command");
  const verdict = await verify(rawInput, "shell.exec", "local.safe-shell");
  if (!verdict.allowed) return result("limitrum_shell_exec", verdict, false, true);

  const dryRun = !shouldExecute(rawInput, "LIMITRUM_MCP_ENABLE_SHELL");
  if (dryRun) {
    return result("limitrum_shell_exec", verdict, false, true, {
      message: "Shell execution is disabled. Set LIMITRUM_MCP_ENABLE_SHELL=true and dryRun=false to execute.",
      wouldRun: command,
    });
  }

  const shell = process.platform === "win32" ? "cmd.exe" : "sh";
  const args = process.platform === "win32" ? ["/c", command] : ["-lc", command];
  const { stdout, stderr } = await execFileAsync(shell, args, {
    cwd: getString(rawInput, "cwd", process.cwd()),
    timeout: 10_000,
    maxBuffer: 128_000,
  });

  return result("limitrum_shell_exec", verdict, true, false, {
    stdout: stdout.slice(0, maxOutputChars),
    stderr: stderr.slice(0, maxOutputChars),
  });
}

async function runGithubCreateIssue(rawInput: ProtectedToolInput): Promise<ProtectedToolResult> {
  const repo = getString(rawInput, "repo");
  const title = getString(rawInput, "title");
  const body = getString(rawInput, "body");
  const target = `api.github.com/repos/${repo}/issues`;
  const verdict = await verify(rawInput, "github.createIssue", target);
  if (!verdict.allowed) return result("limitrum_github_create_issue", verdict, false, true);

  const dryRun = !shouldExecute(rawInput, "LIMITRUM_MCP_ENABLE_GITHUB") || !process.env.GITHUB_TOKEN;
  if (dryRun) {
    return result("limitrum_github_create_issue", verdict, false, true, {
      message: "GitHub execution is disabled or GITHUB_TOKEN is missing.",
      wouldCreateIssue: { repo, title, body },
    });
  }

  const response = await fetch(`https://${target}`, {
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

async function runStripeCreateCharge(rawInput: ProtectedToolInput): Promise<ProtectedToolResult> {
  const amount = getNumber(rawInput, "amount");
  const customerId = getString(rawInput, "customerId");
  const currency = getString(rawInput, "currency", "usd");
  const verdict = await verify(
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
    description: "Protected shell command. Limitrum blocks destructive commands before execution.",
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

export async function runProtectedTool(name: string, rawArgs: unknown) {
  const input = (rawArgs ?? {}) as ProtectedToolInput;
  switch (name) {
    case "limitrum_http_fetch":
      return runHttpFetch(input);
    case "limitrum_shell_exec":
      return runShellExec(input);
    case "limitrum_github_create_issue":
      return runGithubCreateIssue(input);
    case "limitrum_stripe_create_charge":
      return runStripeCreateCharge(input);
    default:
      throw new Error(`Unknown protected Limitrum tool: ${name}`);
  }
}

export function isProtectedTool(name: string) {
  return protectedToolDefinitions.some((tool) => tool.name === name);
}
