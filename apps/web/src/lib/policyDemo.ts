import { evaluatePolicyRules, type PolicyRule } from '../../../../packages/sdk/src/policyRules';

export const samples = [
  { label: 'Small charge', target: 'api.stripe.com', amount: '24' },
  { label: 'Needs approval', target: 'api.stripe.com', amount: '75' },
  { label: 'Over budget', target: 'api.stripe.com', amount: '120' },
  { label: 'Unknown host', target: 'unknown.example', amount: '5' },
];

export const rules: PolicyRule[] = [
  { name: 'action-cap', effect: 'deny', match: { amountGt: 100 }, description: 'The charge exceeds the $100 limit.' },
  { name: 'review', effect: 'require_approval', match: { targets: ['api.stripe.com'], amountGte: 50 },
    description: 'A reviewer must approve charges of $50 or more.' },
  { name: 'billing', effect: 'allow', match: { targets: ['api.stripe.com'] }, description: 'The billing host and amount match your policy.' },
  { name: 'default-deny', effect: 'deny', match: {}, description: 'Only api.stripe.com is registered for billing.' },
];

export function evaluateProposal(target: string, amount: string) {
  const host = target.trim().toLowerCase();
  const decimal = amount.replace(',', '.');
  const validAmount = /^\d{1,8}(\.\d{1,2})?$/.test(decimal) && Number(decimal) > 0;
  const intent = { agentId: 'billing-agent', action: 'stripe.createCharge', target: host, amount: Number(decimal) };
  const result = !!host && validAmount && evaluatePolicyRules({ rules, ...intent, targetHost: host, metadataString: '' });
  const match = result && result.matched ? result : null;
  const label = !match ? 'Check input' : match.rule.effect === 'require_approval'
    ? 'Approval required'
    : match.blocked ? 'Blocked' : 'Allowed';
  return { intent, match, label, validAmount };
}
