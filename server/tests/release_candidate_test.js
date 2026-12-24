const assert = require('node:assert/strict');
const { compactResponse, looksIncomplete } = require('../policy/response');
const { normalizePlan, isExecutablePlan } = require('../agent/planner');
const { registry } = require('../agent/tools');

assert.equal(compactResponse('  Hello there.  '), 'Hello there.');
assert.equal(compactResponse('A'.repeat(1600)).length, 1600);
assert.equal(looksIncomplete('I can help with that, but'), true);
assert.equal(looksIncomplete('Everything is ready!'), false);

const scheduled = normalizePlan({
  action: 'create', type: 'scheduled_message', message: 'Wake up and study',
  scheduledFor: '2099-01-02T02:15:00.000Z', timeZone: 'Asia/Kathmandu',
  recurrence: { frequency: 'daily', interval: 1 }
});
assert.equal(scheduled.action, 'create');
assert.ok(isExecutablePlan(scheduled));
assert.equal(normalizePlan({ action: 'unknown' }).action, 'none');

assert.equal(registry().create_reminder.requiresAuth, true);
assert.equal(registry().create_scheduled_message.requiresConsent, false);
assert.equal(registry().send_message.requiresConsent, true);

console.log('RELEASE CANDIDATE CORE TEST: PASS');
