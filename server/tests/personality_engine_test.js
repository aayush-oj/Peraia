const assert = require('assert');
const { PRAYA_PERSONALITY, buildResponsePolicy, compilePersonalityPrompt } = require('../personality/config');

assert.strictEqual(PRAYA_PERSONALITY.identity.name, 'Peraia');
assert.strictEqual(PRAYA_PERSONALITY.boundaries.neverClaimHumanIdentity, true);

const sad = buildResponsePolicy({ emotion: 'sad', intent: 'emotional_support', risk: 'low', profile: { communicationStyle: 'soft' } });
assert.strictEqual(sad.tone, 'gentle');
assert.strictEqual(sad.energy, 'low');
assert.strictEqual(sad.maxQuestions, 1);
assert.strictEqual(sad.adviceAllowed, false);

const crisis = buildResponsePolicy({ emotion: 'sad', intent: 'crisis', risk: 'high' });
assert.strictEqual(crisis.maxQuestions, 1);
assert.strictEqual(crisis.emojiLevel, 'none');
assert.strictEqual(crisis.adviceAllowed, false);

const planning = buildResponsePolicy({ emotion: 'neutral', intent: 'planning', risk: 'low' });
assert.strictEqual(planning.verbosity, 'structured');
assert.strictEqual(planning.adviceAllowed, true);

const prompt = compilePersonalityPrompt({
  profile: { name: 'Alex', language: 'English', interests: ['football'], communicationStyle: 'casual', companionshipGoals: 'someone to talk to' },
  memories: [{ text: 'User has an exam next week.' }],
  recentEmotion: 'stressed',
  language: 'English',
  risk: 'low',
  intent: 'emotional_support',
  responsePolicy: sad,
});
assert(prompt.includes('You are Peraia'));
assert(prompt.includes('User has an exam next week.'));
assert(prompt.includes('Tone: gentle'));
assert(prompt.includes('Maximum follow-up questions: 1'));
assert(prompt.includes('Never claim to be human'));

console.log('PHASE 8 PERSONALITY TEST: PASS');
console.log('Canonical personality contract: PASS');
console.log('Emotion policy: PASS');
console.log('Risk policy: PASS');
console.log('Intent policy: PASS');
console.log('Provider-neutral prompt compilation: PASS');
