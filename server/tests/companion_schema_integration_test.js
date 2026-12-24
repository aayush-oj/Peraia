const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { connectDb, getDb, closeDb } = require('../services/db');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'peraia-companion-'));
  const dbPath = path.join(dir, 'test.sqlite');
  try {
    await connectDb(dbPath);
    const db = getDb();
    const tables = await db.all(`SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'companion_%' ORDER BY name`);
    const names = new Set(tables.map(x=>x.name));
    for (const required of ['companion_entities','companion_relations','companion_events','companion_goals','companion_intentions','companion_problems','companion_threads','companion_beliefs','companion_routines','companion_world_state']) {
      assert.ok(names.has(required), `missing ${required}`);
    }
    const prefs = await db.all(`PRAGMA table_info(user_preferences)`);
    assert.ok(prefs.some(x=>x.name==='timezone'));
    const user = await db.run(`INSERT INTO users(email,password_hash,created_at,updated_at) VALUES(?,?,?,?)`, 'brain@test.local','hash',new Date().toISOString(),new Date().toISOString());
    const uid=user.lastID;
    const { extractCompanionSignals } = require('../companion/extractor');
    const { ingestTurn, buildWorldState, retrieveCompanionContext } = require('../companion/brain');
    const signals=extractCompanionSignals({text:'My physics exam is tomorrow at 10 AM. I am going to study tonight.',now:new Date('2026-09-15T08:00:00Z'),timeZone:'Asia/Kathmandu'});
    const msg=await db.run(`INSERT INTO messages(user_id,conversation_id,role,text,emotion,risk_level,metadata_json,created_at) VALUES(?,?,?,?,?,?,?,?)`,uid,
      (await db.run(`INSERT INTO conversations(user_id,title,created_at,updated_at) VALUES(?,?,?,?)`,uid,'test',new Date().toISOString(),new Date().toISOString())).lastID,
      'user','My physics exam is tomorrow at 10 AM. I am going to study tonight.','neutral','low','{}',new Date().toISOString());
    const mutation=await ingestTurn({userId:uid,text:'My physics exam is tomorrow at 10 AM. I am going to study tonight.',messageId:msg.lastID,signals,timeZone:'Asia/Kathmandu'});
    assert.strictEqual(mutation.events.length,1);
    assert.strictEqual(mutation.intentions.length,1);
    const world=await buildWorldState(uid,{timeZone:'Asia/Kathmandu',now:new Date('2026-09-15T08:00:00Z')});
    assert.strictEqual(world.events[0].event_type,'exam');
    const retrieved=await retrieveCompanionContext(uid,'physics exam tomorrow',{timeZone:'Asia/Kathmandu',now:new Date('2026-09-15T08:00:00Z')});
    assert.ok(retrieved.some(x=>x._kind==='event'));
    console.log('COMPANION SCHEMA/INTEGRATION TEST: PASS');
  } finally {
    await closeDb();
    fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch((err)=>{console.error(err);process.exit(1);});
