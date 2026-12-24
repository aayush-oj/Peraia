const { BaseProvider, ProviderError } = require('./base');

class GeminiProvider extends BaseProvider {
  constructor(options) {
    super(options);
    this.baseUrl = String(options.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
  }

  async generate({ systemPrompt, messages }) {
    if (!this.apiKey) {
      throw new ProviderError('Gemini API key is not configured', {
        provider: this.name,
        code: 'NOT_CONFIGURED',
        retryable: false,
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const contents = messages.map((message) => ({
        role: message.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: message.content }],
      }));

      const response = await fetch(
        `${this.baseUrl}/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
            contents,
            generationConfig: { maxOutputTokens: 1400, temperature: 0.78 },
          }),
          signal: controller.signal,
        },
      );

      const raw = await response.text();
      if (!response.ok) {
        throw new ProviderError(`Gemini ${response.status}: ${raw.slice(0, 500)}`, {
          provider: this.name,
          status: response.status,
          retryable: [402, 408, 409, 425, 429, 500, 502, 503, 504].includes(response.status),
          code: response.status === 429 ? 'RATE_LIMITED' : 'HTTP_ERROR',
        });
      }

      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        throw new ProviderError('Gemini returned invalid JSON', {
          provider: this.name,
          code: 'INVALID_RESPONSE',
          retryable: true,
        });
      }

      const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim();
      if (!text) {
        throw new ProviderError('Gemini returned an empty response', {
          provider: this.name,
          code: 'EMPTY_RESPONSE',
          retryable: true,
        });
      }

      return {
        content: text,
        model: this.model,
        usage: data.usageMetadata || null,
      };
    } catch (error) {
      if (error?.name === 'AbortError') {
        throw new ProviderError('Gemini request timed out', {
          provider: this.name,
          status: 408,
          retryable: true,
          code: 'TIMEOUT',
        });
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
}

module.exports = { GeminiProvider };
