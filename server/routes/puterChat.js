const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { findUserById, toUser } = require('../lib/users');
const { parseJson } = require('../lib/json');
const { getDb } = require('../services/db');
const { normalizeProfile, detectLanguage, extractMemoryCandidate, fallbackReply } = require('../services/praya');
const { saveMessage, findByClientMessageId } = require('../repositories/messages');
const { recentMessages } = require('../repositories/conversations');
const { ensureLifetimeConversation, retrieveRelevantPastMessages } = require('../repositories/lifetimeConversation');
const { remember } = require('../repositories/memory');
const { retrieveMemoryLayers, createWorkingMemory } = require('../memory/engine');
const { analyzeEmotion, legacyEmotion } = require('../emotion/engine');
const { upsertEmotion } = require('../repositories/emotion');
const { classifyIntent, intentToResponseMode } = require('../intent/engine');
const { compilePersonalityPrompt, buildResponsePolicy } = require('../personality/config');
const { getRelationship, updateRelationship } = require('../repositories/relationship');
const { inferRelationshipSignals } = require('../relationship/engine');
const { assessInput, assessOutput, safeFallback } = require('../services/safety');
const { ingestTurn, buildWorldState, retrieveCompanionContext, formatCompanionContext, recordAssistantCommitments } = require('../companion/brain');
const { extractCompanionSignals } = require('../companion/extractor');

const MODEL_ID = 'google/gemini-3.5-flash-lite';
const PROMPT_VERSION = 'peraia-web-1.0';

router.use(requireAuth);

async function requireLinkedPuterAccount(userId, res) {
  const link = await getDb().get('SELECT user_id FROM puter_user_links WHERE user_id=?', Number(userId));
  if (!link) {
    res.status(403).json({ error: 'Connect your Puter account before starting a Gemini conversation.' });
    return false;
  }
  return true;
}

router.post('/prepare', async (req, res) => {
  try {
    const userId = Number(req.auth.sub);
    if (!await requireLinkedPuterAccount(userId, res)) return;
    const userRow = await findUserById(userId);
    if (!userRow) return res.status(404).json({ error: 'User not found.' });
    const message = String(req.body?.message || '').trim();
    if (!message || message.length > 8000) return res.status(400).json({ error: 'Message must be between 1 and 8,000 characters.' });

    const conversation = await ensureLifetimeConversation(userId);
    const conversationId = Number(conversation.id);
    const clientMessageId = String(req.body?.clientMessageId || '').slice(0, 160) || null;
    let savedUser = clientMessageId ? await findByClientMessageId(userId, clientMessageId) : null;
    if (savedUser && Number(savedUser.conversation_id) !== conversationId) {
      return res.status(409).json({ error: 'This message belongs to a different conversation.' });
    }
    const profile = normalizeProfile(toUser(userRow)?.profile || parseJson(userRow.profile_json, {}));
    const prefs = await getDb().get('SELECT * FROM user_preferences WHERE user_id=?', userId);
    const timezone = String(req.body?.timeZone || prefs?.timezone || 'UTC').slice(0, 80);
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(new Date());
      if (prefs?.timezone !== timezone) {
        await getDb().run('UPDATE user_preferences SET timezone=?,updated_at=? WHERE user_id=?', timezone, new Date().toISOString(), userId);
      }
    } catch {
      return res.status(400).json({ error: 'Invalid time zone.' });
    }
    let safety = null;
    if (!savedUser) {
      const emotion = analyzeEmotion({ text: message });
      const legacy = legacyEmotion(emotion);
      safety = await assessInput({ userId, conversationId, text: message });
      savedUser = await saveMessage(userId, conversationId, 'user', message, legacy, null, {
        source: 'peraia-web',
        promptVersion: PROMPT_VERSION,
      }, clientMessageId);
      if (prefs?.memory_enabled !== 0) {
        const candidate = extractMemoryCandidate(message);
        if (candidate) await remember(userId, candidate, { sensitive: safety.level === 'high' });
      }
      await upsertEmotion(userId, emotion);
      await createWorkingMemory(userId, conversationId, { text: `Latest user message: ${message}`, confidence: 0.85, importance: 0.55 });
      const signals = extractCompanionSignals({ text: message, now: new Date(), timeZone: timezone });
      await ingestTurn({ userId, text: message, messageId: savedUser.id, signals, timeZone: timezone });
      if (safety.level === 'high') {
        const reply = safeFallback(profile.name || 'there');
        const savedAssistant = await saveMessage(userId, conversationId, 'assistant', reply, 'supportive', 'safety-policy', { source: 'peraia-web' });
        return res.json({
          conversation, userMessageId: String(savedUser.id), safetyReply: reply,
          assistantMessageId: String(savedAssistant.id), assistantMessageTime: savedAssistant.created_at,
        });
      }
    }

    const emotionAnalysis = analyzeEmotion({ text: message });
    const emotion = legacyEmotion(emotionAnalysis);
    if (!safety) safety = await assessInput({ userId, conversationId, text: message });
    if (safety.level === 'high') {
      const previousSafetyReply = await getDb().get(
        "SELECT * FROM messages WHERE user_id=? AND conversation_id=? AND role='assistant' AND provider='safety-policy' AND id>? ORDER BY id ASC LIMIT 1",
        userId, conversationId, savedUser.id,
      );
      const reply = previousSafetyReply?.text || safeFallback(profile.name || 'there');
      const assistant = previousSafetyReply || await saveMessage(userId, conversationId, 'assistant', reply, 'supportive', 'safety-policy', { source: 'peraia-web' });
      return res.json({ conversation, userMessageId: String(savedUser.id), safetyReply: reply, assistantMessageId: String(assistant.id), assistantMessageTime: assistant.created_at });
    }

    const language = detectLanguage(message, profile.language);
    const memoryBundle = prefs?.memory_enabled === 0
      ? { layers: { working: [], preference: [], fact: [], episodic: [], goal: [], pattern: [], semantic: [] }, relevant: [] }
      : await retrieveMemoryLayers(userId, message, { limit: 14 });
    const classification = classifyIntent({ message, emotion, risk: safety.level });
    const intent = classification.intent;
    const responseMode = intentToResponseMode(intent);
    const relationship = await getRelationship(userId);
    const worldState = await buildWorldState(userId, {
      timeZone: timezone, now: new Date(), currentEmotion: emotion,
      currentIntent: intent, currentConversationId: conversationId,
    });
    const companionRetrieved = await retrieveCompanionContext(userId, message, {
      limit: 10, timeZone: timezone, now: new Date(),
    });
    const companionContext = formatCompanionContext(worldState, companionRetrieved);
    const responsePolicy = buildResponsePolicy({ emotion, intent, risk: safety.level, profile, emotionalState: emotionAnalysis });
    const systemPrompt = compilePersonalityPrompt({
      profile,
      memories: memoryBundle.relevant.map(memory => ({
        text: memory.text, type: memory.type, importance: memory.importance, confidence: memory.confidence,
      })),
      recentEmotion: emotion,
      emotionalState: emotionAnalysis,
      language,
      risk: safety.level,
      intent,
      responseMode,
      responsePolicy,
      relationship,
      companionContext,
    });
    const past = await retrieveRelevantPastMessages(userId, conversationId, message, 8);
    const fullPrompt = past.length
      ? systemPrompt + "\n\nRELEVANT EARLIER CONVERSATION (retrieved from this user's own history; use only when relevant):\n" +
        past.map(item => `- ${item.role === 'user' ? 'User' : 'Peraia'}: ${item.text}`).join('\n')
      : systemPrompt;
    const history = await recentMessages(userId, conversationId, 24);
    return res.json({
      conversation,
      userMessageId: String(savedUser.id),
      systemPrompt: fullPrompt,
      messages: history.map(row => ({ role: row.role === 'assistant' ? 'assistant' : 'user', text: row.text })),
      model: MODEL_ID,
      promptVersion: PROMPT_VERSION,
    });
  } catch (error) {
    console.error('Puter chat preparation error:', error);
    return res.status(500).json({ error: 'Unable to prepare your conversation.' });
  }
});

router.post('/complete', async (req, res) => {
  try {
    const userId = Number(req.auth.sub);
    if (!await requireLinkedPuterAccount(userId, res)) return;
    const conversation = await ensureLifetimeConversation(userId);
    const conversationId = Number(req.body?.conversationId);
    const userMessageId = Number(req.body?.userMessageId);
    if (!Number.isInteger(conversationId) || conversationId !== Number(conversation.id) || !Number.isInteger(userMessageId)) {
      return res.status(400).json({ error: 'Invalid conversation or message reference.' });
    }
    const userMessage = await getDb().get(
      "SELECT id,text FROM messages WHERE id=? AND user_id=? AND conversation_id=? AND role='user'",
      userMessageId, userId, conversationId,
    );
    if (!userMessage) return res.status(404).json({ error: 'User message not found.' });
    const reply = String(req.body?.reply || '').trim();
    if (!reply || reply.length > 20000) return res.status(400).json({ error: 'The assistant response is empty or too long.' });

    const already = await getDb().get(
      "SELECT id,text,created_at FROM messages WHERE user_id=? AND conversation_id=? AND role='assistant' AND json_extract(metadata_json,'$.replyToMessageId')=? LIMIT 1",
      userId, conversationId, String(userMessageId),
    ).catch(() => null);
    if (already) return res.json({ assistantMessage: { id: String(already.id), text: already.text, time: already.created_at }, duplicate: true });

    const user = await findUserById(userId);
    const profile = normalizeProfile(toUser(user)?.profile || parseJson(user.profile_json, {}));
    const messageEmotion = analyzeEmotion({ text: userMessage.text });
    const emotion = legacyEmotion(messageEmotion);
    const safety = await assessOutput({ userId, conversationId, text: reply, risk: 'low' });
    const finalReply = safety.safe ? reply : safeFallback(profile.name || 'there');
    const requestedModel = String(req.body?.model || MODEL_ID).trim().slice(0, 160);
    const modelId = /^google\/(?:gemini|gemma)-[a-z0-9.:-]+$/i.test(requestedModel)
      ? requestedModel
      : MODEL_ID;
    const assistant = await saveMessage(userId, conversationId, 'assistant', finalReply, emotion, modelId, {
      source: 'puter-browser',
      model: modelId,
      promptVersion: PROMPT_VERSION,
      replyToMessageId: String(userMessageId),
    });
    await updateRelationship(userId, inferRelationshipSignals({
      intent: classifyIntent({ message: userMessage.text, emotion }).intent,
      emotion, message: userMessage.text, responsePolicy: {},
    }));
    await recordAssistantCommitments(userId, finalReply, assistant.id);

    const consent = await getDb().get('SELECT training_consent FROM user_preferences WHERE user_id=?', userId);
    if (consent?.training_consent === 1) {
      await getDb().run(
        `INSERT INTO training_records(user_id,conversation_id,user_message_id,assistant_message_id,user_text,assistant_text,model,prompt_version,consent_version,created_at)
         VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(assistant_message_id) DO NOTHING`,
        userId, conversationId, userMessageId, assistant.id, userMessage.text, finalReply,
        modelId, PROMPT_VERSION, 'explicit-opt-in-v1', new Date().toISOString(),
      );
    }
    return res.json({
      assistantMessage: { id: String(assistant.id), text: finalReply, time: assistant.created_at },
      model: modelId,
    });
  } catch (error) {
    console.error('Puter chat completion error:', error);
    return res.status(500).json({ error: 'Unable to save the assistant response.' });
  }
});

module.exports = router;
