const assert = require('node:assert/strict');
const { OpenAICompatibleProvider } = require('../providers/openai-compatible');
const { GeminiProvider } = require('../providers/gemini');
const { createProviderRegistry } = require('../providers/registry');
const { generateWithFailover, resetProviderState } = require('../services/providers');
const { createContext } = require('../contracts/praya');

async function testAdapters() {
  const openaiProvider = new OpenAICompatibleProvider({
    name: 'test-openai-style',
    apiKey: 'test-key',
    model: 'test-model',
    baseUrl: 'https://invalid.test',
    timeoutMs: 1000,
  });
  const geminiProvider = new GeminiProvider({
    name: 'test-gemini',
    apiKey: 'test-key',
    model: 'test-model',
    baseUrl: 'https://invalid.test',
    timeoutMs: 1000,
  });

  assert.equal(openaiProvider.isConfigured(), true);
  assert.equal(openaiProvider.supports().includes('chat'), true);
  assert.equal(geminiProvider.isConfigured(), true);
  assert.equal(geminiProvider.supports().includes('chat'), true);
}

async function testRegistry() {
  const registry = createProviderRegistry({
    OPENAI_API_KEY: 'o',
    OPENAI_MODEL: 'openai-test',
    GROQ_API_KEY: 'g',
    GROQ_MODEL: 'groq-test',
    MISTRAL_API_KEY: 'm',
    MISTRAL_MODEL: 'mistral-test',
    GEMINI_API_KEY: 'c',
    GEMINI_MODEL: 'gemini-test',
    PROVIDER_TIMEOUT_MS: '1000',
  });

  assert.deepEqual([...registry.keys()], [
    'ollama', 'openai', 'groq', 'mistral',
    'gemini', 'gemini-secondary', 'gemini-tertiary', 'gemini-quaternary', 'gemini-quinary', 'gemini-senary',
    ...Array.from({ length: 12 }, (_, i) => `gemini-${i + 7}`),
  ]);
  assert.equal(registry.get('ollama').getInfo().model, 'llama3.2:3b');
  assert.equal(registry.get('ollama').isConfigured(), false);
  assert.equal(registry.get('openai').getInfo().model, 'openai-test');
  assert.equal(registry.get('groq').getInfo().model, 'groq-test');
  assert.equal(registry.get('gemini').getInfo().model, 'gemini-test');
  assert.equal(registry.get('gemini-secondary').getInfo().model, 'gemini-test');
  assert.equal(registry.get('gemini-tertiary').getInfo().model, 'gemini-test');
  assert.equal(registry.get('gemini-quaternary').getInfo().model, 'gemini-test');
  assert.equal(registry.get('gemini-quinary').getInfo().model, 'gemini-test');
  assert.equal(registry.get('gemini-senary').getInfo().model, 'gemini-test');
}

async function testFailover() {
  const previousProviderOrder = process.env.AI_PROVIDER_ORDER;
  process.env.AI_PROVIDER_ORDER = 'groq,mistral,gemini';
  resetProviderState();

  const calls = [];
  const fake = (name, behavior) => ({
    name,
    model: `${name}-model`,
    isConfigured: () => true,
    getInfo: () => ({ provider: name, model: `${name}-model`, configured: true, capabilities: ['chat'] }),
    async generate() {
      calls.push(name);
      if (behavior === 'fail') {
        const error = new Error(`${name} quota exhausted`);
        error.status = 429;
        error.retryable = true;
        error.code = 'RATE_LIMITED';
        throw error;
      }
      return { content: `reply from ${name}`, model: `${name}-model`, usage: { total_tokens: 3 } };
    },
  });

  const registry = new Map([
    ['groq', fake('groq', 'fail')],
    ['mistral', fake('mistral', 'success')],
    ['gemini', fake('gemini', 'success')],
  ]);

  const context = createContext({
    userId: 1,
    conversationId: 5,
    profile: { name: 'Test' },
    messages: [{ conversationId: 5, userId: 1, role: 'user', content: 'Hello' }],
    language: 'English',
  });

  const result = await generateWithFailover({
    systemPrompt: 'You are Peraia.',
    context,
    registryOverride: registry,
  });

  assert.equal(result.provider, 'mistral');
  assert.equal(result.reply, 'reply from mistral');
  assert.deepEqual(calls, ['groq', 'mistral']);
  assert.equal(result.failures.length, 1);
  assert.equal(result.failures[0].code, 'RATE_LIMITED');
  if (previousProviderOrder === undefined) delete process.env.AI_PROVIDER_ORDER;
  else process.env.AI_PROVIDER_ORDER = previousProviderOrder;
}

(async () => {
  await testAdapters();
  await testRegistry();
  await testFailover();
  console.log('PHASE 6 PROVIDER ADAPTER TEST: PASS');
  console.log('Adapters: OpenAI-compatible + Gemini PASS');
  console.log('Registry: Ollama/Groq/Mistral/Gemini PASS');
  console.log('Failover: Groq -> Mistral PASS');
})().catch((error) => {
  console.error('PHASE 6 PROVIDER ADAPTER TEST: FAIL');
  console.error(error);
  process.exit(1);
});
