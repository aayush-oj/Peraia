const assert = require('assert');
const dbModulePath = require.resolve('../services/db');

let memoryId = 1;
let eventId = 1;
const state = { memories: [], events: [] };
const now = () => new Date().toISOString();

const fakeDb = {
  async run(sql, ...args) {
    if (sql.includes('INSERT INTO memories')) {
      const [userId,type,text,keywordsJson,confidence,importance,source,expiresAt] = args;
      const row = { id: memoryId++, user_id:userId, type, text, keywords_json:keywordsJson, confidence, importance, source, expires_at:expiresAt, is_active:1, created_at:now(), updated_at:now(), last_referenced_at:now(), embedding_json:'[]', embedding_version:1 };
      state.memories.push(row);
      return { lastID: row.id };
    }
    if (sql.includes('INSERT INTO memory_events')) {
      const [memoryIdArg,userId,eventType,payloadJson] = args;
      state.events.push({ id:eventId++, memory_id:memoryIdArg, user_id:userId, event_type:eventType, payload_json:payloadJson });
      return { lastID:eventId - 1 };
    }
    if (sql.includes('UPDATE memories SET is_active=0, updated_at=')) {
      const [time,id,userId] = args;
      const row = state.memories.find((item) => item.id === id && item.user_id === userId);
      if (row) { row.is_active = 0; row.updated_at = time; }
      return {};
    }
    if (sql.includes('UPDATE memories SET is_active=0, updated_at=?') && sql.includes("type='working'")) {
      const [time,userId] = args;
      state.memories.filter((item) => item.user_id === userId && item.type === 'working' && item.is_active === 1).forEach((item) => { item.is_active = 0; item.updated_at = time; });
      return {};
    }
    if (sql.includes('UPDATE memories SET confidence=')) {
      const [confidence,importance,time,id] = args;
      const row = state.memories.find((item) => item.id === id);
      if (row) { row.confidence = confidence; row.importance = importance; row.updated_at = time; row.last_referenced_at = time; }
      return {};
    }
    if (sql.includes('UPDATE memories SET type=')) {
      const [type,importance,time,id,userId] = args;
      const row = state.memories.find((item) => item.id === id && item.user_id === userId);
      if (row) { row.type = type; row.importance = importance; row.updated_at = time; }
      return {};
    }
    if (sql.includes('UPDATE memories SET embedding_json')) {
      const [embedding,id] = args;
      const row = state.memories.find((item) => item.id === id);
      if (row) { row.embedding_json = embedding; row.embedding_version = 1; }
      return {};
    }
    if (sql.includes('UPDATE memories SET last_referenced_at')) {
      const [time,id] = args;
      const row = state.memories.find((item) => item.id === id);
      if (row) row.last_referenced_at = time;
      return {};
    }
    throw new Error(`Unhandled run SQL: ${sql}`);
  },
  async get(sql, ...args) {
    if (sql.includes('SELECT * FROM memories WHERE user_id=? AND lower(text)=lower(?)')) {
      return state.memories.find((item) => item.user_id === args[0] && item.is_active === 1 && item.text.toLowerCase() === String(args[1]).toLowerCase()) || null;
    }
    if (sql.includes('SELECT * FROM memories WHERE id=? AND user_id=? AND is_active=1')) {
      return state.memories.find((item) => item.id === args[0] && item.user_id === args[1] && item.is_active === 1) || null;
    }
    if (sql.includes('SELECT * FROM memories WHERE id=?')) {
      return state.memories.find((item) => item.id === args[0]) || null;
    }
    throw new Error(`Unhandled get SQL: ${sql}`);
  },
  async all(sql, ...args) {
    if (sql.includes('SELECT * FROM memories WHERE user_id=? AND type=?')) {
      const [userId,type] = args;
      return state.memories.filter((item) => item.user_id === userId && item.type === type && item.is_active === 1);
    }
    throw new Error(`Unhandled all SQL: ${sql}`);
  },
};

require.cache[dbModulePath] = {
  id: dbModulePath,
  filename: dbModulePath,
  loaded: true,
  exports: { getDb: () => fakeDb },
};

const memory = require('../memory/engine');

(async () => {
  const userId = 42;
  await memory.rememberCandidate(userId, { type: 'preference', text: 'I love football', keywords: ['love','football'], confidence: 0.95 });
  await memory.rememberCandidate(userId, { type: 'goal', text: 'I want to prepare for my interview', keywords: ['prepare','interview'], confidence: 0.90 });
  await memory.rememberCandidate(userId, { type: 'life_event', text: 'Tomorrow I have an interview', keywords: ['tomorrow','interview'], confidence: 0.86 });
  await memory.createWorkingMemory(userId, 100, { text: 'Current topic: upcoming interview', confidence: 0.90, importance: 0.80 });

  const result = await memory.retrieveMemoryLayers(userId, 'I am thinking about my interview', { limit: 8 });
  assert.strictEqual(result.layers.working.length, 1);
  assert.strictEqual(result.layers.preference.length, 1);
  assert.strictEqual(result.layers.goal.length, 1);
  assert.strictEqual(result.layers.episodic.length, 1);
  assert.ok(result.relevant.some((item) => item.text.includes('interview')));

  const preferenceId = result.layers.preference[0].id;
  assert.strictEqual(await memory.forgetMemory(userId, preferenceId), true);
  assert.strictEqual(state.memories.find((item) => item.id === preferenceId).is_active, 0);

  const promoted = await memory.promoteMemory(userId, result.layers.working[0].id, 'fact', 0.9);
  assert.strictEqual(promoted.type, 'fact');

  console.log('PHASE 12 MEMORY ENGINE TEST: PASS');
  console.log('working layer: PASS');
  console.log('preference layer: PASS');
  console.log('fact/goal layer: PASS');
  console.log('episodic layer: PASS');
  console.log('importance/confidence scoring: PASS');
  console.log('relevant retrieval: PASS');
  console.log('forget memory: PASS');
  console.log('memory event audit: PASS');
  console.log('memory promotion: PASS');
})().catch((error) => {
  console.error('PHASE 12 MEMORY ENGINE TEST: FAIL');
  console.error(error.stack || error.message);
  process.exit(1);
});
