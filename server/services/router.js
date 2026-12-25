const { isRetryableProviderError } = require('../providers/base');

function classifyRequest({ context = {}, message = '' } = {}) {
  const text = String(message || context?.conversation?.messages?.at(-1)?.content || '').toLowerCase();
  const risk = String(context?.safety?.risk || 'low');
  const intent = String(context?.intent || '').toLowerCase();
  const emotion = String(context?.emotionalState?.primary || '').toLowerCase();
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;

  const complexSignals = [
    'compare', 'explain why', 'debug', 'architecture', 'design', 'plan', 'analyze',
    'reason', 'step by step', 'write code', 'review', 'calculate', 'strategy', 'research',
  ];
  const simpleSignals = ['hi', 'hello', 'hey', 'good morning', 'good night', 'thanks', 'thank you'];

  const complex = complexSignals.some((signal) => text.includes(signal)) || wordCount > 120 || intent === 'planning' || intent === 'analysis';
  const simple = !complex && (simpleSignals.some((signal) => text === signal || text.startsWith(`${signal} `)) || wordCount <= 18);
  const emotionally_sensitive = risk !== 'low' || ['sad', 'lonely', 'stressed', 'angry', 'anxious', 'supportive'].includes(emotion) || ['emotional_support', 'venting', 'crisis'].includes(intent);

  let className = 'general';
  if (complex) className = 'complex';
  else if (emotionally_sensitive) className = 'sensitive';
  else if (simple) className = 'casual';

  return { className, complex, simple, emotionally_sensitive, wordCount, risk, intent, emotion };
}

function preferenceFor(provider, requestClass) {
  const raw = process.env[`PRAYA_ROUTE_${provider.toUpperCase()}_PREF`];
  const parsed = Number(raw);
  if (Number.isFinite(parsed)) return parsed;

  const defaults = {
    ollama: { casual: 1.3, sensitive: 1.15, complex: 1.05, general: 1.15 },
    openai: { casual: 1.15, sensitive: 1.2, complex: 1.2, general: 1.15 },
    groq: { casual: 1.3, sensitive: 0.9, complex: 0.7, general: 1.0 },
    mistral: { casual: 1.0, sensitive: 1.0, complex: 1.25, general: 1.05 },
    gemini: { casual: 0.95, sensitive: 1.15, complex: 1.2, general: 1.1 },
    'gemini-secondary': { casual: 0.95, sensitive: 1.1, complex: 1.15, general: 1.05 },
    'gemini-tertiary': { casual: 0.9, sensitive: 1.05, complex: 1.1, general: 1.0 },
    'gemini-quaternary': { casual: 0.9, sensitive: 1.05, complex: 1.1, general: 1.0 },
    'gemini-quinary': { casual: 0.9, sensitive: 1.05, complex: 1.1, general: 1.0 },
    'gemini-senary': { casual: 0.9, sensitive: 1.05, complex: 1.1, general: 1.0 },
  };
  for (let i = 7; i <= 18; i += 1) {
    defaults[`gemini-${i}`] = { casual: 0.9, sensitive: 1.05, complex: 1.1, general: 1.0 };
  }
  return defaults[provider]?.[requestClass] ?? 1;
}

function scoreProvider(name, provider, requestClass, state, configuredOrder) {
  if (!provider || !provider.isConfigured() || state?.cooldownUntil > Date.now()) return -Infinity;

  const scores = {
    ollama: 0.85,
    openai: 0.7,
    groq: 0.5,
    mistral: 0.5,
    gemini: 0.5,
    'gemini-secondary': 0.45,
    'gemini-tertiary': 0.4,
    'gemini-quaternary': 0.4,
    'gemini-quinary': 0.4,
    'gemini-senary': 0.4,
  };
  for (let i = 7; i <= 18; i += 1) {
    scores[`gemini-${i}`] = 0.4;
  }
  let score = scores[name] || 0;
  score += preferenceFor(name, requestClass) * 2;

  const failures = state?.failures || 0;
  score -= Math.min(failures, 3) * 0.9;

  if (state?.lastUsedAt) {
    const age = Date.now() - new Date(state.lastUsedAt).getTime();
    if (age < 60_000) score += 0.15;
  }

  const orderIndex = configuredOrder.indexOf(name);
  if (orderIndex >= 0) score += Math.max(0, 0.25 - orderIndex * 0.05);
  return score;
}

function rankProviders({ providers, stateFor, requestClass, order }) {
  return [...providers.entries()]
    .map(([name, provider]) => ({
      name,
      score: scoreProvider(name, provider, requestClass, stateFor(name), order),
    }))
    .filter((item) => Number.isFinite(item.score))
    .sort((a, b) => b.score - a.score || order.indexOf(a.name) - order.indexOf(b.name));
}

function buildRoutingDecision({ providers, stateFor, context, message, order }) {
  const classification = classifyRequest({ context, message });
  const ranked = rankProviders({
    providers,
    stateFor,
    requestClass: classification.className,
    order,
  });

  return {
    strategy: 'policy-score-v1',
    classification,
    selected: ranked[0]?.name || null,
    ranked,
  };
}

module.exports = {
  classifyRequest,
  buildRoutingDecision,
  rankProviders,
};
