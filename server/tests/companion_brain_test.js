const assert = require('assert');
const { extractCompanionSignals } = require('../companion/extractor');
const { resolveTemporal, localParts } = require('../companion/temporal');

const now = new Date('2026-09-15T08:00:00Z');
const signals = extractCompanionSignals({
  text: 'My physics exam is tomorrow at 10 AM. I am going to study tonight.',
  now,
  timeZone:'Asia/Kathmandu',
});
assert.strictEqual(signals.events[0].type, 'exam');
assert.ok(signals.events[0].startsAt);
assert.strictEqual(signals.events[0].clock, '10:00');
assert.strictEqual(signals.intentions[0].description, 'study tonight');

const tomorrow = resolveTemporal('tomorrow', now, 'Asia/Kathmandu');
assert.strictEqual(tomorrow.expression, 'tomorrow');
assert.strictEqual(localParts(new Date(tomorrow.start),'Asia/Kathmandu').day, 16);

const done = extractCompanionSignals({ text:'Finally, the exam is over.', now, timeZone:'Asia/Kathmandu' });
assert.ok(done.completionHints.length === 1);

console.log('COMPANION BRAIN TEST: PASS');
