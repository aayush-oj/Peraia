const { getDb } = require('../services/db');
const { parseJson } = require('../lib/json');
const { retrieveMemoryLayers, rememberCandidate, forgetMemory, promoteMemory } = require('../memory/engine');

async function searchMemories(userId, query, limit = 6) {
  const result = await retrieveMemoryLayers(userId, query, { limit });
  return result.relevant;
}

async function remember(userId, candidate, context = {}) {
  return rememberCandidate(userId, candidate, context);
}

async function listMemories(userId, limit = 100) {
  return getDb().all(
    'SELECT id,type,text,confidence,importance,source,expires_at,is_active,created_at,updated_at,last_referenced_at FROM memories WHERE user_id=? AND is_active=1 ORDER BY updated_at DESC LIMIT ?',
    userId, limit,
  );
}

module.exports = { searchMemories, remember, listMemories, forgetMemory, promoteMemory };
