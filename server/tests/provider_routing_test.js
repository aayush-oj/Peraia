const assert = require('assert');
const { BaseProvider } = require('../providers/base');
const { buildRoutingDecision, classifyRequest } = require('../services/router');

class StubProvider extends BaseProvider {
  constructor(name, configured = true) {
    super({ name, apiKey: configured ? 'test-key' : '', model: `${name}-test`, timeoutMs: 100 });
  }
}

const providers = new Map([
  ['groq', new StubProvider('groq')],
  ['mistral', new StubProvider('mistral')],
  ['gemini', new StubProvider('gemini')],
]);
const states = new Map([
  ['groq', { failures: 0, cooldownUntil: 0, lastUsedAt: null }],
  ['mistral', { failures: 0, cooldownUntil: 0, lastUsedAt: null }],
  ['gemini', { failures: 0, cooldownUntil: 0, lastUsedAt: null }],
]);

const stateFor = (name) => states.get(name);

const casual = classifyRequest({ message: 'Hey, how are you?' });
assert.equal(casual.className, 'casual');

const sensitive = classifyRequest({ message: 'I feel really lonely tonight.', context: { emotionalState: { primary: 'lonely' }, safety: { risk: 'low' } } });
assert.equal(sensitive.className, 'sensitive');

const complex = classifyRequest({ message: 'Please compare these architectures and explain the tradeoffs step by step.' });
assert.equal(complex.className, 'complex');

const complexDecision = buildRoutingDecision({ providers, stateFor, context: {}, message: 'Please compare these architectures and explain the tradeoffs step by step.', order: ['groq', 'mistral', 'gemini'] });
assert.equal(complexDecision.selected, 'mistral');
assert.equal(complexDecision.strategy, 'policy-score-v1');

states.get('mistral').cooldownUntil = Date.now() + 60_000;
const fallbackDecision = buildRoutingDecision({ providers, stateFor, context: {}, message: 'Please compare these architectures and explain the tradeoffs step by step.', order: ['groq', 'mistral', 'gemini'] });
assert.notEqual(fallbackDecision.selected, 'mistral');
assert.equal(fallbackDecision.selected, 'gemini');

console.log('PHASE 7 ROUTER TEST: PASS');
console.log(`casual classification: ${casual.className}`);
console.log(`sensitive classification: ${sensitive.className}`);
console.log(`complex classification: ${complex.className}`);
console.log(`complex selected provider: ${complexDecision.selected}`);
console.log(`cooldown fallback provider: ${fallbackDecision.selected}`);
