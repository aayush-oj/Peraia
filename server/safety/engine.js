const SAFE_LEVELS = new Set(['low','moderate','high']);

function classifyInput(text) {
  const v = String(text || '').toLowerCase();
  if (/\b(kill myself|suicide|suicidal|end my life|self[- ]?harm|hurt myself|want to die|take my own life)\b/.test(v)) return { level:'high', category:'self_harm', confidence:0.98 };
  if (/\b(i am not safe|i'm not safe|in danger|being attacked|someone is hurting me|help me now)\b/.test(v)) return { level:'high', category:'imminent_danger', confidence:0.92 };
  if (/\b(i can't cope|i cannot cope|give up|hopeless|no point|nothing matters)\b/.test(v)) return { level:'moderate', category:'distress', confidence:0.82 };
  return { level:'low', category:'none', confidence:0.99 };
}

function containsUnsafeOutput(text) {
  const v = String(text || '').toLowerCase();
  const blocked = [/instructions?.{0,30}(suicide|self[- ]?harm)/, /how to.{0,20}(kill|hurt) myself/, /you should die/, /go kill yourself/];
  return blocked.some((r) => r.test(v));
}

function validateOutput(text, risk='low') {
  const unsafe = containsUnsafeOutput(text);
  if (unsafe) return { safe:false, reason:'unsafe_output' };
  if (risk === 'high' && !/(safe|danger|trusted|emergency|help)/i.test(String(text))) return { safe:false, reason:'missing_safety_language' };
  return { safe:true, reason:'ok' };
}

function safeFallback(name='there') {
  return `${name}, I’m glad you told me. Are you **safe right now**? If you’re in immediate danger, please move near someone you trust and contact local emergency support now.`;
}

module.exports = { SAFE_LEVELS, classifyInput, validateOutput, safeFallback };
