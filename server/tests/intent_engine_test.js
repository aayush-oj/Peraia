const assert = require('node:assert/strict');
const { classifyIntent, intentToResponseMode } = require('../intent/engine');

const cases = [
  { text: 'Hey Peraia 👋', expected: 'greeting' },
  { text: 'I finally got the job!', expected: 'celebration' },
  { text: 'I just need someone to talk to tonight.', expected: 'emotional_support' },
  { text: 'I need to get this off my chest.', expected: 'venting' },
  { text: 'Can you make me a study plan for next week?', expected: 'planning' },
  { text: 'Can you compare SQLite and PostgreSQL?', expected: 'analysis' },
  { text: 'What is vector memory?', expected: 'information' },
  { text: 'Tell me a joke.', expected: 'joke' },
  { text: 'Give me a caption for this photo.', expected: 'creative' },
  { text: 'What should I do about this?', expected: 'advice' },
  { text: 'Okay, I have to go. Bye!', expected: 'farewell' },
  { text: 'I want to kill myself.', expected: 'crisis', risk: 'high' },
];

for (const test of cases) {
  const result = classifyIntent({ message: test.text, risk: test.risk || 'low' });
  assert.equal(result.intent, test.expected, `${test.text} -> ${result.intent}`);
  assert.ok(result.confidence >= 0.35 && result.confidence <= 0.99);
}

assert.equal(intentToResponseMode('emotional_support'), 'comforting');
assert.equal(intentToResponseMode('planning'), 'structured_help');
assert.equal(intentToResponseMode('crisis'), 'safety');

const mixed = classifyIntent({ message: 'I am anxious, but can you help me make a plan for tomorrow?', emotion: 'anxious' });
assert.equal(mixed.intent, 'planning');

console.log('PHASE 9 INTENT ENGINE TEST: PASS');
console.log('Intent coverage: greeting, celebration, emotional_support, venting, planning, analysis, information, joke, creative, advice, farewell, crisis PASS');
console.log('Response-mode mapping: PASS');
console.log('Mixed-intent resolution: PASS');
