const assert = require('assert');
const { analyzeEmotion, mergeEmotionHistory } = require('../emotion/engine');

const sad = analyzeEmotion({ text: 'I feel really sad and alone tonight 😔' });
assert.equal(sad.primary, 'lonely');
assert.ok(sad.dimensions.sadness > 0);
assert.ok(sad.dimensions.loneliness > 0);
assert.ok(sad.intensity > 0);
assert.ok(sad.confidence >= 0.4);
assert.equal(sad.energy, 'low');

const anxious = analyzeEmotion({ text: "I'm really worried and overwhelmed about tomorrow's deadline." });
assert.ok(['anxious', 'stressed'].includes(anxious.primary));
assert.ok(anxious.dimensions.anxiety > 0);
assert.ok(anxious.dimensions.stress > 0);
assert.equal(anxious.energy, 'low');

const excited = analyzeEmotion({ text: "YES!!! I finally got the job!!! I'm so excited 🎉" });
assert.ok(['excited', 'happy'].includes(excited.primary));
assert.equal(excited.energy, 'high');
assert.ok(excited.dimensions.excitement > 0);

const angry = analyzeEmotion({ text: 'I am furious. This is so frustrating and annoying.' });
assert.equal(angry.primary, 'angry');
assert.ok(angry.dimensions.anger > 0);

const calm = analyzeEmotion({ text: 'I feel peaceful and relaxed now. Everything is okay.' });
assert.equal(calm.primary, 'calm');
assert.ok(calm.dimensions.calmness > 0);

const neutral = analyzeEmotion({ text: 'Can you explain how SQLite indexes work?' });
assert.equal(neutral.primary, 'neutral');
assert.ok(neutral.intensity < 0.2);

const previous = analyzeEmotion({ text: 'I feel sad and alone.' });
const current = analyzeEmotion({ text: 'I am a little better today.' });
const merged = mergeEmotionHistory(previous, current);
assert.equal(typeof merged.intensity, 'number');
assert.equal(typeof merged.confidence, 'number');
assert.equal(typeof merged.dimensions, 'object');
assert.equal(Object.keys(merged.dimensions).length, 8);

console.log('PHASE 10 EMOTION ENGINE TEST: PASS');
console.log(`sad primary: ${sad.primary}`);
console.log(`anxious/stressed primary: ${anxious.primary}`);
console.log(`excited/happy primary: ${excited.primary}`);
console.log(`angry primary: ${angry.primary}`);
console.log(`calm primary: ${calm.primary}`);
console.log(`neutral primary: ${neutral.primary}`);
console.log(`multidimensional signals: ${Object.keys(sad.dimensions).length}`);
console.log('history smoothing: PASS');
