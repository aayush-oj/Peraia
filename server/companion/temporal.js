const DAY = 86400000;

function validTimeZone(timeZone) {
  try { new Intl.DateTimeFormat('en-US', { timeZone }).format(); return true; }
  catch { return false; }
}

function localParts(instant = new Date(), timeZone = 'UTC') {
  const tz = validTimeZone(timeZone) ? timeZone : 'UTC';
  return Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz, year:'numeric', month:'2-digit', day:'2-digit',
      hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23',
    }).formatToParts(instant).filter(p => p.type !== 'literal').map(p => [p.type, Number(p.value)]),
  );
}

function fromWallClock(parts, timeZone) {
  const tz = validTimeZone(timeZone) ? timeZone : 'UTC';
  let guess = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour || 0, parts.minute || 0, parts.second || 0);
  for (let i = 0; i < 4; i += 1) {
    const actual = localParts(new Date(guess), tz);
    const actualWall = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, actual.second);
    guess += Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour || 0, parts.minute || 0, parts.second || 0) - actualWall;
  }
  return new Date(guess);
}

function startOfLocalDay(instant, timeZone) {
  const p = localParts(instant, timeZone);
  return fromWallClock({ year:p.year, month:p.month, day:p.day, hour:0, minute:0, second:0 }, timeZone);
}

function addLocalDays(instant, days, timeZone) {
  const p = localParts(instant, timeZone);
  const target = new Date(Date.UTC(p.year, p.month - 1, p.day + Number(days)));
  return fromWallClock({
    year: target.getUTCFullYear(),
    month: target.getUTCMonth() + 1,
    day: target.getUTCDate(),
    hour: 0,
    minute: 0,
    second: 0,
  }, timeZone);
}

function weekdayIndex(year, month, day) {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function resolveTemporal(text, reference = new Date(), timeZone = 'UTC') {
  const v = String(text || '').toLowerCase();
  const ref = localParts(reference, timeZone);
  const base = startOfLocalDay(reference, timeZone);
  if (/\bright now\b|\bcurrently\b/.test(v)) return { kind:'instant', expression:'now', start:reference.toISOString(), end:null, confidence:0.98 };
  if (/\btoday\b/.test(v)) {
    const start = base; return { kind:'date', expression:'today', start:start.toISOString(), end:addLocalDays(start,1,timeZone).toISOString(), confidence:0.99 };
  }
  if (/\btomorrow\b/.test(v)) {
    const start = addLocalDays(base,1,timeZone); return { kind:'date', expression:'tomorrow', start:start.toISOString(), end:addLocalDays(start,1,timeZone).toISOString(), confidence:0.99 };
  }
  if (/\byesterday\b/.test(v)) {
    const start = addLocalDays(base,-1,timeZone); return { kind:'date', expression:'yesterday', start:start.toISOString(), end:base.toISOString(), confidence:0.99 };
  }
  const weekday = v.match(/\b(?:next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
  if (weekday) {
    const names = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
    const target = names.indexOf(weekday[1]);
    const current = weekdayIndex(ref.year, ref.month, ref.day);
    let delta = (target - current + 7) % 7;
    if (/\bnext\b/.test(weekday[0])) delta = delta === 0 ? 7 : delta + 7;
    const start = addLocalDays(base,delta,timeZone);
    return { kind:'date', expression:weekday[0], start:start.toISOString(), end:addLocalDays(start,1,timeZone).toISOString(), confidence:0.97 };
  }
  if (/\bnext\s+week\b/.test(v)) {
    const delta = (7 - weekdayIndex(ref.year, ref.month, ref.day)) % 7;
    const start = addLocalDays(base,delta || 7,timeZone);
    return { kind:'range', expression:'next week', start:start.toISOString(), end:addLocalDays(start,7,timeZone).toISOString(), confidence:0.9 };
  }
  if (/\bnext\s+month\b/.test(v)) {
    const start = fromWallClock({year:ref.year, month:ref.month+1 > 12 ? 1 : ref.month+1, day:1, hour:0, minute:0, second:0}, timeZone);
    const nextMonth = ref.month + 2;
    const end = fromWallClock({year:ref.year + (nextMonth > 12 ? 1 : 0), month:nextMonth > 12 ? nextMonth-12 : nextMonth, day:1, hour:0, minute:0, second:0}, timeZone);
    return { kind:'range', expression:'next month', start:start.toISOString(), end:end.toISOString(), confidence:0.88 };
  }
  const inMatch = v.match(/\bin\s+(\d+)\s+(second|seconds|minute|minutes|hour|hours|day|days|week|weeks)\b/);
  if (inMatch) {
    const amount = Number(inMatch[1]);
    const unit = inMatch[2];
    const multiplier = /^second/.test(unit) ? 1000 : /^minute/.test(unit) ? 60000 : /^hour/.test(unit) ? 3600000 : /^day/.test(unit) ? DAY : 7*DAY;
    const start = new Date(reference.getTime()+amount*multiplier);
    return { kind:'duration', expression:inMatch[0], start:start.toISOString(), end:null, confidence:0.96 };
  }
  const explicit = v.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (explicit) {
    const start = fromWallClock({year:Number(explicit[1]),month:Number(explicit[2]),day:Number(explicit[3]),hour:0,minute:0,second:0},timeZone);
    return { kind:'date', expression:explicit[0], start:start.toISOString(), end:addLocalDays(start,1,timeZone).toISOString(), confidence:1 };
  }
  return null;
}

function resolveClock(text, reference = new Date(), timeZone='UTC') {
  const v = String(text || '').toLowerCase();
  const m = v.match(/\b(?:at|around|by)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (!m) return null;
  let hour = Number(m[1]); const minute = Number(m[2] || 0); const meridiem=m[3];
  if (hour < 1 || hour > 12 || minute > 59) return null;
  if (meridiem==='pm' && hour<12) hour += 12;
  if (meridiem==='am' && hour===12) hour = 0;
  const day = localParts(reference, timeZone);
  const instant = fromWallClock({year:day.year,month:day.month,day:day.day,hour,minute,second:0},timeZone);
  return { hour, minute, time: instant };
}

module.exports = { DAY, validTimeZone, localParts, fromWallClock, resolveTemporal, resolveClock };
