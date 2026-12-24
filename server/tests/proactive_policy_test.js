const assert = require('node:assert/strict');
const { inQuietHours } = require('../proactive/engine');

const zone = 'Asia/Kathmandu';

// 23:30 local time is inside the overnight quiet window.
assert.equal(
  inQuietHours(new Date('2026-12-24T17:45:00.000Z'), '22:00', '07:00', zone),
  true,
);

// 03:00 local time is still inside the overnight quiet window.
assert.equal(
  inQuietHours(new Date('2026-12-24T21:15:00.000Z'), '22:00', '07:00', zone),
  true,
);

// Midday is outside the overnight quiet window.
assert.equal(
  inQuietHours(new Date('2026-12-24T06:15:00.000Z'), '22:00', '07:00', zone),
  false,
);

// Same-day quiet windows are also supported.
assert.equal(
  inQuietHours(new Date('2026-12-24T05:00:00.000Z'), '10:00', '12:00', 'UTC'),
  false,
);
assert.equal(
  inQuietHours(new Date('2026-12-24T11:00:00.000Z'), '10:00', '12:00', 'UTC'),
  true,
);

console.log('PROACTIVE POLICY TEST: PASS');
