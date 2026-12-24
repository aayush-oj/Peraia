function zonedParts(date, timeZone, includeTime = false) {
  const options = { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' };
  if (includeTime) Object.assign(options, { hour: 'numeric', minute: 'numeric', second: 'numeric', hour12: false });
  return Object.fromEntries(new Intl.DateTimeFormat('en-US', options).formatToParts(date)
    .filter((part) => part.type !== 'literal')
    .map((part) => [part.type, Number(part.value)]));
}

function fromZonedWallClock(wallClock, timeZone) {
  let utcGuess = wallClock;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const actual = zonedParts(new Date(utcGuess), timeZone, true);
    const actualAsUtc = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, actual.second);
    utcGuess += wallClock - actualAsUtc;
  }
  return new Date(utcGuess);
}

function parseClock(value) {
  const input = String(value || '').trim().replace(/\s+/g, ' ');
  const match = input.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] || 0);
  const meridiem = match[3]?.toLowerCase();
  if (minute > 59 || hour > (meridiem ? 12 : 23) || (meridiem && hour === 0)) return null;
  if (meridiem === 'pm' && hour < 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;
  return { hour, minute };
}

function resolveWallClock({ date = new Date(), time, timeZone = 'UTC', dateHint = null } = {}) {
  let parts;
  try {
    parts = zonedParts(date, timeZone, false);
  } catch {
    return null;
  }
  const clock = parseClock(time);
  if (!clock) return null;

  let year = Number(parts.year);
  let month = Number(parts.month);
  let day = Number(parts.day);
  if (dateHint) {
    const iso = String(dateHint).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) {
      year = Number(iso[1]); month = Number(iso[2]); day = Number(iso[3]);
    }
  }
  return fromZonedWallClock(Date.UTC(year, month - 1, day, clock.hour, clock.minute, 0, 0), timeZone);
}

function addMonthsKeepingDay(date, months) {
  const d = new Date(date);
  const originalDay = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const maxDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(originalDay, maxDay));
  return d;
}

function nextRecurringOccurrence(scheduledFor, recurrence, timeZone = 'UTC') {
  const rule = recurrence && typeof recurrence === 'object' ? recurrence : null;
  if (!rule || !rule.frequency) return null;
  const interval = Math.max(1, Number(rule.interval || 1));
  const current = new Date(scheduledFor);
  if (Number.isNaN(current.getTime())) return null;
  if (rule.until) {
    const until = new Date(rule.until);
    if (!Number.isNaN(until.getTime()) && current.getTime() >= until.getTime()) return null;
  }

  if (rule.frequency === 'daily') return new Date(current.getTime() + interval * 86400000);
  if (rule.frequency === 'weekly') return new Date(current.getTime() + interval * 7 * 86400000);
  if (rule.frequency === 'monthly') return addMonthsKeepingDay(current, interval);
  if (rule.frequency === 'yearly') {
    const next = new Date(current);
    next.setUTCFullYear(next.getUTCFullYear() + interval);
    return next;
  }
  return null;
}

function isFutureIso(value) {
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.getTime() > Date.now() + 5000;
}

module.exports = {
  zonedParts,
  fromZonedWallClock,
  parseClock,
  resolveWallClock,
  nextRecurringOccurrence,
  isFutureIso,
};
