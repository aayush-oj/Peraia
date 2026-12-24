const { getDb } = require('../services/db');
const { parseJson } = require('../lib/json');
const { keywordsFrom, extractMemoryCandidate } = require('../services/praya');
const { decideMemory, mergeMemoryScores } = require('./intelligence');
const { buildEmbedding, parseEmbedding, cosineSimilarity } = require('./semantic');

const MEMORY_TYPES = new Set(['working', 'preference', 'fact', 'episodic', 'goal', 'pattern']);
const DEFAULT_LIMITS = {
  working: 8,
  preference: 20,
  fact: 30,
  episodic: 30,
  goal: 15,
  pattern: 20,
};

function clamp(value, min = 0, max = 1) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : min;
}

function normalizeType(type, fallback = 'episodic') {
  const value = String(type || '').toLowerCase();
  return MEMORY_TYPES.has(value) ? value : fallback;
}

function classifyCandidate(candidate) {
  if (!candidate) return null;
  const source = String(candidate.type || '').toLowerCase();
  const type = source === 'preference'
    ? 'preference'
    : source === 'goal'
      ? 'goal'
      : source === 'dislike'
        ? 'preference'
        : source === 'life_event'
          ? 'episodic'
          : 'fact';
  const importance = type === 'episodic' ? 0.7 : type === 'goal' ? 0.8 : type === 'preference' ? 0.65 : 0.55;
  return {
    type,
    text: String(candidate.text || '').trim(),
    keywords: Array.isArray(candidate.keywords) ? candidate.keywords.slice(0, 24) : keywordsFrom(candidate.text || ''),
    confidence: clamp(candidate.confidence, 0, 1),
    importance,
    source: 'conversation',
  };
}

async function recordMemoryEvent({ userId, memoryId = null, eventType, payload = {} }) {
  await getDb().run(
    'INSERT INTO memory_events(memory_id,user_id,event_type,payload_json,created_at) VALUES(?,?,?,?,?)',
    memoryId,
    userId,
    eventType,
    JSON.stringify(payload),
    new Date().toISOString(),
  );
}

async function rememberCandidate(userId, rawCandidate, context = {}) {
  const candidate = classifyCandidate(rawCandidate);
  if (!candidate?.text) return null;

  const decision = decideMemory(candidate, context);
  if (!decision.remember) {
    await recordMemoryEvent({ userId, memoryId: null, eventType: 'rejected', payload: { text: candidate.text, reason: decision.reason, type: decision.type || null } });
    return null;
  }

  const planned = { ...candidate, ...decision };
  const db = getDb();
  const now = new Date().toISOString();
  const existing = await db.get(
    'SELECT * FROM memories WHERE user_id=? AND lower(text)=lower(?) AND is_active=1 LIMIT 1',
    userId,
    candidate.text,
  );

  if (existing) {
    const merged = mergeMemoryScores(existing, planned);
    await db.run(
      'UPDATE memories SET type=?, confidence=?, importance=?, expires_at=?, updated_at=?, last_referenced_at=?, embedding_json=?, embedding_version=1 WHERE id=?',
      merged.type || existing.type,
      merged.confidence,
      merged.importance,
      merged.expiresAt || existing.expires_at || null,
      now,
      now,
      now,
      JSON.stringify(buildEmbedding(existing.text || candidate.text)),
      existing.id,
    );
    await recordMemoryEvent({ userId, memoryId: existing.id, eventType: 'referenced', payload: { source: candidate.source, decision: planned.reason } });
    return existing.id;
  }

  const result = await db.run(
    `INSERT INTO memories
      (user_id,type,text,keywords_json,confidence,importance,source,expires_at,is_active,created_at,updated_at,last_referenced_at,embedding_json,embedding_version)
     VALUES(?,?,?,?,?,?,?,?,1,?,?,?,?,1)`,
    userId,
    planned.type,
    planned.text,
    JSON.stringify(candidate.keywords),
    clamp(planned.confidence),
    clamp(planned.importance),
    candidate.source,
    planned.expiresAt || null,
    now,
    now,
    now,
    JSON.stringify(buildEmbedding(planned.text)),
  );

  await recordMemoryEvent({ userId, memoryId: result.lastID, eventType: 'created', payload: { type: planned.type, confidence: planned.confidence, importance: planned.importance, reason: planned.reason, expiresAt: planned.expiresAt || null } });
  return result.lastID;
}

async function createWorkingMemory(userId, conversationId, data) {
  const text = String(data?.text || '').trim();
  if (!text) return null;
  const db = getDb();
  const now = new Date().toISOString();
  await db.run(
    `UPDATE memories SET is_active=0, updated_at=?
     WHERE user_id=? AND type='working' AND is_active=1 AND id NOT IN
       (SELECT id FROM memories WHERE user_id=? AND type='working' AND is_active=1 ORDER BY created_at DESC LIMIT ?)`,
    now, userId, userId, DEFAULT_LIMITS.working,
  );
  const result = await db.run(
    `INSERT INTO memories(user_id,type,text,keywords_json,confidence,importance,source,expires_at,is_active,created_at,updated_at,last_referenced_at,embedding_json,embedding_version)
     VALUES(?,?,?,?,?,?,?,?,1,?,?,?,?,1)`,
    userId,
    'working',
    text,
    JSON.stringify(keywordsFrom(text)),
    clamp(data?.confidence ?? 0.6),
    clamp(data?.importance ?? 0.5),
    'conversation_state',
    data?.expiresAt || null,
    now,
    now,
    now,
    JSON.stringify(buildEmbedding(text)),
  );
  await recordMemoryEvent({ userId, memoryId: result.lastID, eventType: 'working_created', payload: { conversationId } });
  return result.lastID;
}

function lexicalScore(memory, queryWords, nowMs) {
  const keywords = parseJson(memory.keywords_json, []);
  const overlap = keywords.reduce((score, word) => score + (queryWords.has(String(word).toLowerCase()) ? 1 : 0), 0);
  const recencyDays = Math.max(0, (nowMs - new Date(memory.updated_at || memory.created_at).getTime()) / 86400000);
  const recency = 1 / (1 + recencyDays / 30);
  const importance = clamp(memory.importance, 0, 1);
  const confidence = clamp(memory.confidence, 0, 1);
  const typeBoost = memory.type === 'preference' || memory.type === 'goal' ? 0.4 : memory.type === 'fact' ? 0.25 : 0.1;
  return overlap * 3 + recency + importance * 1.5 + confidence + typeBoost;
}

function combinedMemoryScore(memory, query, queryWords, nowMs) {
  const lexical = lexicalScore(memory, queryWords, nowMs);
  const stored = parseEmbedding(memory.embedding_json);
  const embedding = stored.length ? stored : buildEmbedding(memory.text);
  const semantic = cosineSimilarity(buildEmbedding(query), embedding);
  // Lexical relevance remains important, while semantic similarity makes paraphrased queries useful.
  return {
    lexicalScore: lexical,
    semanticScore: semantic,
    score: lexical + semantic * 5,
  };
}

async function retrieveLayer(userId, type, query, queryWords, limit, nowMs) {
  const rows = await getDb().all(
    `SELECT * FROM memories WHERE user_id=? AND type=? AND is_active=1
     AND (expires_at IS NULL OR expires_at > ?)
     ORDER BY updated_at DESC LIMIT ?`,
    userId,
    type,
    new Date(nowMs).toISOString(),
    Math.max(limit * 4, 20),
  );

  const updates = [];
  const scored = rows.map((memory) => {
    const score = combinedMemoryScore(memory, query, queryWords, nowMs);
    if (!parseEmbedding(memory.embedding_json).length) {
      updates.push(getDb().run(
        'UPDATE memories SET embedding_json=?, embedding_version=1 WHERE id=?',
        JSON.stringify(buildEmbedding(memory.text)),
        memory.id,
      ));
    }
    return { ...memory, ...score };
  });
  if (updates.length) await Promise.all(updates);
  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

async function retrieveMemoryLayers(userId, query, options = {}) {
  const limits = { ...DEFAULT_LIMITS, ...(options.limits || {}) };
  const normalizedQuery = String(query || '').trim();
  const queryWords = new Set(keywordsFrom(normalizedQuery).map((word) => word.toLowerCase()));
  const nowMs = Date.now();
  const types = ['working', 'preference', 'fact', 'episodic', 'goal', 'pattern'];
  const layers = {};
  for (const type of types) layers[type] = await retrieveLayer(userId, type, normalizedQuery, queryWords, limits[type], nowMs);

  const merged = types.flatMap((type) => layers[type]).sort((a, b) => b.score - a.score);
  const unique = [];
  const seen = new Set();
  for (const memory of merged) {
    const key = `${memory.type}:${memory.text.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(memory);
    }
  }

  for (const memory of unique.slice(0, options.touchLimit || 12)) {
    await getDb().run('UPDATE memories SET last_referenced_at=? WHERE id=?', new Date().toISOString(), memory.id);
  }

  return { layers, relevant: unique.slice(0, options.limit || 12) };
}

async function forgetMemory(userId, memoryId) {
  const memory = await getDb().get('SELECT * FROM memories WHERE id=? AND user_id=? AND is_active=1', memoryId, userId);
  if (!memory) return false;
  const now = new Date().toISOString();
  await getDb().run('UPDATE memories SET is_active=0, updated_at=? WHERE id=? AND user_id=?', now, memoryId, userId);
  await recordMemoryEvent({ userId, memoryId, eventType: 'forgotten', payload: { previousType: memory.type } });
  return true;
}

async function promoteMemory(userId, memoryId, type, importance) {
  const normalizedType = normalizeType(type);
  const memory = await getDb().get('SELECT * FROM memories WHERE id=? AND user_id=? AND is_active=1', memoryId, userId);
  if (!memory) return null;
  const now = new Date().toISOString();
  await getDb().run(
    'UPDATE memories SET type=?, importance=?, updated_at=? WHERE id=? AND user_id=?',
    normalizedType,
    clamp(importance ?? memory.importance, 0, 1),
    now,
    memoryId,
    userId,
  );
  await recordMemoryEvent({ userId, memoryId, eventType: 'promoted', payload: { type: normalizedType } });
  return getDb().get('SELECT * FROM memories WHERE id=?', memoryId);
}

function extractCandidatesFromConversation(messages) {
  return messages.map((message) => ({ role: message.role, candidate: extractMemoryCandidate(message.text || message.content || '') }))
    .filter((item) => item.candidate)
    .map((item) => ({ ...classifyCandidate(item.candidate), source: 'conversation_batch' }));
}

module.exports = {
  MEMORY_TYPES,
  decideMemory,
  classifyCandidate,
  rememberCandidate,
  createWorkingMemory,
  retrieveMemoryLayers,
  forgetMemory,
  promoteMemory,
  extractCandidatesFromConversation,
  recordMemoryEvent,
};
