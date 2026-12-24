const { getDb } = require('../services/db');
const { localParts } = require('../companion/temporal');

function inQuietHours(now, start='22:00', end='07:00', timeZone='UTC') {
  const p=localParts(now,timeZone);
  const minutes=p.hour*60+p.minute;
  const s=Number(start.slice(0,2))*60+Number(start.slice(3,5));
  const e=Number(end.slice(0,2))*60+Number(end.slice(3,5));
  return s <= e ? minutes >= s && minutes < e : minutes >= s || minutes < e;
}

function cleanMessage(s){return String(s||'').replace(/\s+/g,' ').trim().slice(0,280);}

async function evaluateUser(userId) {
  const db=getDb();
  const prefs=await db.get('SELECT * FROM notification_preferences WHERE user_id=?',userId);
  const userPrefs=await db.get('SELECT proactive_check_ins,notifications,quiet_hours,timezone,quiet_mode,meeting_mode,sleep_mode,study_mode FROM user_preferences WHERE user_id=?',userId).catch(()=>null);
  if (!prefs || !prefs.enabled || userPrefs?.proactive_check_ins===0 || userPrefs?.notifications===0) return {shouldAct:false,reason:'disabled'};
  const timeZone=userPrefs?.timezone || 'UTC';
  if (userPrefs?.quiet_mode || userPrefs?.sleep_mode || userPrefs?.meeting_mode || userPrefs?.study_mode) return {shouldAct:false,reason:'user_mode'};
  if (inQuietHours(new Date(),prefs.quiet_start || '22:00',prefs.quiet_end || '07:00',timeZone)) return {shouldAct:false,reason:'quiet_hours'};
  const local=localParts(new Date(),timeZone);
  const dayKey=`${local.year}-${String(local.month).padStart(2,'0')}-${String(local.day).padStart(2,'0')}`;
  const day=await db.get(`SELECT COUNT(*) c FROM notification_jobs WHERE user_id=? AND status IN ('scheduled','sent','processing') AND substr(created_at,1,10)=?`,userId,dayKey);
  const dailyLimit = Math.min(2, Math.max(0, Number(prefs.maximum_daily || 2)));\n  if(Number(day?.c||0)>=dailyLimit) return {shouldAct:false,reason:'daily_limit'};
  const recent=await db.get(`SELECT created_at FROM notification_jobs WHERE user_id=? AND status='sent' ORDER BY id DESC LIMIT 1`,userId);
  if(recent && Date.now()-new Date(recent.created_at).getTime()<6*60*60*1000) return {shouldAct:false,reason:'cooldown'};

  const recentCompletion=await db.get(`SELECT * FROM companion_events WHERE user_id=? AND status='completed' AND completed_at IS NOT NULL ORDER BY completed_at DESC LIMIT 1`,userId).catch(()=>null);
  if(recentCompletion){
    const age=Date.now()-new Date(recentCompletion.completed_at).getTime();
    if(age>=30*60*1000 && age<=18*60*60*1000){
      const message=`How did your ${recentCompletion.title} go?`;
      const dup=await db.get(`SELECT id FROM notification_jobs WHERE user_id=? AND status IN ('scheduled','sent','processing') AND json_extract(payload_json,'$.message')=? AND created_at>? LIMIT 1`,userId,message,new Date(Date.now()-24*60*60*1000).toISOString()).catch(()=>null);
      if(!dup) return {shouldAct:true,message,reason:'event_completed',eventId:recentCompletion.id,conversationId:null};
    }
  }

  const upcoming=await db.all(`SELECT * FROM companion_events WHERE user_id=? AND status IN ('planned','active') AND starts_at IS NOT NULL AND starts_at>? ORDER BY starts_at ASC LIMIT 5`,userId,new Date().toISOString()).catch(()=>[]);
  if(upcoming.length){
    const event=upcoming[0];
    const delta=new Date(event.starts_at).getTime()-Date.now();
    if(delta>0 && delta<=24*60*60*1000){
      const label=cleanMessage(event.title);
      const when=delta<=2*60*60*1000?'soon':delta<=8*60*60*1000?'later today':'tomorrow';
      const message=`You’ve got ${label} ${when}.`;
      return {shouldAct:true,message,reason:'upcoming_event',eventId:event.id,conversationId:null};
    }
  }

  const emotion=await db.get('SELECT primary_emotion,updated_at FROM emotional_states WHERE user_id=?',userId);
  if(prefs.mood_checkins && emotion && ['sad','lonely','stressed'].includes(emotion.primary_emotion) && Date.now()-new Date(emotion.updated_at).getTime()<12*60*60*1000){
    const message=emotion.primary_emotion==='lonely'?'Hope your day is feeling a little less quiet. 💛':emotion.primary_emotion==='stressed'?'Checking in gently — how are things feeling now? 🌿':'Just checking in. How are you doing today? 💛';
    return {shouldAct:true,message,reason:'emotional_checkin',conversationId:null};
  }
  return {shouldAct:false,reason:'no_trigger'};
}

module.exports={evaluateUser,inQuietHours};
