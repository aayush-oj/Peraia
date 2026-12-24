const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { getDb } = require('../services/db');

router.use(requireAuth);

router.get('/consent', async (req, res) => {
  const userId = Number(req.auth.sub);
  const row = await getDb().get('SELECT training_consent FROM user_preferences WHERE user_id=?', userId);
  res.json({ enabled: row?.training_consent === 1 });
});

router.put('/consent', async (req, res) => {
  const userId = Number(req.auth.sub);
  if (typeof req.body?.enabled !== 'boolean') return res.status(400).json({ error: 'enabled must be a boolean.' });
  const now = new Date().toISOString();
  await getDb().run(
    'UPDATE user_preferences SET training_consent=?,updated_at=? WHERE user_id=?',
    req.body.enabled ? 1 : 0, now, userId,
  );
  if (!req.body.enabled) {
    // Opt-out also removes the separate training copy; the private conversation history remains intact.
    await getDb().run('DELETE FROM training_records WHERE user_id=?', userId);
  }
  res.json({ enabled: req.body.enabled });
});

router.get('/export', async (req, res) => {
  const userId = Number(req.auth.sub);
  const records = await getDb().all(
    'SELECT user_text,assistant_text,model,created_at FROM training_records WHERE user_id=? ORDER BY id ASC',
    userId,
  );
  const lines = records.map(row => JSON.stringify({
    messages: [
      { role: 'user', content: row.user_text },
      { role: 'assistant', content: row.assistant_text },
    ],
    metadata: { model: row.model, createdAt: row.created_at },
  }));
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="peraia-training-export.jsonl"');
  res.send(lines.join('\n'));
});

module.exports = router;
