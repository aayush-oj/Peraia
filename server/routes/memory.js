const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { listMemories, forgetMemory, promoteMemory } = require('../repositories/memory');

router.use(requireAuth);

router.get('/', async (req, res) => {
  const rows = await listMemories(Number(req.auth.sub));
  res.json({ memories: rows.map((row) => ({
    id: String(row.id),
    type: row.type,
    text: row.text,
    confidence: row.confidence,
    importance: row.importance,
    source: row.source,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  })) });
});

router.delete('/:id', async (req, res) => {
  const ok = await forgetMemory(Number(req.auth.sub), Number(req.params.id));
  if (!ok) return res.status(404).json({ error: 'Memory not found.' });
  return res.json({ forgotten: true });
});

router.patch('/:id', async (req, res) => {
  const memory = await promoteMemory(
    Number(req.auth.sub),
    Number(req.params.id),
    req.body?.type,
    req.body?.importance,
  );
  if (!memory) return res.status(404).json({ error: 'Memory not found.' });
  return res.json({ memory: {
    id: String(memory.id),
    type: memory.type,
    text: memory.text,
    confidence: memory.confidence,
    importance: memory.importance,
    source: memory.source,
    expiresAt: memory.expires_at,
    updatedAt: memory.updated_at,
  } });
});

module.exports = router;
