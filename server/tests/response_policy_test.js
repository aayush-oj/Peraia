const assert = require('assert');
const { buildPolicy, validatePolicy, policyInstructions } = require('../policy/response');

function expectValid(policy, label) {
  const result = validatePolicy(policy);
  assert.deepStrictEqual(result, { valid: true, errors: [] }, `${label}: invalid policy ${JSON.stringify(result)}`);
}

const normal = buildPolicy({ emotion: 'neutral', intent: 'casual_chat', risk: 'low' });
assert.equal(normal.tone, 'casual');
assert.equal(normal.maxQuestions, 1);
expectValid(normal, 'normal');

const stressed = buildPolicy({ emotion: 'stressed', intent: 'emotional_support', risk: 'low', emotionalState: { intensity: 0.8, distress: 0.6, energy: 'low' } });
assert.equal(stressed.energy, 'low');
assert.equal(stressed.adviceAllowed, false);
assert.equal(stressed.avoidOverwhelm, true);
expectValid(stressed, 'stressed');

const planning = buildPolicy({ emotion: 'neutral', intent: 'planning', risk: 'low' });
assert.equal(planning.verbosity, 'structured');
assert.equal(planning.maxQuestions, 2);
expectValid(planning, 'planning');

const crisis = buildPolicy({ emotion: 'sad', intent: 'crisis', risk: 'high', emotionalState: { intensity: 0.95, distress: 0.95, energy: 'low' } });
assert.equal(crisis.tone, 'safety');
assert.equal(crisis.emojiLevel, 'none');
assert.equal(crisis.adviceAllowed, false);
assert.equal(crisis.requireSafetyCheck, true);
assert.equal(crisis.allowToolCalls, false);
expectValid(crisis, 'crisis');
assert(policyInstructions(crisis).includes('Require a safety check when appropriate: yes'));

const tampered = { ...crisis, emojiLevel: 'high' };
assert.equal(validatePolicy(tampered).valid, false);

console.log('PHASE 11 RESPONSE POLICY TEST: PASS');
console.log('Normal policy: PASS');
console.log('Emotional-support policy: PASS');
console.log('Structured-task policy: PASS');
console.log('High-risk policy: PASS');
console.log('Policy validation: PASS');
console.log('Safety constraints: PASS');
