const { BaseProvider, ProviderError } = require('./base');

class OpenAICompatibleProvider extends BaseProvider {
  constructor(options) {
    super(options);
    this.baseUrl = String(options.baseUrl || '').replace(/\/$/, '');
  }

  async generate({ systemPrompt, messages }) {
    if (!this.apiKey) {
      throw new ProviderError(`${this.name} API key is not configured`, {
        provider: this.name,
        code: 'NOT_CONFIGURED',
        retryable: false,
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const payloadMessages = [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        ...messages.map((message) => ({
          role: message.role === 'assistant' ? 'assistant' : message.role === 'system' ? 'system' : 'user',
          content: message.content,
        })),
      ];

      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          messages: payloadMessages,
          max_tokens: 1400,
          temperature: 0.78,
        }),
        signal: controller.signal,
      });

      const raw = await response.text();
      if (!response.ok) {
        throw new ProviderError(`${this.name} ${response.status}: ${raw.slice(0, 500)}`, {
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
        throw new ProviderError(`${this.name} returned invalid JSON`, {
          provider: this.name,
          code: 'INVALID_RESPONSE',
          retryable: true,
        });
      }

      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text) {
        throw new ProviderError(`${this.name} returned an empty response`, {
          provider: this.name,
          code: 'EMPTY_RESPONSE',
          retryable: true,
        });
      }

      return {
        content: text,
        model: data.model || this.model,
        usage: data.usage || null,
      };
    } catch (error) {
      if (error?.name === 'AbortError') {
        throw new ProviderError(`${this.name} request timed out`, {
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

module.exports = { OpenAICompatibleProvider };
