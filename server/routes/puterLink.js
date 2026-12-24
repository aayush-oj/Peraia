const router = require('express').Router();
const crypto = require('node:crypto');
const { requireAuth } = require('../middleware/auth');
const { getDb } = require('../services/db');

router.use(requireAuth);

function hashPuterId(value) {
  const id = String(value || '').trim();
  if (id.length < 8 || id.length > 256) throw new Error('A valid Puter account identifier is required.');
  return crypto.createHash('sha256').update(id).digest('hex');
}

router.post('/verify', async (req, res) => {
  try {
    const userId = Number(req.auth.sub);
    const hash = hashPuterId(req.body?.uuid);
    const row = await getDb().get('SELECT puter_user_hash FROM puter_user_links WHERE user_id=?', userId);
    res.json({ linked: Boolean(row && row.puter_user_hash === hash), hasLink: Boolean(row) });
  } catch (error) {
    res.status(400).json({ error: error.message || 'Unable to verify the Puter account.' });
  }
});

router.put('/', async (req, res) => {
  try {
    const userId = Number(req.auth.sub);
    const hash = hashPuterId(req.body?.uuid);
    const displayName = String(req.body?.username || '').slice(0, 80);
    const now = new Date().toISOString();
    await getDb().run(
      `INSERT INTO puter_user_links(user_id,puter_user_hash,display_name,linked_at)
       VALUES(?,?,?,?)
       ON CONFLICT(user_id) DO UPDATE SET puter_user_hash=excluded.puter_user_hash,display_name=excluded.display_name,linked_at=excluded.linked_at`,
      userId, hash, displayName, now,
    );
    res.json({ linked: true, displayName });
  } catch (error) {
    if (/UNIQUE constraint failed/i.test(error.message || '')) {
      return res.status(409).json({ error: 'This Puter account is already linked to another Peraia account. Sign in with the matching account or switch Puter users.' });
    }
    res.status(400).json({ error: error.message || 'Unable to link the Puter account.' });
  }
});

router.delete('/', async (req, res) => {
  await getDb().run('DELETE FROM puter_user_links WHERE user_id=?', Number(req.auth.sub));
  res.json({ linked: false });
});

module.exports = router;
