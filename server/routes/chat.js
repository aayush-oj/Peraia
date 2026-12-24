const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const config = require('../config');
const { findUserById } = require('../lib/users');
const { parseJson } = require('../lib/json');
const { createConversation, findConversation, recentMessages } = require('../repositories/conversations');
const { saveMessage } = require('../repositories/messages');
const { searchMemories, remember } = require('../repositories/memory');
const { createWorkingMemory } = require('../memory/engine');
const { extractCompanionSignals } = require('../companion/extractor');
const { ingestTurn, buildWorldState, retrieveCompanionContext, formatCompanionContext, recordAssistantCommitments } = require('../companion/brain');
const { upsertEmotion } = require('../repositories/emotion');
const { generateWithFailover } = require('../services/providers');
const { buildResponsePolicy, compilePersonalityPrompt } = require('../personality/config');
const { classifyRequest } = require('../services/router');
const { classifyIntent, intentToResponseMode } = require('../intent/engine');
const { detectRisk, detectLanguage, extractMemoryCandidate, buildSystemPrompt, fallbackReply, normalizeProfile } = require('../services/praya');
const { analyzeEmotion, legacyEmotion } = require('../emotion/engine');
const { createMessage, createContext } = require('../contracts/praya');
const { getDb } = require('../services/db');
const { getRelationship } = require('../repositories/relationship');
const { learnRelationship } = require('../relationship/engine');
const { assessInput, assessOutput, safeFallback } = require('../services/safety');
const { compactResponse } = require('../policy/response');
const { runToolRequest } = require('../agent/controller');

function commandRequest(message, clientTimeZone = 'UTC') {
  const text = String(message || '').trim();
  const exactNepaliMessage = text.match(/^malai\s+thakai\s+(\d+)\s*(seconds?|secs?|minutes?|minuts?|mins?|hours?|hrs?)\s+paxe\s+message\s+send\s+gara\s+hai\s+(.+)$/i);
  if (exactNepaliMessage) {
    const amount = Number(exactNepaliMessage[1]);
    const unit = exactNepaliMessage[2].toLowerCase();
    const multiplier = unit.startsWith('hour') || unit.startsWith('hr') ? 3600000 : unit.startsWith('minute') || unit.startsWith('min') ? 60000 : 1000;
    return { name:'create_reminder', arguments:{ message:exactNepaliMessage[3].trim(), scheduledFor:new Date(Date.now() + amount * multiplier).toISOString() } };
  }
  const nepaliRelativeReminder = text.match(/^(\d+)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\s+ko\s+reminder\s+set\s+gara(?:\s+tha)?\s+(.+?)(?:\s+vannayra)?$/i);
  if (nepaliRelativeReminder) {
    const amount = Number(nepaliRelativeReminder[1]);
    const unit = nepaliRelativeReminder[2].toLowerCase();
    const multiplier = unit.startsWith('hour') || unit.startsWith('hr') ? 3600000 : unit.startsWith('minute') || unit.startsWith('min') ? 60000 : 1000;
    return { name:'create_reminder', arguments:{ message:nepaliRelativeReminder[3].trim(), scheduledFor:new Date(Date.now() + amount * multiplier).toISOString() } };
  }
  const romanizedReminder = text.match(/(?:reminder|remind)[\s\S]*?(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*(?:ma|at|baje)\s+(.+)$/i);
  if (romanizedReminder) {
    const scheduledFor = parseClockTime(romanizedReminder[1], clientTimeZone);
    if (scheduledFor) return { name:'create_reminder', arguments:{ message:romanizedReminder[2].trim(), scheduledFor:scheduledFor.toISOString() } };
  }
  const clockMessage = text.match(/^(?:send|text|message)\s+(?:me\s+)?(?:a\s+)?message\s+(?:at|on)\s+(.+?)\s+(?:to|saying|that says)\s+(.+)$/i);
  if (clockMessage) {
    const scheduledFor = parseClockTime(clockMessage[1], clientTimeZone);
    if (scheduledFor) return { name:'create_reminder', arguments:{ message:clockMessage[2].trim(), scheduledFor:scheduledFor.toISOString() } };
  }
  const scheduledMessage = text.match(/^(?:send|text|message)\s+(?:me\s+)?(?:a\s+message\s+)?(?:after|in)\s+(\d+)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\s*(?:to\s+)?(.+)$/i)
    || (/(?:send|text|message)/i.test(text) && text.match(/(?:after|pachi|paxe)\s+(\d+)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\s*(?:to\s+)?(.+)$/i));
  if (scheduledMessage) {
    const amount = Number(scheduledMessage[1]);
    const unit = scheduledMessage[2].toLowerCase();
    const multiplier = unit.startsWith('hour') || unit.startsWith('hr') ? 3600000 : unit.startsWith('minute') || unit.startsWith('min') ? 60000 : 1000;
    return { name:'create_reminder', arguments:{ message:scheduledMessage[3].trim(), scheduledFor:new Date(Date.now() + amount * multiplier).toISOString() } };
  }
  const relativeReminder = text.match(/^(?:remind me|set a reminder)\s+after\s+(\d+)\s*(seconds?|minutes?|hours?)\s+(?:to\s+)?(.+?)(?:\s+and\s+after\s+\d+\s*(?:seconds?|minutes?)\s+send me a message.*)?$/i);
  if (relativeReminder) {
    const amount = Number(relativeReminder[1]);
    const unit = relativeReminder[2].toLowerCase();
    const multiplier = unit.startsWith('hour') ? 3600000 : unit.startsWith('minute') ? 60000 : 1000;
    return { name:'create_reminder', arguments:{ message:relativeReminder[3].trim(), scheduledFor:new Date(Date.now() + amount * multiplier).toISOString() } };
  }
  const reminder = text.match(/^(?:remind me|set a reminder|set reminder)\s+(?:to\s+)?(.+?)\s+(?:at|on)\s+(.+)$/i);
  const alarm = text.match(/^(?:set an alarm|alarm me)\s+(?:for\s+)?(.+?)\s+(?:at|on)\s+(.+)$/i);
  const match = reminder || alarm;
  const timer = text.match(/^(?:set|start)\s+(?:a\s+)?timer\s+(?:for\s+)?(\d+)\s*(seconds?|minutes?|hours?)$/i);
  if (timer) {
    const amount = Number(timer[1]);
    const unit = timer[2].toLowerCase();
    const multiplier = unit.startsWith('hour') ? 3600000 : unit.startsWith('minute') ? 60000 : 1000;
    return { name:'create_timer', arguments:{ message:'Timer finished', scheduledFor:new Date(Date.now() + amount * multiplier).toISOString() } };
  }
  if (!match) return null;
  const scheduledFor = new Date(match[2]);
  if (Number.isNaN(scheduledFor.getTime()) || scheduledFor.getTime() <= Date.now()) return null;
  return { name: reminder ? 'create_reminder' : 'create_alarm', arguments: { message:match[1], scheduledFor:scheduledFor.toISOString() } };
}

function parseClockTime(value, timeZone = 'UTC') {
  const input = String(value || '').trim().replace(/\s+/g, ' ');
  const match = input.match(/^(?:today\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s+today)?$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] || 0);
  const meridiem = match[3]?.toLowerCase();
  if (minute > 59 || hour > (meridiem ? 12 : 23) || (meridiem && hour === 0)) return null;
  if (meridiem === 'pm' && hour < 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;
  let parts;
  try {
    parts = zonedParts(new Date(), timeZone, false);
  } catch {
    parts = zonedParts(new Date(), 'UTC', false);
    timeZone = 'UTC';
  }
  let wallClock = Date.UTC(parts.year, parts.month - 1, parts.day, hour, minute, 0, 0);
  let scheduledFor = fromZonedWallClock(wallClock, timeZone);
  if (scheduledFor.getTime() <= Date.now()) {
    wallClock += 86400000;
    scheduledFor = fromZonedWallClock(wallClock, timeZone);
  }
  return scheduledFor;
}

function zonedParts(date, timeZone, includeTime) {
  const options = { timeZone, year:'numeric', month:'numeric', day:'numeric' };
  if (includeTime) Object.assign(options, { hour:'numeric', minute:'numeric', second:'numeric', hour12:false });
  return Object.fromEntries(new Intl.DateTimeFormat('en-US', options).formatToParts(date)
    .filter((part) => part.type !== 'literal')
    .map((part) => [part.type, Number(part.value)]));
}

function fromZonedWallClock(wallClock, timeZone) {
  let utcGuess = wallClock;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const actual = zonedParts(new Date(utcGuess), timeZone, true);
    const actualAsUtc = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, actual.second);
    utcGuess += wallClock - actualAsUtc;
  }
  return new Date(utcGuess);
}

function actionRequest(message) {
  const text = String(message || '').trim();
  const open = text.match(/^open\s+(?:the\s+)?(whatsapp|messages|sms|phone|email|gmail)$/i);
  if (open) {
    const app = open[1].toLowerCase();
    return { name:'open_app', arguments:{ app, url:{ whatsapp:'whatsapp://', messages:'sms:', sms:'sms:', phone:'tel:', email:'mailto:', gmail:'mailto:' }[app] } };
  }
  const send = text.match(/^(?:send|text)\s+(?:a\s+)?message\s+to\s+([^:]+):\s*(.+)$/i);
  if (send) return { name:'send_message', arguments:{ recipient:send[1].trim(), message:send[2].trim() } };
  return null;
}

function actionConfirmation(toolResult) {
  const result = toolResult?.result;
  if (!result) return null;
  if (result.action === 'send_message') {
    return `I prepared this message for ${result.recipient}:\n\n“${result.message}”\n\nI’ll keep it here in Peraia and won’t send it to another app.`;
  }
  if (result.job_type === 'timer' || result.job_type === 'alarm' || result.job_type === 'reminder') {
    const label = result.job_type === 'timer' ? 'Timer' : result.job_type === 'alarm' ? 'Alarm' : 'Reminder';
    return `${label} set for ${new Date(result.scheduled_for).toLocaleString([], { dateStyle:'medium', timeStyle:'short' })}. I’ll send it here in this chat. ⏰`;
  }
  return null;
}

async function getLocalContext(location, message, clientTimeZone, clientNow) {
  const now = new Date();
  const timeZone = typeof clientTimeZone === 'string' && clientTimeZone.length < 80 ? clientTimeZone : 'UTC';
  const context = {
    latitude:location?.latitude,
    longitude:location?.longitude,
    utcNow:now.toISOString(),
    clientNow:typeof clientNow === 'string' ? clientNow : null,
    timeZone,
    localNow:new Intl.DateTimeFormat('en-US', { dateStyle:'full', timeStyle:'long', timeZone }).format(now),
  };
  if (!location || !/\b(weather|temperature|climate|forecast)\b/i.test(message)) return context;
  if (/\b(weather|temperature|climate|forecast)\b/i.test(message)) {
    try {
      const response = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(location.latitude)}&longitude=${encodeURIComponent(location.longitude)}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`);
      if (response.ok) context.weather = await response.json();
    } catch {}
  }
  return context;
}

router.use(requireAuth);

router.post('/', async (req, res) => {
  try {
    const userId = Number(req.auth.sub);
    const user = await findUserById(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const profile = normalizeProfile(req.body?.profile || parseJson(user.profile_json, {}));
    const userPrefs = await getDb().get('SELECT * FROM user_preferences WHERE user_id=?', userId);
    const message = String(req.body?.message || '').trim();
    if (!message) return res.status(400).json({ error: 'A message is required.' });
    const clientMessageId = String(req.body?.clientMessageId || '').trim() || null;
    const location = req.body?.location && Number.isFinite(Number(req.body.location.latitude))
      ? { latitude:Number(req.body.location.latitude), longitude:Number(req.body.location.longitude), accuracy:Number(req.body.location.accuracy || 0) }
      : null;
    const clientTimeZone = String(req.body?.clientTimeZone || 'UTC');
    const clientNow = String(req.body?.clientNow || '');
    const safeTimeZone = clientTimeZone && clientTimeZone.length < 80 ? clientTimeZone : 'UTC';
    if (userPrefs && safeTimeZone !== (userPrefs.timezone || 'UTC')) {
      await getDb().run('UPDATE user_preferences SET timezone=?,updated_at=? WHERE user_id=?', safeTimeZone, new Date().toISOString(), userId);
      userPrefs.timezone = safeTimeZone;
    }

    let conversationId = Number(req.body?.conversationId);
    if (!Number.isInteger(conversationId) || !(await findConversation(userId, conversationId))) {
      conversationId = (await createConversation(userId, message.slice(0, 50))).id;
    }

    const recent = await recentMessages(userId, conversationId, config.maxHistory);
    const emotionAnalysis = analyzeEmotion({ text: message });
    const emotion = legacyEmotion(emotionAnalysis);
    const safetyAssessment = await assessInput({ userId, conversationId, text: message });
    const risk = safetyAssessment.level;
    const language = detectLanguage(message, profile.language);
    const locationContext = await getLocalContext(location, message, clientTimeZone, clientNow);
    let toolResult = null;
    const requestedTool = commandRequest(message, clientTimeZone) || actionRequest(message);
    if (requestedTool) requestedTool.arguments.conversationId = conversationId;
    if (requestedTool) toolResult = await runToolRequest({ userId, conversationId, request:requestedTool, risk, consent:true });

    let savedUserMessage = null;
    if (clientMessageId) {
      savedUserMessage = await require('../repositories/messages').findByClientMessageId(userId, clientMessageId);
    }
    if (!savedUserMessage) {
      savedUserMessage = await saveMessage(userId, conversationId, 'user', message, emotion, null, {}, clientMessageId);
      if (userPrefs?.memory_enabled !== 0) {
        const memoryCandidate = extractMemoryCandidate(message);
        if (memoryCandidate) await remember(userId, memoryCandidate, { sensitive: risk === 'high' });
      }
    }
    await upsertEmotion(userId, emotionAnalysis);

    const referenceNow = Number.isNaN(new Date(clientNow).getTime()) ? new Date() : new Date(clientNow);
    const companionSignals = extractCompanionSignals({ text: message, now: referenceNow, timeZone: clientTimeZone });
    const companionMutation = savedUserMessage
      ? await ingestTurn({ userId, text: message, messageId: savedUserMessage.id, signals: companionSignals, timeZone: clientTimeZone })
      : { events: [], goals: [], intentions: [], beliefs: [], completed: [], thread: null };

    if (risk === 'high') {
      const reply = risk === 'high' ? safeFallback(profile.name || 'there') : fallbackReply({ name: profile.name || 'there', emotion, text: message, risk });
      const savedSafetyMessage = await saveMessage(userId, conversationId, 'assistant', reply, 'supportive', 'safety-policy');
      return res.json({ reply, emotion: 'supportive', userEmotion: emotion, risk, provider: 'safety-policy', conversationId: String(conversationId), userMessageId: savedUserMessage ? String(savedUserMessage.id) : undefined, userMessageTime: savedUserMessage?.created_at || undefined, assistantMessageId: savedSafetyMessage ? String(savedSafetyMessage.id) : undefined, assistantMessageTime: savedSafetyMessage?.created_at || undefined });
    }

    await createWorkingMemory(userId, conversationId, {
      text: `Latest user message: ${message}`,
      confidence: 0.85,
      importance: 0.55,
    });
    const memoryBundle = userPrefs?.memory_enabled === 0 ? { layers:{working:[],preference:[],fact:[],episodic:[],goal:[],pattern:[],semantic:[]}, relevant:[] } : await require('../memory/engine').retrieveMemoryLayers(userId, message, { limit: 12 });
    const memories = memoryBundle.relevant;
    const preliminaryClassification = classifyRequest({
      context: { emotionalState: emotionAnalysis, safety: { risk } },
      message,
    });
    const intentResult = classifyIntent({
      message,
      emotion,
      risk,
      context: { emotionalState: emotionAnalysis, safety: { risk } },
    });
    const intent = intentResult.intent;
    const responseMode = intentToResponseMode(intent);
    const relationship = await getRelationship(userId);
    const worldState = await buildWorldState(userId, {
      timeZone: clientTimeZone,
      now: referenceNow,
      currentEmotion: emotion,
      currentIntent: intent,
      currentConversationId: conversationId,
    });
    const companionRetrieved = await retrieveCompanionContext(userId, message, {
      limit: preliminaryClassification.complex ? 16 : 8,
      timeZone: clientTimeZone,
      now: referenceNow,
    });
    const companionContext = formatCompanionContext(worldState, companionRetrieved);
    const responsePolicy = buildResponsePolicy({ emotion, intent, risk, profile, emotionalState: emotionAnalysis });
    const systemPrompt = compilePersonalityPrompt({
      profile,
      memories: memories.map((memory) => ({ text: memory.text, type: memory.type, importance: memory.importance, confidence: memory.confidence })),
      recentEmotion: emotion,
      emotionalState: emotionAnalysis,
      language,
      risk,
      intent,
      responseMode,
      responsePolicy,
      relationship,
      toolResult,
      location,
      locationContext,
      companionContext,
    });

    const modelMessages = recent.map((row) => createMessage({
      conversationId,
      userId,
      role: row.role,
      content: row.text,
    }));
    const recentAlreadyContainsCurrent = recent.at(-1)?.role === 'user' && recent.at(-1)?.text === message;
    if (!recentAlreadyContainsCurrent) modelMessages.push(createMessage({ conversationId, userId, role: 'user', content: message, emotion }));

    const context = createContext({
      userId,
      conversationId,
      profile,
      messages: modelMessages,
      memories: memoryBundle.layers,
      emotionalState: emotionAnalysis,
      safety: { risk, category: safetyAssessment.category },
      relationship,
      intent,
      responseMode,
      responsePolicy,
      language,
    });

    try {
      const result = await generateWithFailover({ systemPrompt, messages: modelMessages, context, db: getDb() });
      let reply = compactResponse(String(result.reply || '').trim(), responsePolicy.maxChars || 700) || fallbackReply({ name: profile.name || 'there', emotion, text: message, risk });
      const executedActionReply = actionConfirmation(toolResult);
      if (executedActionReply && /\b(can(?:not|'t)|unable|don't have|cannot)\b/i.test(reply)) reply = executedActionReply;
      const outputSafety = await assessOutput({ userId, conversationId, text: reply, risk });
      if (!outputSafety.safe) reply = safeFallback(profile.name || 'there');
      await learnRelationship(userId, { intent, emotion, message, responsePolicy });
      const savedAssistantMessage = await saveMessage(userId, conversationId, 'assistant', reply, emotion, result.provider);
      if (savedAssistantMessage) await recordAssistantCommitments(userId, reply, savedAssistantMessage.id);
      const toolAction = toolResult?.result?.action
        ? { type:toolResult.result.action, ...toolResult.result }
        : toolResult?.result?.job_type
          ? { type:toolResult.result.job_type, scheduledFor:toolResult.result.scheduled_for, message:JSON.parse(toolResult.result.payload_json || '{}').message, conversationId:String(conversationId), jobId:toolResult.result.id }
          : undefined;
      return res.json({ reply, emotion: responsePolicy.tone, userEmotion: emotion, emotionAnalysis, intent, intentConfidence: intentResult.confidence, responseMode, responsePolicy, risk, provider: result.provider, failures: result.failures, action:toolAction, conversationId: String(conversationId), userMessageId: savedUserMessage ? String(savedUserMessage.id) : undefined, userMessageTime: savedUserMessage?.created_at || undefined, assistantMessageId: savedAssistantMessage ? String(savedAssistantMessage.id) : undefined, assistantMessageTime: savedAssistantMessage?.created_at || undefined });
    } catch (error) {
      const reply = risk === 'high' ? safeFallback(profile.name || 'there') : actionConfirmation(toolResult) || fallbackReply({ name: profile.name || 'there', emotion, text: message, risk });
      const savedFallbackMessage = await saveMessage(userId, conversationId, 'assistant', reply, 'supportive', 'local-fallback');
      return res.json({ reply, emotion: responsePolicy.tone, userEmotion: emotion, emotionAnalysis, intent, intentConfidence: intentResult.confidence, responseMode, responsePolicy, risk, provider: 'local-fallback', error: true, failures: error.failures || [], conversationId: String(conversationId), userMessageId: savedUserMessage ? String(savedUserMessage.id) : undefined, userMessageTime: savedUserMessage?.created_at || undefined, assistantMessageId: savedFallbackMessage ? String(savedFallbackMessage.id) : undefined, assistantMessageTime: savedFallbackMessage?.created_at || undefined });
    }
  } catch (error) {
    console.error('Chat error:', error);
    return res.status(500).json({ error: 'Unable to process your message.' });
  }
});

module.exports = router;
