const { getDb } = require('../services/db');
const { createConversation } = require('./conversations');

async function ensureLifetimeConversation(userId) {
  const db = getDb();
  const uid = Number(userId);
  if (!Number.isInteger(uid) || uid <= 0) throw new Error('A valid user ID is required.');

  // Serialize the read/create/merge sequence. Concurrent first requests for one
  // account must not create two canonical lifetime conversations.
  await db.run('BEGIN IMMEDIATE');
  let canonicalId;
  try {
    const mapped = await db.get(
      'SELECT c.* FROM user_lifetime_conversations l JOIN conversations c ON c.id=l.conversation_id WHERE l.user_id=? AND c.user_id=?',
      uid, uid,
    );
    const existing = await db.all(
      'SELECT * FROM conversations WHERE user_id=? ORDER BY created_at ASC, id ASC',
      uid,
    );
    let canonical = mapped || existing[0];
    if (!canonical) canonical = await createConversation(uid, 'Peraia · Lifetime conversation');
    canonicalId = Number(canonical.id);

    const ids = existing.map(row => Number(row.id)).filter(id => id !== canonicalId);
    const now = new Date().toISOString();

    for (const oldId of ids) {
      for (const table of ['messages', 'risk_events', 'agent_events', 'safety_events']) {
        await db.run(
          `UPDATE ${table} SET conversation_id=? WHERE conversation_id=? AND user_id=?`,
          canonicalId, oldId, uid,
        ).catch(error => {
          if (!/no such table|no such column/i.test(error.message)) throw error;
        });
      }
    }

    await db.run(
      'UPDATE conversations SET title=?, updated_at=? WHERE id=? AND user_id=?',
      'Peraia · Lifetime conversation',
      existing.reduce((latest, row) => row.updated_at > latest ? row.updated_at : latest, canonical.updated_at || now),
      canonicalId, uid,
    );
    await db.run(
      'INSERT INTO user_lifetime_conversations(user_id,conversation_id,created_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET conversation_id=excluded.conversation_id',
      uid, canonicalId, now,
    );
    for (const oldId of ids) {
      await db.run('DELETE FROM conversations WHERE id=? AND user_id=?', oldId, uid);
    }

    await db.run('COMMIT');
  } catch (error) {
    await db.run('ROLLBACK');
    throw error;
  }

  const row = await db.get('SELECT * FROM conversations WHERE id=? AND user_id=?', canonicalId, uid);
  return normalize(row);
}

async function findLifetimeConversation(userId) {
  return ensureLifetimeConversation(userId);
}

async function retrieveRelevantPastMessages(userId, conversationId, text, limit = 8) {
  const db = getDb();
  const uid = uidSafe(userId);
  const cid = Number(conversationId);
  if (!Number.isInteger(cid) || cid <= 0) throw new Error('Invalid conversation scope.');

  const terms = [...new Set(String(text || '').toLowerCase().match(/[a-z0-9]{4,}/g) || [])]
    .filter(term => !['that','this','with','from','have','what','when','where','your','about','will','would','could','should'].includes(term))
    .slice(0, 6);
  if (!terms.length) return [];
  const clauses = terms.map(() => 'LOWER(text) LIKE ?').join(' OR ');
  const rows = await db.all(
    `SELECT id,role,text,created_at FROM messages
     WHERE user_id=? AND conversation_id=? AND id NOT IN (
       SELECT id FROM messages WHERE user_id=? AND conversation_id=? ORDER BY id DESC LIMIT 12
     ) AND (${clauses})
     ORDER BY id DESC LIMIT ?`,
    uid, cid, uid, cid,
    ...terms.map(term => `%${term}%`), Math.max(1, Math.min(12, Number(limit) || 8)),
  );
  return rows.reverse().map(row => ({
    role: row.role === 'assistant' ? 'assistant' : 'user',
    text: String(row.text || '').slice(0, 900),
    createdAt: row.created_at,
  }));
}

function uidSafe(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new Error('Invalid user scope.');
  return id;
}

function normalize(row) {
  return row ? {
    id: String(row.id),
    title: row.title || 'Peraia · Lifetime conversation',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  } : null;
}

module.exports = { ensureLifetimeConversation, findLifetimeConversation, retrieveRelevantPastMessages };
