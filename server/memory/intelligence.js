const DAY = 86400000;

const TRANSIENT_PATTERNS = [
  /\b(i(?:'m| am)\s+(?:so\s+)?(?:tired|sleepy|hungry|thirsty|bored|sad|stressed|angry|upset|lonely))\b/i,
  /\b(today|right now|at the moment|this morning|tonight)\b/i,
];
const STABLE_PATTERNS = [
  /\b(i like|i love|i enjoy|i prefer|i hate|i dislike)\b/i,
  /\b(my favorite|my favourite)\b/i,
  /\b(i work as|i am a|i'm a|my job is|i study|i'm studying)\b/i,
  /\b(i live in|i'm from|i am from)\b/i,
];
const GOAL_PATTERNS = [
  /\b(i want to|my goal is to|i'm trying to|i plan to|i need to)\b/i,
];
const EVENT_TIME_PATTERN = /\b(today|tomorrow|yesterday|next week|next month|on monday|on tuesday|on wednesday|on thursday|on friday|on saturday|on sunday)\b/i;
const EVENT_KEYWORD_PATTERN = /\b(interview|exam|birthday|trip|appointment|meeting|competition|deadline|event|presentation|flight)\b/i;

function clamp(n, min = 0, max = 1) {
  n = Number(n);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
}

function decideMemory(candidate, context = {}) {
  if (!candidate || !String(candidate.text || '').trim()) {
    return { remember: false, reason: 'empty_candidate' };
  }
  const text = String(candidate.text).trim();
  const lower = text.toLowerCase();
  const sourceType = String(candidate.type || '').toLowerCase();
  const requestedImportance = clamp(context.importance ?? candidate.importance ?? 0.5);
  const confidence = clamp(candidate.confidence ?? 0.5);

  const isStable = STABLE_PATTERNS.some((r) => r.test(text));
  const isGoal = sourceType === 'goal' || GOAL_PATTERNS.some((r) => r.test(text));
  const isEvent = sourceType === 'life_event' || (EVENT_TIME_PATTERN.test(text) && EVENT_KEYWORD_PATTERN.test(text));
  const isTransient = TRANSIENT_PATTERNS.some((r) => r.test(text));

  if (isTransient && !isStable && !isGoal && !isEvent) {
    return {
      remember: false,
      reason: 'transient_state',
      type: 'working',
      confidence,
      importance: Math.min(requestedImportance, 0.35),
      expiresAt: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString(),
    };
  }

  let type = 'fact';
  let importance = 0.55;
  let expiresAt = null;
  let reason = 'potentially_stable_user_information';

  if (sourceType === 'preference' || /\b(i like|i love|i enjoy|i prefer|my favorite|my favourite)\b/i.test(lower)) {
    type = 'preference';
    importance = Math.max(0.7, requestedImportance);
    reason = 'stable_preference';
  } else if (isGoal) {
    type = 'goal';
    importance = Math.max(0.8, requestedImportance);
    reason = 'future_goal_or_intention';
  } else if (isEvent) {
    type = 'episodic';
    importance = Math.max(0.65, requestedImportance);
    reason = 'time_bound_event';
    expiresAt = /\b(today|tonight|tomorrow|this morning|yesterday)\b/i.test(text)
      ? new Date(Date.now() + 3 * DAY).toISOString()
      : new Date(Date.now() + 30 * DAY).toISOString();
  } else if (isStable) {
    type = 'fact';
    importance = Math.max(0.65, requestedImportance);
    reason = 'stable_user_fact';
  }

  // Avoid turning very short conversational noise into long-term memory.
  if (text.split(/\s+/).length < 4 && type === 'fact') {
    return { remember: false, reason: 'insufficient_information' };
  }

  // High-confidence sensitive personal details should not be silently promoted.
  if (context.sensitive === true) {
    return {
      remember: false,
      reason: 'sensitive_requires_explicit_consent',
      type,
      confidence,
      importance,
      expiresAt,
    };
  }

  return {
    remember: true,
    type,
    confidence,
    importance: clamp(importance),
    expiresAt,
    reason,
  };
}

function mergeMemoryScores(existing, decision) {
  if (!existing) return decision;
  return {
    ...decision,
    confidence: Math.max(clamp(existing.confidence), clamp(decision.confidence)),
    importance: Math.max(clamp(existing.importance), clamp(decision.importance)),
  };
}

module.exports = { decideMemory, mergeMemoryScores, clamp };
