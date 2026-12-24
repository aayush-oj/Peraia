class ProviderError extends Error {
  constructor(message, { provider, status = 0, retryable = false, code = 'PROVIDER_ERROR' } = {}) {
    super(message);
    this.name = 'ProviderError';
    this.provider = provider;
    this.status = status;
    this.retryable = retryable;
    this.code = code;
  }
}

class BaseProvider {
  constructor({ name, apiKey, model, timeoutMs }) {
    this.name = name;
    this.apiKey = apiKey;
    this.model = model;
    this.timeoutMs = timeoutMs;
  }

  isConfigured() {
    return Boolean(this.apiKey);
  }

  supports() {
    return ['chat'];
  }

  getInfo() {
    return {
      provider: this.name,
      model: this.model,
      configured: this.isConfigured(),
      capabilities: this.supports(),
    };
  }

  async health() {
    return { provider: this.name, configured: this.isConfigured(), healthy: this.isConfigured() };
  }

  async generate() {
    throw new Error(`${this.name} provider must implement generate()`);
  }
}


function isRetryableProviderError(error) {
  return Boolean(error?.retryable);
}

module.exports = { BaseProvider, ProviderError, isRetryableProviderError };
