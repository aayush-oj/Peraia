const { resolveTemporal, resolveClock } = require('./temporal');

const EVENT_PATTERNS = [
  { type:'exam', re:/\b(my|i have|there is|there's|the)\s+((?:physics|math(?:ematics)?|chemistry|biology|english|computer|science|history)?\s*exam)\b/i },
  { type:'meeting', re:/\b(?:meeting|meet|appointment|interview)\b/i },
  { type:'trip', re:/\b(?:trip|travel|flight|vacation|holiday)\b/i },
  { type:'birthday', re:/\bbirthday\b/i },
  { type:'deadline', re:/\bdeadline\b/i },
  { type:'presentation', re:/\bpresentation\b/i },
];

function compact(s, max=180) { return String(s||'').replace(/\s+/g,' ').trim().replace(/[.!?]+$/,'').trim().slice(0,max); }

function extractCompanionSignals({ text='', now=new Date(), timeZone='UTC' }={}) {
  const v=String(text||'').trim();
  const lower=v.toLowerCase();
  const temporal=resolveTemporal(v,now,timeZone);
  const clock=resolveClock(v,now,timeZone);
  const signals={ events:[], goals:[], intentions:[], beliefs:[], routines:[], completionHints:[], threadTopic:null };
  for (const p of EVENT_PATTERNS) {
    const m=v.match(p.re);
    if (!m) continue;
    const title=compact(m[2] || m[0]);
    if (/\b(when|how|what)\b/i.test(v) && !temporal) continue;
    signals.events.push({
      type:p.type,title,
      startsAt: temporal?.start || clock?.time?.toISOString() || null,
      endsAt: temporal?.end || null,
      confidence: temporal ? 0.92 : 0.72,
      importance: ['exam','interview','appointment','deadline'].includes(p.type) ? 0.9 : 0.72,
      sourceText:v,
      expression:temporal?.expression || null,
      clock:clock ? `${String(clock.hour).padStart(2,'0')}:${String(clock.minute).padStart(2,'0')}` : null,
    });
    break;
  }
  if (/\b(finally|done|finished|over|completed|it's over|it is over)\b/i.test(v)) signals.completionHints.push({ text:v, confidence:0.8 });
  const goal=v.match(/\b(?:i want to|my goal is to|i'm trying to|i plan to|i need to)\s+(.{3,160})$/i);
  if (goal) signals.goals.push({title:compact(goal[1]),confidence:0.86});
  const intention=v.match(/\b(?:i(?:'m| am)\s+going to|i will|i'll|i plan to)\s+(.{3,160})$/i);
  if (intention) signals.intentions.push({description:compact(intention[1]),confidence:0.84,triggerType:temporal ? 'time' : 'state'});
  const pref=v.match(/\b(i like|i love|i enjoy|i prefer|i hate|i dislike|my favorite(?: thing)? is)\s+(.{2,140})$/i);
  if (pref) signals.beliefs.push({domain:'preference',subject:'user',predicate:pref[1].toLowerCase(),objectText:compact(pref[2]),epistemicStatus:'USER_STATED',confidence:0.9});
  const occupation=v.match(/\b(?:i am|i'm)\s+(?:a|an)\s+([a-z][a-z -]{2,60})$/i);
  if (occupation) signals.beliefs.push({domain:'identity',subject:'user',predicate:'occupation',objectText:compact(occupation[1]),epistemicStatus:'USER_STATED',confidence:0.82});
  signals.threadTopic = deriveTopic(v, signals);
  return signals;
}

function deriveTopic(text, signals) {
  if (signals.events[0]) return signals.events[0].title;
  if (signals.goals[0]) return signals.goals[0].title;
  if (!signals.goals.length && !signals.intentions.length && !signals.events.length && !signals.completionHints.length) return null;
  const topic=String(text).replace(/[^a-z0-9\s]/gi,' ').trim().split(/\s+/).slice(0,7).join(' ');
  return topic || null;
}

module.exports={extractCompanionSignals};
