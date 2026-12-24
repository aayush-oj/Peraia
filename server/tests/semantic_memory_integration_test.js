const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');

(async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'peraia-p14-'));
  const dbPath = path.join(tempDir, 'semantic.sqlite');
  process.env.SQLITE_PATH = dbPath;

  const dbService = require('../services/db');
  const memory = require('../memory/engine');
  await dbService.connectDb(dbPath);
  const db = dbService.getDb();

  const user = await db.run(
    `INSERT INTO users(email,password_hash,created_at,updated_at) VALUES(?,?,?,?)`,
    'semantic-test@example.local', 'not-a-real-password', new Date().toISOString(), new Date().toISOString(),
  );
  const userId = user.lastID;

  await memory.rememberCandidate(userId, {
    type: 'preference',
    text: 'I love watching football every weekend',
    keywords: ['love', 'football', 'weekend'],
    confidence: 0.95,
  });
  await memory.rememberCandidate(userId, {
    type: 'preference',
    text: 'I enjoy cooking pasta at home',
    keywords: ['enjoy', 'cooking', 'pasta'],
    confidence: 0.95,
  });

  const result = await memory.retrieveMemoryLayers(userId, 'I really enjoy soccer on weekends', { limit: 2 });
  assert.ok(result.relevant.length > 0);
  assert.ok(result.relevant[0].text.includes('football'), `unexpected top memory: ${result.relevant[0].text}`);
  assert.ok(result.relevant[0].semanticScore > 0.2, `semantic score too low: ${result.relevant[0].semanticScore}`);

  const row = await db.get('SELECT embedding_json, embedding_version FROM memories WHERE id=?', result.relevant[0].id);
  assert.ok(JSON.parse(row.embedding_json).length === 192);
  assert.strictEqual(row.embedding_version, 1);

  await dbService.closeDb();
  fs.rmSync(tempDir, { recursive: true, force: true });
  console.log('PHASE 14 SQLITE SEMANTIC INTEGRATION TEST: PASS');
  console.log('semantic memory persisted: PASS');
  console.log('paraphrase query retrieved correct memory: PASS');
  console.log('embedding persistence: PASS');
})().catch(async (error) => {
  try { await require('../services/db').closeDb(); } catch {}
  console.error('PHASE 14 SQLITE SEMANTIC INTEGRATION TEST: FAIL');
  console.error(error.stack || error.message);
  process.exit(1);
});
