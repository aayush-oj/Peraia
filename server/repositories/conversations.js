const { getDb } = require('../services/db');

async function createConversation(userId, title = 'New chat') {
  const now = new Date().toISOString();
  const safeTitle = String(title || 'New chat').slice(0, 80);
  const result = await getDb().run(
    'INSERT INTO conversations(user_id,title,created_at,updated_at) VALUES(?,?,?,?)',
    userId, safeTitle, now, now,
  );
  return { id: result.lastID, title: safeTitle, createdAt: now, updatedAt: now };
}

async function findConversation(userId, id) {
  return getDb().get('SELECT * FROM conversations WHERE id=? AND user_id=?', Number(id), userId);
}

async function listConversations(userId) {
  return getDb().all(
    'SELECT id,title,created_at,updated_at FROM conversations WHERE user_id=? ORDER BY updated_at DESC',
    userId,
  );
}

async function updateConversationTimestamp(userId, id, timestamp) {
  await getDb().run('UPDATE conversations SET updated_at=? WHERE id=? AND user_id=?', timestamp, id, userId);
}

async function listMessages(userId, conversationId) {
  return getDb().all(
    'SELECT id,role,text,created_at,emotion,provider,client_message_id FROM messages WHERE conversation_id=? AND user_id=? ORDER BY created_at ASC',
    conversationId, userId,
  );
}

async function recentMessages(userId, conversationId, limit = 24) {
  const rows = await getDb().all(
    'SELECT role,text FROM messages WHERE conversation_id=? AND user_id=? ORDER BY id DESC LIMIT ?',
    conversationId, userId, limit,
  );
  return rows.reverse();
}

module.exports = {
  createConversation,
  findConversation,
  listConversations,
  updateConversationTimestamp,
  listMessages,
  recentMessages,
};
