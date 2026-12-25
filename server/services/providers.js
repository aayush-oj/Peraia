const { createGenerationRequest, normalizeGenerationResponse } = require('../contracts/praya');
const { createProviderRegistry } = require('../providers/registry');
const { buildRoutingDecision } = require('./router');

const COOLDOWN = Number(process.env.PROVIDER_COOLDOWN_MS || 45000);
const DISABLED_COOLDOWN = Number(process.env.PROVIDER_DISABLED_COOLDOWN_MS || 300000);
const state = new Map();
let registry = createProviderRegistry();

function stateFor(name) {
  if (!state.has(name)) {
    state.set(name, {
      failures: 0,
      cooldownUntil: 0,
      lastError: null,
      lastUsedAt: null,
      lastModel: null,
      recentLatencyMs: null,
    });
  }
  return state.get(name);
}

function isInCooldown(name) {
  return stateFor(name).cooldownUntil > Date.now();
}

function markSuccess(name, model, latencyMs) {
  const current = stateFor(name);
  current.failures = 0;
  current.cooldownUntil = 0;
  current.lastError = null;
  current.lastUsedAt = new Date();
  current.lastModel = model;
  current.recentLatencyMs = latencyMs;
}

function markFailure(name, error) {
  const current = stateFor(name);
  current.failures += 1;
  current.lastError = error?.message || String(error);
  if (error?.retryable) current.cooldownUntil = Date.now() + COOLDOWN;
  else current.cooldownUntil = Date.now() + DISABLED_COOLDOWN;
}

function providerOrder() {
  const configured = String(process.env.AI_PROVIDER_ORDER || 'ollama,gemini,openai,groq,mistral')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  if (!configured.includes('openai')) configured.unshift('openai');
  return [...new Set(configured)];
}

async function recordSuccess(db, provider, latencyMs) {
  if (!db) return;
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO provider_usage(provider, success_count, last_success_at, last_error)
     VALUES(?,1,?,NULL)
     ON CONFLICT(provider) DO UPDATE SET
       success_count=success_count+1,
       last_success_at=excluded.last_success_at,
       last_error=NULL`,
    provider,
    now,
  );
  try {
    await db.run(
      `INSERT INTO provider_events(provider, event_type, detail_json, created_at)
       VALUES(?,?,?,?)`,
      provider,
      'success',
      JSON.stringify({ latencyMs }),
      now,
    );
  } catch {
    // Compatibility with older databases.
  }
}

async function recordFailure(db, provider, error) {
  if (!db) return;
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO provider_usage(provider, failure_count, last_failure_at, last_error)
     VALUES(?,?,?,?)
     ON CONFLICT(provider) DO UPDATE SET
       failure_count=failure_count+1,
       last_failure_at=excluded.last_failure_at,
       last_error=excluded.last_error`,
    provider,
    1,
    now,
    error.message,
  );
  try {
    await db.run(
      `INSERT INTO provider_events(provider, event_type, detail_json, created_at)
       VALUES(?,?,?,?)`,
      provider,
      'failure',
      JSON.stringify({ code: error.code || 'PROVIDER_ERROR', status: error.status || 0, message: error.message }),
      now,
    );
  } catch {
    // Compatibility with older databases.
  }
}

async function generateWithFailover({ systemPrompt, messages = [], context, db, registryOverride = null }) {
  const request = context ? createGenerationRequest({ systemPrompt, context }) : null;
  const normalizedMessages = request
    ? request.messages
    : messages.map((message) => ({ role: message.role, content: message.content }));

  const providers = registryOverride || registry;
  const order = providerOrder();
  const decision = buildRoutingDecision({
    providers,
    stateFor,
    context,
    message: normalizedMessages.at(-1)?.content || '',
    order,
  });

  const routingOrder = decision.ranked.map((item) => item.name);
  const failures = [];

  for (const name of routingOrder) {
    const provider = providers.get(name);
    if (!provider || !provider.isConfigured() || isInCooldown(name)) continue;

    const startedAt = Date.now();
    try {
      const result = await provider.generate({
        systemPrompt,
        messages: normalizedMessages,
      });

      const latencyMs = Date.now() - startedAt;
      markSuccess(name, result.model, latencyMs);
      await recordSuccess(db, name, latencyMs);

      const normalized = normalizeGenerationResponse({
        provider: name,
        model: result.model,
        text: result.content,
        usage: result.usage,
      });

      return {
        reply: normalized.content,
        provider: normalized.provider,
        model: normalized.model,
        usage: normalized.usage,
        failures,
        contractVersion: normalized.contractVersion,
        routing: {
          ...decision,
          selected: name,
          latencyMs,
        },
      };
    } catch (error) {
      failures.push({
        provider: name,
        code: error.code || 'PROVIDER_ERROR',
        status: error.status || 0,
        message: error.message,
      });
      markFailure(name, error);
      await recordFailure(db, name, error);
    }
  }

  const error = new Error('All configured AI providers failed or are unavailable.');
  error.failures = failures;
  error.routing = decision;
  throw error;
}

function health() {
  const result = {};
  for (const [name, value] of state.entries()) {
    const provider = registry.get(name);
    result[name] = {
      ...provider?.getInfo(),
      failures: value.failures,
      cooldownUntil: value.cooldownUntil ? new Date(value.cooldownUntil).toISOString() : null,
      lastError: value.lastError,
      lastUsedAt: value.lastUsedAt,
      lastModel: value.lastModel,
      recentLatencyMs: value.recentLatencyMs,
    };
  }
  return result;
}

function defs() {
  return Object.fromEntries([...registry.entries()].map(([name, provider]) => [name, provider.getInfo()]));
}

function setProviderRegistry(nextRegistry) {
  registry = nextRegistry;
}

function resetProviderState() {
  state.clear();
}

module.exports = {
  generateWithFailover,
  health,
  defs,
  registry,
  setProviderRegistry,
  resetProviderState,
  stateFor,
};
