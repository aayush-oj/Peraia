const CONTRACT_VERSION = '1.0.0';

function nowIso() {
  return new Date().toISOString();
}

function normalizeRole(role) {
  if (role === 'assistant' || role === 'peraia') return 'assistant';
  if (role === 'system') return 'system';
  if (role === 'tool') return 'tool';
  return 'user';
}

function createMessage({ id = null, conversationId, userId, role, content, emotion = null, metadata = {}, createdAt = null }) {
  return {
    id: id == null ? null : String(id),
    conversationId: String(conversationId),
    userId: String(userId),
    role: normalizeRole(role),
    content: String(content || ''),
    emotion: emotion || null,
    metadata: metadata && typeof metadata === 'object' ? metadata : {},
    createdAt: createdAt || nowIso(),
  };
}

function createContext({
  userId,
  conversationId,
  profile = {},
  messages = [],
  memories = [],
  emotionalState = null,
  intent = null,
  relationship = null,
  responsePolicy = null,
  safety = null,
  language = 'English',
}) {
  return {
    contractVersion: CONTRACT_VERSION,
    user: {
      id: String(userId),
      profile: profile && typeof profile === 'object' ? profile : {},
    },
    conversation: {
      id: String(conversationId),
      messages: messages.map((message) => message && message.content !== undefined
        ? message
        : createMessage({ conversationId, userId, ...message })),
    },
    memory: Array.isArray(memories) ? memories : [],
    emotionalState,
    intent,
    relationship,
    responsePolicy,
    safety,
    language: String(language || 'English'),
  };
}

function createGenerationRequest({ systemPrompt, context }) {
  if (!context || context.contractVersion !== CONTRACT_VERSION) {
    throw new Error(`Invalid Peraia context contract. Expected ${CONTRACT_VERSION}.`);
  }

  return {
    contractVersion: CONTRACT_VERSION,
    systemPrompt: String(systemPrompt || ''),
    context,
    messages: context.conversation.messages.map((message) => ({
      role: normalizeRole(message.role),
      content: message.content,
    })),
  };
}

function normalizeGenerationResponse({ provider, model, text, usage = null, raw = null }) {
  const content = String(text || '').trim();
  if (!content) throw new Error(`Provider ${provider} returned an empty response.`);
  return {
    contractVersion: CONTRACT_VERSION,
    provider: String(provider),
    model: model ? String(model) : null,
    content,
    usage: usage && typeof usage === 'object' ? usage : null,
    metadata: {
      receivedAt: nowIso(),
      rawAvailable: raw != null,
    },
  };
}

function toProviderMessages(request) {
  return request.messages.map((message) => ({
    role: message.role,
    content: message.content,
  }));
}

module.exports = {
  CONTRACT_VERSION,
  createMessage,
  createContext,
  createGenerationRequest,
  normalizeGenerationResponse,
  toProviderMessages,
};
