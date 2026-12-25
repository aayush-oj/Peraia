const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { findConversation, listMessages } = require('../repositories/conversations');
const { ensureLifetimeConversation } = require('../repositories/lifetimeConversation');
const { getDb } = require('../services/db');

router.use(requireAuth);

router.get('/', async (req, res) => {
  const conversation = await ensureLifetimeConversation(Number(req.auth.sub));
  res.json({ conversations: [conversation] });
});

router.post('/', async (req, res) => {
  // Peraia is intentionally one continuous conversation per account.
  const conversation = await ensureLifetimeConversation(Number(req.auth.sub));
  res.status(200).json({ conversation });
});

router.get('/:id/messages', async (req, res) => {
  const conversationId = Number(req.params.id);
  const userId = Number(req.auth.sub);
  if (!Number.isInteger(conversationId)) return res.status(400).json({ error: 'Invalid conversation ID.' });
  const lifetime = await ensureLifetimeConversation(userId);
  if (Number(lifetime.id) !== conversationId || !await findConversation(userId, conversationId)) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  const rows = await listMessages(userId, conversationId);
  res.json({ messages: rows.map(row => ({
    id: String(row.id),
    role: row.role === 'assistant' ? 'peraia' : 'user',
    text: row.text,
    time: row.created_at,
    emotion: row.emotion,
    provider: row.provider || undefined,
    clientMessageId: row.client_message_id || undefined,
  })) });
});

router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const uid = Number(req.auth.sub);
  const lifetime = await ensureLifetimeConversation(uid);
  if (!Number.isInteger(id) || Number(lifetime.id) !== id) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  await getDb().run('DELETE FROM conversations WHERE id=? AND user_id=?', id, uid);
  res.json({ deleted: true });
});

module.exports = router;
