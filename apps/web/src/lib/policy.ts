// Shared by Labs and the Node 24 installer. The starter uses a deliberately
// small, closed subset of the CLI policy format so unsupported fields fail.
export type Settings = { id: string; domains: string; day: string; cap: string; rate: string };
export const defaults: Settings = { id: 'agent_local', domains: 'limitrum.com', day: '0', cap: '0', rate: '30' };

export const templates = {
  'zero-cost': { ...defaults },
  'bounded-spend': { ...defaults, day: '5', cap: '1', rate: '10' },
};

export function policyFor(input: Settings) {
  const id = input.id.trim();
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/.test(id)) throw Error('Use 1–63 letters, numbers, hyphens or underscores. Start with a letter or number.');
  const allowDomains = [...new Set(input.domains.trim().toLowerCase().split(/[\s,]+/).filter(Boolean))];
  const host = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
  if (!allowDomains.length || allowDomains.length > 100 || allowDomains.some(d => d.length > 253 || !host.test(d))) {
    throw Error('Enter 1–100 domain names without protocols, wildcards, ports or paths.');
  }
  const dollars = /^(?:0|[1-9]\d{0,6})(?:\.\d{1,2})?$/;
  if (![input.day, input.cap].every(v => dollars.test(v))) throw Error('Use USD amounts from 0 to 9,999,999.99 with up to two decimal places.');
  const dailyBudgetUsd = Number(input.day);
  const perActionCapUsd = Number(input.cap);
  if (perActionCapUsd > dailyBudgetUsd || (dailyBudgetUsd > 0 && !perActionCapUsd)) {
    throw Error('Set a positive per-action cap within your daily budget, or set both amounts to zero.');
  }
  if (!/^[1-9]\d{0,2}$/.test(input.rate) || Number(input.rate) > 120) throw Error('Choose 1–120 calls per minute.');
  return {
    version: 1, defaultAgentId: id,
    agents: [{
      id, dailyBudgetUsd, perActionCapUsd, rateLimitPerMinute: Number(input.rate), allowDomains,
      guards: { loopDetection: true, syscallProtection: true, destructiveActions: true, dataExfiltration: true, promptInjection: true },
    }],
  };
}
export function settingsFor(policy: ReturnType<typeof policyFor>): Settings {
  const agent = policy?.agents?.[0];
  if (!agent || !Array.isArray(agent.allowDomains)) throw Error('Expected a Limitrum Labs policy.');
  return {
    id: agent.id, domains: agent.allowDomains.join(', '), day: String(agent.dailyBudgetUsd),
    cap: String(agent.perActionCapUsd), rate: String(agent.rateLimitPerMinute),
  };
}

// Compare JSON values independently of object field order. Arrays remain ordered.
function sameJson(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((value, index) => sameJson(value, right[index]));
  }
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object' ||
      Array.isArray(left) || Array.isArray(right)) return false;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every(key =>
    Object.hasOwn(right, key) && sameJson(left[key as keyof typeof left], right[key as keyof typeof right]));
}

export function importPolicy(policy: unknown): Settings {
  const settings = settingsFor(policy as ReturnType<typeof policyFor>);
  if (!sameJson(policyFor(settings), policy)) throw Error('Unsupported Labs policy.');
  return settings;
}
