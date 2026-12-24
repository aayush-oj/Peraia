const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { createConversation, findConversation, listConversations, listMessages } = require('../repositories/conversations');

router.use(requireAuth);

router.get('/', async (req, res) => {
  const rows = await listConversations(Number(req.auth.sub));
  res.json({ conversations: rows.map((row) => ({
    id: String(row.id), title: row.title, createdAt: row.created_at, updatedAt: row.updated_at,
  })) });
});

router.post('/', async (req, res) => {
  const conversation = await createConversation(Number(req.auth.sub), req.body?.title || 'New chat');
  res.status(201).json({ conversation: { ...conversation, id: String(conversation.id) } });
});

router.get('/:id/messages', async (req, res) => {
  const conversationId = Number(req.params.id);
  const userId = Number(req.auth.sub);
  if (!Number.isInteger(conversationId)) return res.status(400).json({ error: 'Invalid conversation ID.' });
  if (!await findConversation(userId, conversationId)) return res.status(404).json({ error: 'Conversation not found.' });
  const rows = await listMessages(userId, conversationId);
  res.json({ messages: rows.map((row) => ({
    id: String(row.id),
    role: row.role === 'assistant' ? 'peraia' : 'user',
    text: row.text,
    time: row.created_at,
    emotion: row.emotion,
    provider: row.provider || undefined,
    clientMessageId: row.client_message_id || undefined,
  })) });
});

module.exports = router;

router.delete('/:id', async (req,res)=>{ const id=Number(req.params.id); const uid=Number(req.auth.sub); if(!Number.isInteger(id)||!await findConversation(uid,id)) return res.status(404).json({error:'Conversation not found.'}); await require('../services/db').getDb().run('DELETE FROM conversations WHERE id=? AND user_id=?',id,uid); res.json({deleted:true}); });
