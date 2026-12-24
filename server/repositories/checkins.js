const { getDb } = require('../services/db');

async function lastCheckin(userId) {
  return getDb().get('SELECT created_at FROM checkins WHERE user_id=? ORDER BY created_at DESC LIMIT 1', userId);
}

async function createCheckin(userId, message) {
  const createdAt = new Date().toISOString();
  await getDb().run('INSERT INTO checkins(user_id,message,created_at) VALUES(?,?,?)', userId, message, createdAt);
  return { message, createdAt };
}

module.exports = { lastCheckin, createCheckin };
