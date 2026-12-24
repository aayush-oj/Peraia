
const REGISTRY = {
  get_user_profile: { risk:'low', requiresConsent:false, requiresAuth:true, allowedInHighRisk:false },
  get_preferences: { risk:'low', requiresConsent:false, requiresAuth:true, allowedInHighRisk:false },
  search_memories: { risk:'low', requiresConsent:false, requiresAuth:true, allowedInHighRisk:false },
  save_memory: { risk:'low', requiresConsent:true, requiresAuth:true, allowedInHighRisk:false },
  update_memory: { risk:'low', requiresConsent:true, requiresAuth:true, allowedInHighRisk:false },
  forget_memory: { risk:'low', requiresConsent:true, requiresAuth:true, allowedInHighRisk:false },
  get_emotional_state: { risk:'low', requiresConsent:false, requiresAuth:true, allowedInHighRisk:true },
  get_relationship_state: { risk:'low', requiresConsent:false, requiresAuth:true, allowedInHighRisk:true },
  get_conversation: { risk:'low', requiresConsent:false, requiresAuth:true, allowedInHighRisk:false },
  create_checkin: { risk:'medium', requiresConsent:true, requiresAuth:true, allowedInHighRisk:false },
  create_reminder: { risk:'low', requiresConsent:false, requiresAuth:true, allowedInHighRisk:false },
  create_alarm: { risk:'low', requiresConsent:false, requiresAuth:true, allowedInHighRisk:false },
  create_timer: { risk:'low', requiresConsent:false, requiresAuth:true, allowedInHighRisk:false },
  open_app: { risk:'low', requiresConsent:false, requiresAuth:true, allowedInHighRisk:false },
  send_message: { risk:'medium', requiresConsent:true, requiresAuth:true, allowedInHighRisk:false },
  get_notification_preferences: { risk:'low', requiresConsent:false, requiresAuth:true, allowedInHighRisk:false },
};

async function executeTool(name, args, { userId, risk='low', consent=false }) {
  const def = REGISTRY[name];
  if (!def) throw Object.assign(new Error('Unknown tool.'), { code:'TOOL_NOT_FOUND' });
  if (!def.requiresAuth || !userId) throw Object.assign(new Error('Authentication required.'), { code:'AUTH_REQUIRED' });
  if (risk === 'high' && !def.allowedInHighRisk) throw Object.assign(new Error('Tool blocked by safety policy.'), { code:'SAFETY_BLOCK' });
  if (def.requiresConsent && !consent) throw Object.assign(new Error('Explicit consent is required.'), { code:'CONSENT_REQUIRED' });
  const { findUserById } = require('../lib/users');
  const { listMemories, remember, forgetMemory, promoteMemory } = require('../repositories/memory');
  const { getRelationship } = require('../repositories/relationship');
  const { getDb } = require('../services/db');
  const { scheduleNotification } = require('../notifications/service');
  const db = getDb();
  let result;
  if (name === 'get_user_profile') result = await findUserById(userId);
  else if (name === 'get_preferences') result = await db.get('SELECT * FROM user_preferences WHERE user_id=?', userId);
  else if (name === 'search_memories') result = await listMemories(userId, 30, true);
  else if (name === 'save_memory') result = await remember(userId, args || {}, { sensitive:false });
  else if (name === 'update_memory') result = await promoteMemory(userId, Number(args.id), args.type, args.importance);
  else if (name === 'forget_memory') result = await forgetMemory(userId, Number(args.id));
  else if (name === 'get_emotional_state') result = await db.get('SELECT * FROM emotional_states WHERE user_id=?', userId);
  else if (name === 'get_relationship_state') result = await getRelationship(userId);
  else if (name === 'get_conversation') result = await db.all('SELECT id,role,text,emotion,provider,created_at FROM messages WHERE user_id=? AND conversation_id=? ORDER BY id ASC LIMIT 50', userId, Number(args.conversationId));
  else if (name === 'create_checkin') result = { ok:true, message:String(args.message || '').slice(0,280) };
  else if (name === 'create_reminder' || name === 'create_alarm' || name === 'create_timer') {
    const scheduledFor = new Date(args.scheduledFor || args.time || '');
    if (Number.isNaN(scheduledFor.getTime())) throw Object.assign(new Error('A valid reminder time is required.'), { code:'INVALID_TIME' });
    const type = name === 'create_alarm' ? 'alarm' : name === 'create_timer' ? 'timer' : 'reminder';
    result = await scheduleNotification({ userId, type, payload:{ message:String(args.message || args.title || 'Reminder').slice(0,280), title:String(args.title || (type === 'alarm' ? 'Alarm' : type === 'timer' ? 'Timer' : 'Reminder')).slice(0,80), conversationId:Number(args.conversationId) || null }, scheduledFor:scheduledFor.toISOString() });
  }
  else if (name === 'open_app') result = { ok:true, action:'open_app', app:String(args.app || '').slice(0,80), url:String(args.url || '').slice(0,500) };
  else if (name === 'send_message') result = { ok:true, action:'send_message', recipient:String(args.recipient || '').slice(0,120), message:String(args.message || '').slice(0,500) };
  else if (name === 'get_notification_preferences') result = await db.get('SELECT * FROM notification_preferences WHERE user_id=?', userId);
  const safeResult = result && result.password_hash ? { ...result, password_hash: undefined } : result;
  return safeResult;
}

async function logAgentEvent({ userId, conversationId, toolName, args={}, status='completed', resultSummary='' }) {
  const { getDb } = require('../services/db');
  const db = getDb(); const now = new Date().toISOString();
  await db.run(`INSERT INTO agent_events(user_id,conversation_id,event_type,tool_name,input_json,output_json,status,created_at) VALUES(?,?,?,?,?,?,?,?)`,
    userId, conversationId || null, 'tool_call', toolName, JSON.stringify(args).slice(0,4000), JSON.stringify({summary:String(resultSummary).slice(0,1000)}), status, now);
}

function registry() { return REGISTRY; }
module.exports = { executeTool, logAgentEvent, registry };
