const assert = require('assert');
const { decideMemory, mergeMemoryScores } = require('../memory/intelligence');

function candidate(type, text, confidence = 0.85) {
  return { type, text, confidence };
}

const preference = decideMemory(candidate('preference', 'I love football and I watch it every weekend'));
assert.strictEqual(preference.remember, true);
assert.strictEqual(preference.type, 'preference');
assert.ok(preference.importance >= 0.7);

const goal = decideMemory(candidate('goal', 'I want to prepare for my software interview'));
assert.strictEqual(goal.remember, true);
assert.strictEqual(goal.type, 'goal');
assert.ok(goal.importance >= 0.8);

const event = decideMemory(candidate('life_event', 'Tomorrow I have an interview'));
assert.strictEqual(event.remember, true);
assert.strictEqual(event.type, 'episodic');
assert.ok(event.expiresAt);

const transient = decideMemory(candidate('fact', "I'm tired today"));
assert.strictEqual(transient.remember, false);
assert.strictEqual(transient.reason, 'transient_state');

const tiny = decideMemory(candidate('fact', 'Okay'));
assert.strictEqual(tiny.remember, false);
assert.strictEqual(tiny.reason, 'insufficient_information');

const sensitive = decideMemory(candidate('fact', 'I have a private sensitive issue that I need help with'), { sensitive: true });
assert.strictEqual(sensitive.remember, false);
assert.strictEqual(sensitive.reason, 'sensitive_requires_explicit_consent');

const merged = mergeMemoryScores({ confidence: 0.7, importance: 0.6 }, { confidence: 0.9, importance: 0.5, remember: true });
assert.strictEqual(merged.confidence, 0.9);
assert.strictEqual(merged.importance, 0.6);

console.log('PHASE 13 MEMORY INTELLIGENCE TEST: PASS');
console.log('stable preference detection: PASS');
console.log('goal detection: PASS');
console.log('episodic expiration: PASS');
console.log('transient-state rejection: PASS');
console.log('insufficient-information rejection: PASS');
console.log('sensitive-memory protection: PASS');
console.log('confidence/importance merge: PASS');
