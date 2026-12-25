const router = require('express').Router();
const { getDb } = require('../services/db');
const { health, defs } = require('../services/providers');
const config = require('../config');

router.get('/health', async (req, res) => {
  try {
    const db = getDb();
    res.json({
      status: 'ok',
      service: 'peraia-backend',
      buildSha: process.env.VERCEL_GIT_COMMIT_SHA || null,
      database: process.env.PERAIA_SQL_PROXY_URL ? 'supabase-postgres' : 'sqlite',
      ...(process.env.PERAIA_SQL_PROXY_URL ? {} : { databaseFile: config.sqlitePath }),
      users: (await db.get('SELECT COUNT(*) c FROM users')).c,
      conversations: (await db.get('SELECT COUNT(*) c FROM conversations')).c,
      providers: Object.fromEntries(Object.entries(defs()).map(([name, provider]) => [name, !!provider.configured])),
      providerHealth: health(),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(503).json({ status: 'degraded', database: 'unavailable', error: error.message });
  }
});

router.get('/v1/models', (req, res) => {
  res.json({
    object: 'list',
    data: Object.entries(defs()).map(([provider, info]) => ({ id: info.model, provider, status: info.configured ? 'configured' : 'not-configured' })),
  });
});

module.exports = router;
