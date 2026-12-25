const { OpenAICompatibleProvider } = require('./openai-compatible');
const { GeminiProvider } = require('./gemini');
const { BaseProvider, ProviderError } = require('./base');

class OllamaProvider extends BaseProvider {
  constructor(options = {}) {
    super(options);
    this.baseUrl = String(options.baseUrl || '').replace(/\\/$/, '');
    this.apiKey = String(options.apiKey || '');
  }
  isConfigured() { return /^https?:\\/\\//i.test(this.baseUrl); }
  async generate({ systemPrompt, messages = [] }) {
    if (!this.isConfigured()) throw new ProviderError('Ollama endpoint is not configured', { provider: this.name, code: 'NOT_CONFIGURED' });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs || 120000);
    try {
      const payloadMessages = [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        ...messages.map(message => ({ role: message.role === 'assistant' ? 'assistant' : message.role === 'system' ? 'system' : 'user', content: String(message.content || '') })),
      ];
      const response = await fetch(this.baseUrl + '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(this.apiKey ? { Authorization: 'Bearer ' + this.apiKey } : {}) },
        body: JSON.stringify({ model: this.model, messages: payloadMessages, stream: false, options: { temperature: 0.78 } }),
        signal: controller.signal,
      });
      const raw = await response.text();
      if (!response.ok) throw new ProviderError('Ollama ' + response.status + ': ' + raw.slice(0, 400), {
        provider: this.name, status: response.status, code: response.status === 429 ? 'RATE_LIMITED' : 'HTTP_ERROR',
        retryable: [408, 409, 425, 429, 500, 502, 503, 504].includes(response.status),
      });
      let data;
      try { data = JSON.parse(raw); } catch { throw new ProviderError('Ollama returned invalid JSON', { provider: this.name, code: 'INVALID_RESPONSE', retryable: true }); }
      const content = String(data?.message?.content || '').trim();
      if (!content) throw new ProviderError('Ollama returned an empty response', { provider: this.name, code: 'EMPTY_RESPONSE', retryable: true });
      return { content, model: data.model || this.model, usage: data.prompt_eval_count || data.eval_count ? { prompt_tokens: data.prompt_eval_count || null, completion_tokens: data.eval_count || null } : null };
    } catch (error) {
      if (error?.name === 'AbortError') throw new ProviderError('Ollama request timed out', { provider: this.name, status: 408, code: 'TIMEOUT', retryable: true });
      throw error;
    } finally { clearTimeout(timer); }
  }
}

function createProviderRegistry(env = process.env, overrides = {}) {
  const timeoutMs = Number(env.PROVIDER_TIMEOUT_MS || 9000);

  return new Map([
    ['ollama', overrides.ollama || new OllamaProvider({
      name: 'ollama', baseUrl: env.OLLAMA_BASE_URL, apiKey: env.OLLAMA_API_KEY,
      model: env.OLLAMA_MODEL || 'llama3.2:3b', timeoutMs: Number(env.OLLAMA_TIMEOUT_MS || 120000),
    })],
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
