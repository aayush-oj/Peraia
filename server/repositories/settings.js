const { getDb } = require('../services/db');
const { parseJson } = require('../lib/json');

async function getSettings(userId) {
  const db = getDb();
  const [prefs, notif] = await Promise.all([
    db.get('SELECT * FROM user_preferences WHERE user_id=?', userId),
    db.get('SELECT * FROM notification_preferences WHERE user_id=?', userId),
  ]);
  return { memoryEnabled: prefs?.memory_enabled !== 0, personalizedResponses: prefs?.personalized_responses !== 0, proactiveMessages: !!prefs?.proactive_check_ins, notifications: !!prefs?.notifications, quietHours: prefs?.quiet_hours || '22:00-07:00', notification: notif };
}

async function updateSettings(userId, input={}) {
  const db=getDb(); const now=new Date().toISOString();
  const p=await db.get('SELECT * FROM user_preferences WHERE user_id=?',userId) || {};
  await db.run(`INSERT INTO user_preferences(user_id,notifications,proactive_check_ins,quiet_mode,meeting_mode,study_mode,sleep_mode,quiet_hours,memory_enabled,personalized_responses,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET notifications=excluded.notifications,proactive_check_ins=excluded.proactive_check_ins,quiet_mode=excluded.quiet_mode,meeting_mode=excluded.meeting_mode,study_mode=excluded.study_mode,sleep_mode=excluded.sleep_mode,quiet_hours=excluded.quiet_hours,memory_enabled=excluded.memory_enabled,personalized_responses=excluded.personalized_responses,updated_at=excluded.updated_at`,
    userId, input.notifications==null?(p.notifications??1):(input.notifications?1:0), input.proactiveMessages==null?(p.proactive_check_ins??1):(input.proactiveMessages?1:0), input.quietMode==null?(p.quiet_mode??0):(input.quietMode?1:0), input.meetingMode==null?(p.meeting_mode??0):(input.meetingMode?1:0), input.studyMode==null?(p.study_mode??0):(input.studyMode?1:0), input.sleepMode==null?(p.sleep_mode??0):(input.sleepMode?1:0), String(input.quietHours||p.quiet_hours||'22:00-07:00'), input.memoryEnabled==null?(p.memory_enabled??1):(input.memoryEnabled?1:0), input.personalizedResponses==null?(p.personalized_responses??1):(input.personalizedResponses?1:0), now);
  return getSettings(userId);
}

async function exportUserData(userId) {
  const db=getDb();
  const data={
    user: await db.get('SELECT id,email,created_at,updated_at FROM users WHERE id=?',userId),
    profile: await db.get('SELECT * FROM user_profiles WHERE user_id=?',userId),
    preferences: await db.get('SELECT * FROM user_preferences WHERE user_id=?',userId),
    conversations: await db.all('SELECT * FROM conversations WHERE user_id=? ORDER BY id ASC',userId),
    messages: await db.all('SELECT id,conversation_id,role,text,emotion,intent,risk_level,provider,metadata_json,created_at FROM messages WHERE user_id=? ORDER BY id ASC',userId),
    memories: await db.all('SELECT id,type,text,keywords_json,confidence,importance,source,expires_at,is_active,created_at,updated_at,last_referenced_at FROM memories WHERE user_id=? ORDER BY id ASC',userId),
    emotionalStates: await db.get('SELECT * FROM emotional_states WHERE user_id=?',userId),
    relationship: await db.get('SELECT * FROM relationship_state WHERE user_id=?',userId),
    notificationPreferences: await db.get('SELECT * FROM notification_preferences WHERE user_id=?',userId),
  };
  return data;
}

async function deleteUserData(userId) {
  const db=getDb();
  await db.run('DELETE FROM users WHERE id=?',userId);
}
module.exports={getSettings,updateSettings,exportUserData,deleteUserData};
