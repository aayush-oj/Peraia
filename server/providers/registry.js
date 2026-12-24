const { OpenAICompatibleProvider } = require('./openai-compatible');
const { GeminiProvider } = require('./gemini');

function createProviderRegistry(env = process.env, overrides = {}) {
  const timeoutMs = Number(env.PROVIDER_TIMEOUT_MS || 9000);

  return new Map([
    ['openai', overrides.openai || new OpenAICompatibleProvider({
      name: 'openai',
      apiKey: env.OPENAI_API_KEY,
      model: env.OPENAI_MODEL || 'gpt-4o-mini',
      baseUrl: env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
      timeoutMs,
    })],
    ['groq', overrides.groq || new OpenAICompatibleProvider({
      name: 'groq',
      apiKey: env.GROQ_API_KEY,
      model: env.GROQ_MODEL || 'llama-3.1-8b-instant',
      baseUrl: 'https://api.groq.com/openai/v1',
      timeoutMs,
    })],
    ['mistral', overrides.mistral || new OpenAICompatibleProvider({
      name: 'mistral',
      apiKey: env.MISTRAL_API_KEY,
      model: env.MISTRAL_MODEL || 'mistral-small-latest',
      baseUrl: 'https://api.mistral.ai/v1',
      timeoutMs,
    })],
    ['gemini', overrides.gemini || new GeminiProvider({
      name: 'gemini',
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
    ['gemini-secondary', overrides.geminiSecondary || new GeminiProvider({
      name: 'gemini-secondary',
      apiKey: env.GEMINI_API_KEY_2,
      model: env.GEMINI_MODEL_2 || env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
    ['gemini-tertiary', overrides.geminiTertiary || new GeminiProvider({
      name: 'gemini-tertiary',
      apiKey: env.GEMINI_API_KEY_3,
      model: env.GEMINI_MODEL_3 || env.GEMINI_MODEL_2 || env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
    ['gemini-quaternary', overrides.geminiQuaternary || new GeminiProvider({
      name: 'gemini-quaternary',
      apiKey: env.GEMINI_API_KEY_4,
      model: env.GEMINI_MODEL_4 || env.GEMINI_MODEL_2 || env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
    ['gemini-quinary', overrides.geminiQuinary || new GeminiProvider({
      name: 'gemini-quinary',
      apiKey: env.GEMINI_API_KEY_5,
      model: env.GEMINI_MODEL_5 || env.GEMINI_MODEL_4 || env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
    ['gemini-senary', overrides.geminiSenary || new GeminiProvider({
      name: 'gemini-senary',
      apiKey: env.GEMINI_API_KEY_6,
      model: env.GEMINI_MODEL_6 || env.GEMINI_MODEL_5 || env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
    ['gemini-7', overrides.gemini7 || new GeminiProvider({
      name: 'gemini-7',
      apiKey: env.GEMINI_API_KEY_7,
      model: env.GEMINI_MODEL_7 || env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
    ['gemini-8', overrides.gemini8 || new GeminiProvider({
      name: 'gemini-8',
      apiKey: env.GEMINI_API_KEY_8,
      model: env.GEMINI_MODEL_8 || env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
    ['gemini-9', overrides.gemini9 || new GeminiProvider({
      name: 'gemini-9',
      apiKey: env.GEMINI_API_KEY_9,
      model: env.GEMINI_MODEL_9 || env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
    ['gemini-10', overrides.gemini10 || new GeminiProvider({
      name: 'gemini-10',
      apiKey: env.GEMINI_API_KEY_10,
      model: env.GEMINI_MODEL_10 || env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
    ['gemini-11', overrides.gemini11 || new GeminiProvider({
      name: 'gemini-11',
      apiKey: env.GEMINI_API_KEY_11,
      model: env.GEMINI_MODEL_11 || env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
    ['gemini-12', overrides.gemini12 || new GeminiProvider({
      name: 'gemini-12',
      apiKey: env.GEMINI_API_KEY_12,
      model: env.GEMINI_MODEL_12 || env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
    ['gemini-13', overrides.gemini13 || new GeminiProvider({
      name: 'gemini-13',
      apiKey: env.GEMINI_API_KEY_13,
      model: env.GEMINI_MODEL_13 || env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
    ['gemini-14', overrides.gemini14 || new GeminiProvider({
      name: 'gemini-14',
      apiKey: env.GEMINI_API_KEY_14,
      model: env.GEMINI_MODEL_14 || env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
    ['gemini-15', overrides.gemini15 || new GeminiProvider({
      name: 'gemini-15',
      apiKey: env.GEMINI_API_KEY_15,
      model: env.GEMINI_MODEL_15 || env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
    ['gemini-16', overrides.gemini16 || new GeminiProvider({
      name: 'gemini-16',
      apiKey: env.GEMINI_API_KEY_16,
      model: env.GEMINI_MODEL_16 || env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
    ['gemini-17', overrides.gemini17 || new GeminiProvider({
      name: 'gemini-17',
      apiKey: env.GEMINI_API_KEY_17,
      model: env.GEMINI_MODEL_17 || env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
    ['gemini-18', overrides.gemini18 || new GeminiProvider({
      name: 'gemini-18',
      apiKey: env.GEMINI_API_KEY_18,
      model: env.GEMINI_MODEL_18 || env.GEMINI_MODEL || 'gemini-2.5-flash',
      timeoutMs,
    })],
  ]);
}

module.exports = { createProviderRegistry };
