const assert = require('assert');
const {
  CONTRACT_VERSION,
  createMessage,
  createContext,
  createGenerationRequest,
  normalizeGenerationResponse,
  toProviderMessages,
} = require('../contracts/praya');

const userMessage = createMessage({
  id: 10,
  conversationId: 22,
  userId: 7,
  role: 'user',
  content: 'I had a difficult day.',
  emotion: 'sad',
});

assert.equal(userMessage.role, 'user');
assert.equal(userMessage.conversationId, '22');
assert.equal(userMessage.userId, '7');
assert.equal(userMessage.content, 'I had a difficult day.');

const context = createContext({
  userId: 7,
  conversationId: 22,
  profile: { name: 'Alex' },
  messages: [userMessage],
  memories: [{ type: 'event', text: 'User had an interview.' }],
  emotionalState: { primary: 'sad', intensity: 0.8 },
  intent: { type: 'emotional_support' },
  relationship: { familiarity: 0.4 },
  responsePolicy: { tone: 'calm', maxQuestions: 1 },
  safety: { risk: 'low' },
  language: 'English',
});

assert.equal(context.contractVersion, CONTRACT_VERSION);
assert.equal(context.user.id, '7');
assert.equal(context.conversation.id, '22');
assert.equal(context.conversation.messages.length, 1);
assert.equal(context.memory.length, 1);

const request = createGenerationRequest({
  systemPrompt: 'You are Peraia.',
  context,
});

assert.equal(request.contractVersion, CONTRACT_VERSION);
assert.equal(request.messages[0].role, 'user');
assert.equal(request.messages[0].content, 'I had a difficult day.');
assert.deepEqual(toProviderMessages(request), request.messages);

const response = normalizeGenerationResponse({
  provider: 'test-provider',
  model: 'test-model',
  text: 'I am here with you.',
  usage: { inputTokens: 10, outputTokens: 8 },
});

assert.equal(response.contractVersion, CONTRACT_VERSION);
assert.equal(response.provider, 'test-provider');
assert.equal(response.model, 'test-model');
assert.equal(response.content, 'I am here with you.');

assert.throws(() => createGenerationRequest({ systemPrompt: '', context: { contractVersion: '0.0.0' } }));

console.log(`PRAYA CONTRACT TEST: PASS (${CONTRACT_VERSION})`);
