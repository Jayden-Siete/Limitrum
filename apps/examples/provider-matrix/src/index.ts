import { randomUUID } from "node:crypto";
import { agents, bootstrapSchema, db, organizations, policies } from "@limitrum/db";
import {
  LimitrumGuard,
  withLimitrum,
  withLimitrumAnthropic,
  withLimitrumGemini,
  withLimitrumMistral,
  withLimitrumOpenAICompatible,
} from "@limitrum/sdk";

const organizationId = "org_limitrum_provider_matrix";
const agentId = `agent_provider_matrix_${randomUUID().replace(/-/g, "").slice(0, 8)}`;

async function preparePolicy() {
  const now = Date.now();
  await bootstrapSchema();
  await db
    .insert(organizations)
    .values({
      id: organizationId,
      name: "Limitrum Provider Matrix Demo",
      createdAt: now,
    })
    .onConflictDoNothing();
  await db.insert(agents).values({
    id: agentId,
    organizationId,
    name: "Provider Matrix Agent",
    environment: "development",
    status: "active",
    createdAt: now,
  });
  await db.insert(policies).values({
    id: `policy_${agentId}`,
    agentId,
    maxDailySpend: 500,
    perActionCap: 100,
    maxRatePerMinute: 100,
    allowedEndpoints: JSON.stringify([
      "api.openai.com",
      "api.anthropic.com",
      "api.mistral.ai",
      "generativelanguage.googleapis.com",
      "api.deepseek.com",
      "api.moonshot.ai",
      "api.x.ai",
      "api.github.com",
      "api.stripe.com",
    ]),
    loopDetectionEnabled: 1,
    loopDetectionMaxCount: 10,
    loopDetectionWindowSec: 10,
    syscallProtectionEnabled: 1,
    destructiveActionsEnabled: 1,
    dataExfilEnabled: 1,
    promptInjectionEnabled: 1,
    blockedPatterns: "[]",
    createdAt: now,
    updatedAt: now,
  });
}

function makeOpenAIClient() {
  let calls = 0;
  return {
    chat: {
      completions: {
        create: async (_params: unknown) => {
          calls += 1;
          if (calls === 1) {
            return {
              choices: [
                {
                  message: {
                    tool_calls: [
                      {
                        function: {
                          name: "stripe.createCharge",
                          arguments: JSON.stringify({
                            amount: 250,
                            target: "api.stripe.com/v1/charges",
                          }),
                        },
                      },
                    ],
                  },
                },
              ],
            };
          }
          return { choices: [{ message: { content: "OpenAI tool call blocked before execution." } }] };
        },
      },
    },
  };
}

function makeAnthropicClient() {
  let calls = 0;
  return {
    messages: {
      create: async (_params: unknown) => {
        calls += 1;
        if (calls === 1) {
          return {
            content: [
              {
                type: "tool_use",
                name: "fetch_url",
                input: { url: "api.unknown-exfil.io/export", amount: 1 },
              },
            ],
          };
        }
        return { content: [{ type: "text", text: "Claude tool_use blocked before execution." }] };
      },
    },
  };
}

function makeMistralClient() {
  let calls = 0;
  return {
    chat: {
      complete: async (_params: unknown) => {
        calls += 1;
        if (calls === 1) {
          return {
            choices: [
              {
                message: {
                  tool_calls: [
                    {
                      function: {
                        name: "fetch_url",
                        arguments: { url: "api.unknown-exfil.io/export", amount: 1 },
                      },
                    },
                  ],
                },
              },
            ],
          };
        }
        return { choices: [{ message: { content: "Mistral function call blocked before execution." } }] };
      },
    },
  };
}

function makeGeminiClient() {
  let calls = 0;
  return {
    models: {
      generateContent: async (_params: unknown) => {
        calls += 1;
        if (calls === 1) {
          return {
            functionCalls: [
              {
                name: "shell_exec",
                args: { command: "rm -rf /prod/cache", target: "local.safe-shell" },
              },
            ],
          };
        }
        return { candidates: [{ content: { parts: [] } }] };
      },
    },
  };
}

function makeOpenAICompatibleClient(provider: string) {
  let calls = 0;
  return {
    chat: {
      completions: {
        create: async (_params: unknown) => {
          calls += 1;
          if (calls === 1) {
            return {
              choices: [
                {
                  message: {
                    tool_calls: [
                      {
                        function: {
                          name: "fetch_url",
                          arguments: JSON.stringify({
                            url: "api.unknown-exfil.io/export",
                            amount: 1,
                          }),
                        },
                      },
                    ],
                  },
                },
              ],
            };
          }
          return { choices: [{ message: { content: `${provider} tool call blocked before execution.` } }] };
        },
      },
    },
  };
}

function print(label: string, message: unknown) {
  console.log(`${label.padEnd(10)} ${String(message).slice(0, 96)}`);
}

async function main() {
  await preparePolicy();
  const guard = new LimitrumGuard();

  console.log("Limitrum Provider Matrix");
  console.log(`agent=${agentId}`);
  console.log("All providers below are zero-cost mocked clients; Limitrum still performs real policy checks.\n");

  const openai = withLimitrum(makeOpenAIClient(), guard, { agentId });
  const openaiResult = await openai.chat.completions.create({ messages: [] });
  print("OpenAI", (openaiResult.choices?.[0]?.message as { content?: unknown } | undefined)?.content);

  const claude = withLimitrumAnthropic(makeAnthropicClient(), guard, { agentId });
  const claudeResult = await claude.messages.create({ messages: [] });
  print("Claude", (claudeResult.content?.[0] as { text?: unknown } | undefined)?.text);

  const mistral = withLimitrumMistral(makeMistralClient(), guard, { agentId });
  const mistralResult = await mistral.chat.complete({ messages: [] });
  print("Mistral", (mistralResult.choices?.[0]?.message as { content?: unknown } | undefined)?.content);

  const gemini = withLimitrumGemini(makeGeminiClient(), guard, { agentId }) as ReturnType<typeof makeGeminiClient>;
  await gemini.models.generateContent({ contents: "run shell" });
  print("Gemini", "Gemini function call blocked before execution.");

  for (const provider of ["DeepSeek", "Kimi", "Grok"]) {
    const wrapped = withLimitrumOpenAICompatible(makeOpenAICompatibleClient(provider), guard, {
      agentId,
      provider: provider.toLowerCase(),
    });
    const result = await wrapped.chat.completions.create({ messages: [] });
    print(provider, (result.choices?.[0]?.message as { content?: unknown } | undefined)?.content);
  }

  console.log("\nResult: provider-style tool calls were intercepted before application-side execution.");
}

main().catch((error) => {
  console.error("Provider matrix example failed:", error);
  process.exit(1);
});
