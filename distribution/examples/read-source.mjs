import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LimitrumGuard, guardTool } from '@limitrum/sdk';
import { identity, port, state } from '../client.mjs';

try {
  const apiKey = readFileSync(join(state, 'gateway.key'), 'utf8').trim();
  const guard = new LimitrumGuard({ baseUrl: `http://127.0.0.1:${port}`, apiKey });
  const target = new URL('https://limitrum.com/robots.txt');
  const readRobots = guardTool(guard, {
    agentId: identity(),
    toolName: 'read_robots',
    action: 'http.get',
    target: target.hostname,
    amount: 0,
    async execute() {
      const response = await fetch(target, { redirect: 'error', signal: AbortSignal.timeout(10000) });
      if (!response.ok) {
        await response.body?.cancel();
        throw Error(`Upstream returned HTTP ${response.status}.`);
      }
      return response.text();
    },
  });
  const result = await readRobots(undefined);
  if (!result.executed) throw Error(result.verdict.reason);
  process.stdout.write(result.output);
} catch (error) {
  console.error(`Read failed: ${error.message}`);
  process.exitCode = 1;
}
