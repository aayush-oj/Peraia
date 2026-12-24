const { getDb } = require('../services/db');

async function scheduleNotification({ userId, type='checkin', payload={}, scheduledFor=new Date().toISOString() }) {
  const scheduledDate = new Date(scheduledFor);
  const requiresFuture = type === 'reminder' || type === 'alarm' || type === 'timer';
  if (!userId || Number.isNaN(scheduledDate.getTime()) || (requiresFuture && scheduledDate.getTime() <= Date.now())) {
    throw new Error('A future notification time is required.');
  }
  const db = getDb(); const now = new Date().toISOString();
  const result = await db.run(`INSERT INTO notification_jobs(user_id,job_type,payload_json,scheduled_for,status,attempts,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)`, userId, type, JSON.stringify(payload), scheduledDate.toISOString(), 'scheduled', 0, now, now);
  return db.get('SELECT * FROM notification_jobs WHERE id=?', result.lastID);
}

async function claimDue(limit=20) {
  const db = getDb();
  const rows = await db.all(`SELECT * FROM notification_jobs WHERE status='scheduled' AND scheduled_for<=? ORDER BY scheduled_for ASC LIMIT ?`, new Date().toISOString(), limit);
  const claimed=[];
  for (const row of rows) {
    const updated = await db.run(`UPDATE notification_jobs SET status='processing',attempts=attempts+1,updated_at=? WHERE id=? AND status='scheduled'`, new Date().toISOString(), row.id);
    if (updated.changes) claimed.push(row);
  }
  return claimed;
}

async function markNotification(id, status, error=null) {
  const db = getDb();
  await db.run(`UPDATE notification_jobs SET status=?,last_error=?,updated_at=? WHERE id=?`, status, error ? String(error).slice(0,1000) : null, new Date().toISOString(), id);
}

async function runWorker({ dispatcher, once=false }={}) {
  let processing = false;
  const processBatch = async () => {
    if (processing) return;
    processing = true;
    const jobs = await claimDue();
    try {
      for (const job of jobs) {
        try { await dispatcher(job); await markNotification(job.id,'sent'); }
        catch (error) {
          const fresh = await getDb().get('SELECT attempts FROM notification_jobs WHERE id=?', job.id);
          if (Number(fresh?.attempts || 0) < 3) {
            const delay = 2 ** Number(fresh?.attempts || 1) * 30 * 1000;
            await getDb().run(`UPDATE notification_jobs SET status='scheduled',scheduled_for=?,last_error=?,updated_at=? WHERE id=?`, new Date(Date.now()+delay).toISOString(), String(error.message||error), new Date().toISOString(), job.id);
          } else await markNotification(job.id,'failed',error.message);
        }
      }
    } finally {
      processing = false;
    }
  };
  await processBatch();
  if (!once) return setInterval(processBatch, 1000);
}

module.exports = { scheduleNotification, claimDue, markNotification, runWorker };
