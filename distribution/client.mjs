import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import { resolve } from 'node:path';

export const state = resolve(process.env.LIMITRUM_HOME || resolve(import.meta.dirname, '.limitrum'));
export const port = Number(process.env.LIMITRUM_PORT || 8788);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid LIMITRUM_PORT');

export function identity() {
  return JSON.parse(readFileSync(resolve(state, 'tenants.json'), 'utf8'))[0].agentId;
}

// Loopback HTTP only. Never send the bearer to an inherited proxy or follow redirects.
export async function authorize({ action, target, amount, metadata }) {
  if (typeof action !== 'string' || !action.trim() || typeof target !== 'string' ||
      !target.trim() || !Number.isFinite(amount) || amount < 0) {
    throw Error('Supply the trusted action, target and a nonnegative USD amount.');
  }
  const intent = { agentId: identity(), action, target, amount, metadata };
  const key = readFileSync(resolve(state, 'gateway.key'), 'utf8').trim();
  const body = JSON.stringify({ intent });
  return new Promise((accept, reject) => {
    const req = request({
      host: '127.0.0.1', port, method: 'POST', path: '/v1/verify-intent', agent: false,
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(5000),
    }, res => {
      res.on('error', reject);
      if (res.statusCode !== 200) {
        res.resume();
        return reject(Error(`Gateway refused the request (HTTP ${res.statusCode}).`));
      }
      let result = '';
      res.setEncoding('utf8');
      res.on('data', part => { result += part; });
      res.on('end', () => {
        try {
          const verdict = JSON.parse(result);
          if (verdict.allowed !== true || verdict.decision !== 'allowed' ||
              verdict.enforcedBy !== 'limitrum-policy-kernel') {
            throw Error(`Blocked: ${verdict.reason || 'No valid decision'}`);
          }
          accept(verdict);
        } catch (error) { reject(error); }
      });
    });
    req.on('error', reject);
    req.end(body);
  });
}

export async function protectedGet(address, amount = 0, source) {
  const url = new URL(address);
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash) {
    throw Error('Use a public HTTPS URL on port 443 without credentials or fragments.');
  }
  await authorize({ action: 'http.get', target: url.hostname, amount, metadata: source ? { source } : undefined });
  return fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
}
