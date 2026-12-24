const { getDb } = require('../services/db');

async function saveMessage(userId, conversationId, role, text, emotion='neutral', provider=null, metadata={}, clientMessageId=null) {
  const db = getDb(); const now = new Date().toISOString();
  if (clientMessageId) {
    const existing = await db.get('SELECT * FROM messages WHERE user_id=? AND client_message_id=?', userId, clientMessageId);
    if (existing) return existing;
  }
  const result = await db.run(`INSERT INTO messages(user_id,conversation_id,role,text,emotion,provider,client_message_id,metadata_json,created_at) VALUES(?,?,?,?,?,?,?,?,?)`,
    userId, conversationId, role, String(text).slice(0,20000), emotion, provider, clientMessageId, JSON.stringify(metadata||{}), now);
  return db.get('SELECT * FROM messages WHERE id=?', result.lastID);
}

async function findByClientMessageId(userId, clientMessageId) {
  return clientMessageId ? getDb().get('SELECT * FROM messages WHERE user_id=? AND client_message_id=?', userId, clientMessageId) : null;
}
module.exports = { saveMessage, findByClientMessageId };
