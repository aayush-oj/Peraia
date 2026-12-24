const assert = require('node:assert/strict');
const { looksIncomplete, compactResponse } = require('../policy/response');
const { normalizePlan, isExecutablePlan } = require('../agent/planner');

assert.equal(looksIncomplete('I understand you.'), false);
assert.equal(looksIncomplete('I can help with that, but'), true);
assert.equal(looksIncomplete('Here is the plan:\n\n- First step'), true);
assert.equal(looksIncomplete('```js\nconst x = 1;'), true);
assert.equal(compactResponse('  **Hello**  '), '**Hello**');

const plan = normalizePlan({
  action:'create', type:'scheduled_message', targetTaskId:null,
  message:'Wake up and study', scheduledFor:'2099-01-02T02:15:00.000Z',
  timeZone:'Asia/Kathmandu', recurrence:{frequency:'daily', interval:1}, confidence:0.98,
});
assert.equal(plan.action, 'create');
assert.equal(plan.type, 'scheduled_message');
assert.ok(isExecutablePlan(plan));
assert.ok(!isExecutablePlan({...plan, scheduledFor:'2000-01-01T00:00:00.000Z'}));
assert.equal(normalizePlan(null).action, 'none');

console.log('AGENT + RESPONSE INTEGRITY TEST: PASS');
