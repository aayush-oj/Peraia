const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.NODE_ENV = 'test';
process.env.AUTH_SECRET = 'single-account-test-secret-at-least-32-characters';
process.env.WEB_ORIGINS = 'http://localhost:5173';

const { connectDb, closeDb, getDb } = require('../services/db');
const { createApp } = require('../server');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'peraia-single-account-'));
  const dbPath = path.join(dir, 'test.sqlite');
  let server;
  try {
    await connectDb(dbPath);
    server = createApp().listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const headers = { 'content-type': 'application/json', 'x-peraia-client': 'web', origin: 'http://localhost:5173' };
    const registration = await fetch(base + '/auth/register', {
      method: 'POST', headers, body: JSON.stringify({ email: 'single@example.test', password: 'correct-horse-battery' }),
    });
    assert.equal(registration.status, 201);
    const cookie = (registration.headers.get('set-cookie') || '').split(';')[0];
    assert.match(cookie, /^peraia_session=/);
    assert.equal((await fetch(base + '/me', { headers: { cookie } })).status, 200);

    const sent = await fetch(base + '/chat', {
      method: 'POST', headers: { ...headers, cookie },
      body: JSON.stringify({ message: 'Hello from one Peraia account', clientMessageId: 'single-account-message-1', clientTimeZone: 'Asia/Kathmandu', clientNow: new Date().toISOString() }),
    });
    assert.equal(sent.status, 200, 'chat must not require a Puter account');
    const chat = await sent.json();
    assert.ok(chat.conversationId && chat.userMessageId && chat.assistantMessageId);

    const historyResponse = await fetch(base + `/conversations/${chat.conversationId}/messages`, { headers: { cookie } });
    assert.equal(historyResponse.status, 200);
    const history = await historyResponse.json();
    assert.ok(history.messages.some(row => row.text === 'Hello from one Peraia account'));
    assert.ok(history.messages.some(row => row.role === 'peraia'));

    const db = getDb();
    const user = await db.get("SELECT id,email FROM users WHERE email='single@example.test'");
    const sessions = await db.get('SELECT COUNT(*) AS n FROM auth_sessions WHERE user_id=? AND revoked_at IS NULL', user.id);
    const messages = await db.get('SELECT COUNT(*) AS n FROM messages WHERE user_id=?', user.id);
    const lifetime = await db.get('SELECT COUNT(*) AS n FROM user_lifetime_conversations WHERE user_id=?', user.id);
    const links = await db.get('SELECT COUNT(*) AS n FROM puter_user_links WHERE user_id=?', user.id);
    assert.equal(sessions.n, 1);
    assert.equal(messages.n, 2);
    assert.equal(lifetime.n, 1);
    assert.equal(links.n, 0);
    console.log('SINGLE PERAIA ACCOUNT + DATABASE CHAT TEST: PASS');
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await closeDb();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exit(1); });
