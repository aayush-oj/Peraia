const assert = require('assert');
const fs = require('fs');
const path = require('path');
const tmp = path.join(__dirname, 'reminder-delivery.sqlite');
try { fs.unlinkSync(tmp); } catch {}
process.env.SQLITE_PATH = tmp;
const { connectDb, closeDb, getDb } = require('../services/db');
const { scheduleNotification, claimDue } = require('../notifications/service');
(async()=>{
  await connectDb(tmp);
  const db=getDb(); const now=new Date().toISOString();
  const u=await db.run(`INSERT INTO users(email,password_hash,created_at,updated_at) VALUES(?,?,?,?)`,'reminder-test@example.com','x',now,now);
  const c=await db.run(`INSERT INTO conversations(user_id,title,created_at,updated_at) VALUES(?,?,?,?)`,u.lastID,'Reminder test',now,now);
  const job=await scheduleNotification({userId:u.lastID,type:'reminder',payload:{message:'Nepali reminder test',title:'Peraia Reminder',conversationId:c.lastID},scheduledFor:new Date(Date.now()+3000).toISOString()});
  assert.equal(job.status,'scheduled');
  const updated=await db.get('SELECT * FROM notification_jobs WHERE id=?',job.id);
  assert.equal(JSON.parse(updated.payload_json).message,'Nepali reminder test');
  assert.equal((await claimDue()).length,0);
  console.log('REMINDER DELIVERY SCHEDULING: PASS');
  await closeDb(); try { fs.unlinkSync(tmp); } catch {}
})().catch(async e=>{console.error(e);try{await closeDb()}catch{}process.exit(1)});
