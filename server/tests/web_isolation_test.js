const assert = require('node:assert/strict');
const { ensureLifetimeConversation, retrieveRelevantPastMessages } = require('../repositories/lifetimeConversation');
const { connectDb, closeDb, getDb } = require('../services/db');
const { localParts } = require('../companion/temporal');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'peraia-web-test-'));
  const dbPath = path.join(dir, 'test.sqlite');
  try {
    await connectDb(dbPath);
    const db = getDb();
    const now = new Date().toISOString();
    assert.equal(
      localParts(new Date('2026-09-14T18:15:00.000Z'), 'Asia/Kathmandu').hour,
      0,
      'local midnight must be represented as hour 0, not 24',
    );
    const insertUser = async email => {
      const result = await db.run(
        "INSERT INTO users(email,password_hash,created_at,updated_at,profile_json,onboarding_json) VALUES(?,?,?,?,?,?)",
        email, 'test', now, now, JSON.stringify({name:email}), '{"completed":true}',
      );
      await db.run('INSERT INTO user_profiles(user_id,name,language,created_at,updated_at) VALUES(?,?,?,?,?)', result.lastID, email, 'English', now, now);
      await db.run('INSERT INTO user_preferences(user_id,updated_at) VALUES(?,?)', result.lastID, now);
      return result.lastID;
    };
    const a = await insertUser('a@example.test');
    const b = await insertUser('b@example.test');
    const ca = await ensureLifetimeConversation(a);
    const cb = await ensureLifetimeConversation(b);
    assert.notEqual(ca.id, cb.id);
    const c = await insertUser('c@example.test');
    const simultaneousFirstReads = await Promise.all([
      ensureLifetimeConversation(c),
      ensureLifetimeConversation(c),
      ensureLifetimeConversation(c),
    ]);
    assert.equal(new Set(simultaneousFirstReads.map(value => value.id)).size, 1, 'simultaneous first reads must resolve to one lifetime thread');
    const cConversationCount = await db.get('SELECT COUNT(*) AS n FROM conversations WHERE user_id=?', c);
    assert.equal(cConversationCount.n, 1, 'concurrent first reads must create exactly one conversation');

    await assert.rejects(
      db.run('INSERT INTO messages(user_id,conversation_id,role,text,created_at) VALUES(?,?,?,?,?)',
        a, Number(cb.id), 'user', 'must not cross accounts', now),
      /message user must own conversation/,
      'the messages table must reject a conversation owned by another user',
    );

    const old = await db.run('INSERT INTO conversations(user_id,title,created_at,updated_at) VALUES(?,?,?,?)', a, 'Old chat', now, now);
    await db.run('INSERT INTO messages(user_id,conversation_id,role,text,created_at) VALUES(?,?,?,?,?)', a, old.lastID, 'user', 'I like green tea and mountains', now);
    for (let i = 0; i < 14; i += 1) {
      await db.run('INSERT INTO messages(user_id,conversation_id,role,text,created_at) VALUES(?,?,?,?,?)',
        a, ca.id, i % 2 ? 'assistant' : 'user', `Recent message ${i}`, new Date(Date.now() + i + 1).toISOString());
    }
    const merged = await ensureLifetimeConversation(a);
    const moved = await db.get('SELECT conversation_id FROM messages WHERE user_id=? AND text=?', a, 'I like green tea and mountains');
    assert.equal(String(moved.conversation_id), merged.id);
    const remainingConversations = await db.get('SELECT COUNT(*) AS n FROM conversations WHERE user_id=?', a);
    assert.equal(remainingConversations.n, 1, 'old empty conversation shells should be removed after a lossless merge');

    const relevantA = await retrieveRelevantPastMessages(a, ca.id, 'Do you remember green tea?', 8);
    const relevantB = await retrieveRelevantPastMessages(b, cb.id, 'green tea', 8);
    assert.ok(relevantA.some(row => row.text.includes('green tea')));
    assert.equal(relevantB.length, 0);

    const userMessage = await db.run('INSERT INTO messages(user_id,conversation_id,role,text,created_at) VALUES(?,?,?,?,?)', a, Number(ca.id), 'user', 'hello', now);
    const assistantMessage = await db.run('INSERT INTO messages(user_id,conversation_id,role,text,created_at) VALUES(?,?,?,?,?)', a, Number(ca.id), 'assistant', 'hello back', now);
    await db.run('UPDATE user_preferences SET training_consent=1 WHERE user_id=?', a);
    await db.run("INSERT INTO training_records(user_id,conversation_id,user_message_id,assistant_message_id,user_text,assistant_text,model,prompt_version,consent_version,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
      a, Number(ca.id), userMessage.lastID, assistantMessage.lastID, 'hello', 'hello back', 'google/gemini-3.5-flash-lite', 'test', 'explicit-opt-in-v1', now);
    const countA = await db.get('SELECT COUNT(*) n FROM training_records WHERE user_id=?', a);
    const countB = await db.get('SELECT COUNT(*) n FROM training_records WHERE user_id=?', b);
    assert.equal(countA.n, 1);
    assert.equal(countB.n, 0);

    const foreignUserMessage = await db.run(
      'INSERT INTO messages(user_id,conversation_id,role,text,created_at) VALUES(?,?,?,?,?)',
      b, Number(cb.id), 'user', 'private to B', now,
    );
    const secondAssistantMessage = await db.run(
      'INSERT INTO messages(user_id,conversation_id,role,text,created_at) VALUES(?,?,?,?,?)',
      a, Number(ca.id), 'assistant', 'another assistant reply', now,
    );
    await assert.rejects(
      db.run(
        "INSERT INTO training_records(user_id,conversation_id,user_message_id,assistant_message_id,user_text,assistant_text,model,prompt_version,consent_version,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
        a, Number(ca.id), foreignUserMessage.lastID, secondAssistantMessage.lastID,
        'not A data', 'not A data', 'google/gemini-3.5-flash-lite', 'test', 'explicit-opt-in-v1', now,
      ),
      /FOREIGN KEY constraint failed/,
      'the database must reject training rows that reference another user’s message',
    );
    console.log('WEB DATA ISOLATION + LIFETIME HISTORY TEST: PASS');
  } finally {
    await closeDb();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exit(1); });
