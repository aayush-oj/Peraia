const crypto = require('crypto');
const { getDb } = require('../services/db');
const { parseJson } = require('../lib/json');
const { localParts } = require('./temporal');

function nowIso(){ return new Date().toISOString(); }
function clamp(v,a=0,b=1){const n=Number(v);return Number.isFinite(n)?Math.min(b,Math.max(a,n)):a;}
function normalizeKey(s){return String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().slice(0,180);}
function eventKey({type,title,startsAt}){return `${type}|${normalizeKey(title)}|${startsAt ? new Date(startsAt).toISOString().slice(0,10) : 'unspecified'}`;}
function upsertWorldState(db,userId,snapshot){
  return db.run(`INSERT INTO companion_world_state(user_id,version,snapshot_json,updated_at) VALUES(?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET version=companion_world_state.version+1,snapshot_json=excluded.snapshot_json,updated_at=excluded.updated_at`,
    userId,1,JSON.stringify(snapshot),nowIso());
}

async function findOrCreateEntity(userId,type,name,attrs={},messageId=null){
  const db=getDb(); const n=normalizeKey(name); if(!n) return null;
  let row=await db.get(`SELECT * FROM companion_entities WHERE user_id=? AND is_active=1 AND (lower(canonical_name)=lower(?) OR EXISTS (SELECT 1 FROM json_each(aliases_json) WHERE lower(value)=lower(?))) ORDER BY updated_at DESC LIMIT 1`,userId,name,name).catch(()=>null);
  const now=nowIso();
  if(row){
    const aliases=parseJson(row.aliases_json,[]);
    if(!aliases.some(a=>normalizeKey(a)===n) && aliases.length<16) aliases.push(name);
    await db.run(`UPDATE companion_entities SET aliases_json=?,attributes_json=?,confidence=?,updated_at=? WHERE id=?`,JSON.stringify(aliases),JSON.stringify({...parseJson(row.attributes_json,{}),...attrs}),Math.max(Number(row.confidence||0),Number(attrs.confidence||0)),now,row.id);
    return db.get('SELECT * FROM companion_entities WHERE id=?',row.id);
  }
  const result=await db.run(`INSERT INTO companion_entities(user_id,entity_type,canonical_name,aliases_json,attributes_json,confidence,importance,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)`,
    userId,type,name,JSON.stringify([name]),JSON.stringify(attrs),clamp(attrs.confidence||0.7),clamp(attrs.importance||0.5),now,now);
  return db.get('SELECT * FROM companion_entities WHERE id=?',result.lastID);
}

async function upsertEvent(userId,signal,messageId,timeZone){
  const db=getDb(); const key=eventKey(signal);
  const existing=await db.get(`SELECT * FROM companion_events WHERE user_id=? AND event_key=? AND status NOT IN ('cancelled','superseded') ORDER BY id DESC LIMIT 1`,userId,key);
  const now=nowIso();
  const sourceIds=existing ? parseJson(existing.source_message_ids_json,[]) : [];
  if(messageId && !sourceIds.includes(messageId)) sourceIds.push(messageId);
  if(existing){
    await db.run(`UPDATE companion_events SET starts_at=COALESCE(?,starts_at),ends_at=COALESCE(?,ends_at),timezone=COALESCE(?,timezone),confidence=MAX(confidence,?),importance=MAX(importance,?),source_message_ids_json=?,updated_at=? WHERE id=?`,
      signal.startsAt,signal.endsAt,timeZone,clamp(signal.confidence),clamp(signal.importance),JSON.stringify(sourceIds),now,existing.id);
    return db.get('SELECT * FROM companion_events WHERE id=?',existing.id);
  }
  const r=await db.run(`INSERT INTO companion_events(user_id,event_key,event_type,title,starts_at,ends_at,timezone,status,confidence,importance,source_message_ids_json,metadata_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    userId,key,signal.type,signal.title,signal.startsAt,signal.endsAt,timeZone,'planned',clamp(signal.confidence),clamp(signal.importance),JSON.stringify(sourceIds),JSON.stringify({expression:signal.expression,clock:signal.clock}),now,now);
  return db.get('SELECT * FROM companion_events WHERE id=?',r.lastID);
}

async function upsertGoal(userId,title,messageId,targetAt=null){
  const db=getDb(); const key=normalizeKey(title); if(!key) return null;
  const existing=await db.get(`SELECT * FROM companion_goals WHERE user_id=? AND status='active' AND lower(title)=lower(?) LIMIT 1`,userId,title);
  const now=nowIso();
  if(existing){
    const ids=parseJson(existing.source_message_ids_json,[]); if(messageId && !ids.includes(messageId)) ids.push(messageId);
    await db.run(`UPDATE companion_goals SET target_at=COALESCE(?,target_at),priority=MAX(priority,0.75),confidence=MAX(confidence,0.85),source_message_ids_json=?,updated_at=? WHERE id=?`,targetAt,JSON.stringify(ids),now,existing.id);
    return db.get('SELECT * FROM companion_goals WHERE id=?',existing.id);
  }
  const r=await db.run(`INSERT INTO companion_goals(user_id,title,status,priority,target_at,confidence,source_message_ids_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)`,userId,title,'active',0.78,targetAt,0.85,JSON.stringify(messageId?[messageId]:[]),now,now);
  return db.get('SELECT * FROM companion_goals WHERE id=?',r.lastID);
}

async function upsertIntention(userId,sig,messageId,eventId=null,triggerAt=null){
  const db=getDb(); const now=nowIso();
  const existing=await db.get(`SELECT * FROM companion_intentions WHERE user_id=? AND status='pending' AND lower(description)=lower(?) LIMIT 1`,userId,sig.description);
  if(existing){ await db.run(`UPDATE companion_intentions SET trigger_event_id=COALESCE(?,trigger_event_id),trigger_at=COALESCE(?,trigger_at),confidence=MAX(confidence,?),updated_at=? WHERE id=?`,eventId,triggerAt,clamp(sig.confidence),now,existing.id); return db.get('SELECT * FROM companion_intentions WHERE id=?',existing.id); }
  const r=await db.run(`INSERT INTO companion_intentions(user_id,description,trigger_type,trigger_at,trigger_event_id,condition_json,status,confidence,source_message_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
    userId,sig.description,sig.triggerType || 'condition',triggerAt,eventId,JSON.stringify({}), 'pending',clamp(sig.confidence),messageId,now,now);
  return db.get('SELECT * FROM companion_intentions WHERE id=?',r.lastID);
}

async function upsertBelief(userId,sig,messageId){
  const db=getDb(); const key=normalizeKey(`${sig.domain}|${sig.subject}|${sig.predicate}`);
  const current=await db.get(`SELECT * FROM companion_beliefs WHERE user_id=? AND normalized_key=? AND is_active=1 ORDER BY updated_at DESC LIMIT 1`,userId,key);
  const now=nowIso();
  if(current && normalizeKey(current.object_text)===normalizeKey(sig.objectText)){
    const ids=parseJson(current.source_message_ids_json,[]); if(messageId && !ids.includes(messageId)) ids.push(messageId);
    await db.run(`UPDATE companion_beliefs SET confidence=MAX(confidence,?),source_message_ids_json=?,updated_at=? WHERE id=?`,clamp(sig.confidence),JSON.stringify(ids),now,current.id);
    return current.id;
  }
  const r=await db.run(`INSERT INTO companion_beliefs(user_id,domain,subject,predicate,object_text,normalized_key,epistemic_status,confidence,source_message_ids_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
    userId,sig.domain,sig.subject,sig.predicate,sig.objectText,key,sig.epistemicStatus||'USER_STATED',clamp(sig.confidence),JSON.stringify(messageId?[messageId]:[]),now,now);
  if(current){
    await db.run(`UPDATE companion_beliefs SET is_active=0,valid_until=?,superseded_by_id=?,updated_at=? WHERE id=?`,now,r.lastID,now,current.id);
    await db.run(`UPDATE companion_beliefs SET supersedes_id=? WHERE id=?`,current.id,r.lastID);
  }
  return r.lastID;
}

async function resolveCompletion(userId,text){
  if(!/\b(finally|done|finished|over|completed|it's over|it is over)\b/i.test(text)) return [];
  const db=getDb(); const now=nowIso();
  const active=await db.all(`SELECT * FROM companion_events WHERE user_id=? AND status IN ('planned','active','mentioned') ORDER BY starts_at ASC,importance DESC LIMIT 12`,userId);
  const lower=normalizeKey(text);
  const candidates=active.filter(e=>{
    const hay=normalizeKey(`${e.title} ${e.event_type}`);
    return hay.split(' ').some(token=>token.length>=4 && lower.includes(token));
  });
  const target=candidates.length ? candidates : (active.length===1 ? active : []);
  const changed=[];
  for(const e of target){
    await db.run(`UPDATE companion_events SET status='completed',completed_at=?,updated_at=? WHERE id=?`,now,now,e.id);
    changed.push(e.id);
  }
  if(changed.length){
    await db.run(`UPDATE companion_intentions SET status='completed',completed_at=?,updated_at=? WHERE user_id=? AND status='pending' AND trigger_event_id IN (${changed.map(()=>'?').join(',')})`,now,now,userId,...changed);
  }
  return changed;
}

async function upsertThread(userId,topic,{eventId=null,goalId=null}={}){
  if(!topic) return null;
  const db=getDb(); const key=normalizeKey(topic); const now=nowIso();
  const current=await db.get(`SELECT * FROM companion_threads WHERE user_id=? AND thread_key=? AND status IN ('active','awaiting_followup') ORDER BY updated_at DESC LIMIT 1`,userId,key);
  if(current){
    await db.run(`UPDATE companion_threads SET current_event_id=COALESCE(?,current_event_id),current_goal_id=COALESCE(?,current_goal_id),last_user_at=?,updated_at=?,status='active' WHERE id=?`,eventId,goalId,now,now,current.id);
    return db.get('SELECT * FROM companion_threads WHERE id=?',current.id);
  }
  const r=await db.run(`INSERT INTO companion_threads(user_id,thread_key,topic,status,current_event_id,current_goal_id,last_user_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)`,
    userId,key,'active',topic,eventId,goalId,now,now,now);
  return db.get('SELECT * FROM companion_threads WHERE id=?',r.lastID);
}

async function ingestTurn({userId,text,messageId,signals,timeZone='UTC'}){
  const events=[]; for(const e of signals?.events||[]) events.push(await upsertEvent(userId,e,messageId,timeZone));
  const goals=[]; for(const g of signals?.goals||[]) goals.push(await upsertGoal(userId,g.title,messageId));
  const intentions=[]; for(const i of signals?.intentions||[]){
    const linked=events[0]||null;
    intentions.push(await upsertIntention(userId,i,messageId,linked?.id,linked?.starts_at||null));
  }
  const beliefs=[]; for(const b of signals?.beliefs||[]) beliefs.push(await upsertBelief(userId,b,messageId));
  const completed=await resolveCompletion(userId,text);
  const thread=await upsertThread(userId,signals?.threadTopic,{eventId:events[0]?.id||null,goalId:goals[0]?.id||null});
  return {events,goals,intentions,beliefs,completed,thread};
}

async function buildWorldState(userId,{timeZone='UTC',now=new Date(),currentEmotion=null,currentIntent=null,currentConversationId=null}={}){
  const db=getDb(); const iso=now.toISOString();
  const [events,goals,intentions,problems,threads,beliefs,routines,commitments]=await Promise.all([
    db.all(`SELECT * FROM companion_events WHERE user_id=? AND status IN ('planned','active','mentioned') AND (starts_at IS NULL OR starts_at >= ?) ORDER BY CASE WHEN starts_at IS NULL THEN 1 ELSE 0 END,ABS(julianday(COALESCE(starts_at,?))-julianday(?)),importance DESC LIMIT 12`,userId,new Date(now.getTime()-48*60*60*1000).toISOString(),iso,iso).catch(()=>[]),
    db.all(`SELECT * FROM companion_goals WHERE user_id=? AND status='active' ORDER BY priority DESC,updated_at DESC LIMIT 8`,userId).catch(()=>[]),
    db.all(`SELECT * FROM companion_intentions WHERE user_id=? AND status='pending' ORDER BY CASE WHEN trigger_at IS NULL THEN 1 ELSE 0 END,trigger_at ASC,updated_at DESC LIMIT 8`,userId).catch(()=>[]),
    db.all(`SELECT * FROM companion_problems WHERE user_id=? AND status IN ('new','in_progress','blocked') ORDER BY severity DESC,updated_at DESC LIMIT 8`,userId).catch(()=>[]),
    db.all(`SELECT * FROM companion_threads WHERE user_id=? AND status IN ('active','awaiting_followup') ORDER BY updated_at DESC LIMIT 8`,userId).catch(()=>[]),
    db.all(`SELECT * FROM companion_beliefs WHERE user_id=? AND is_active=1 ORDER BY confidence DESC,updated_at DESC LIMIT 24`,userId).catch(()=>[]),
    db.all(`SELECT * FROM companion_routines WHERE user_id=? AND status='active' ORDER BY confidence DESC LIMIT 8`,userId).catch(()=>[]),
    db.all(`SELECT * FROM assistant_commitments WHERE user_id=? AND status='pending' ORDER BY trigger_at ASC LIMIT 8`,userId).catch(()=>[]),
  ]);
  const snapshot={
    now:{iso,timeZone,local:localParts(now,timeZone)},
    conversation:{conversationId:currentConversationId,intent:currentIntent,emotion:currentEmotion},
    events,goals,intentions,problems,threads,beliefs,routines,assistantCommitments:commitments,
    generatedAt:iso,
  };
  await upsertWorldState(db,userId,snapshot);
  return snapshot;
}

function scoreText(query,text){
  const q=normalizeKey(query).split(' ').filter(Boolean); const t=normalizeKey(text); if(!q.length||!t) return 0;
  let score=0; for(const w of q) if(t.includes(w)) score += 1;
  return score/q.length;
}
async function retrieveCompanionContext(userId,query,{limit=12,timeZone='UTC',now=new Date()}={}){
  const db=getDb();
  const [events,beliefs,goals,threads,intentions,problems]=await Promise.all([
    db.all(`SELECT * FROM companion_events WHERE user_id=? AND status NOT IN ('cancelled','superseded') ORDER BY updated_at DESC LIMIT 80`,userId).catch(()=>[]),
    db.all(`SELECT * FROM companion_beliefs WHERE user_id=? AND is_active=1 ORDER BY updated_at DESC LIMIT 120`,userId).catch(()=>[]),
    db.all(`SELECT * FROM companion_goals WHERE user_id=? ORDER BY updated_at DESC LIMIT 40`,userId).catch(()=>[]),
    db.all(`SELECT * FROM companion_threads WHERE user_id=? ORDER BY updated_at DESC LIMIT 40`,userId).catch(()=>[]),
    db.all(`SELECT * FROM companion_intentions WHERE user_id=? ORDER BY updated_at DESC LIMIT 40`,userId).catch(()=>[]),
    db.all(`SELECT * FROM companion_problems WHERE user_id=? ORDER BY updated_at DESC LIMIT 40`,userId).catch(()=>[]),
  ]);
  const nowMs=now.getTime();
  function recency(ts){const age=Math.max(0,(nowMs-new Date(ts||now).getTime())/86400000); return 1/(1+age/14);}
  function temporalEvent(e){
    if(!e.starts_at) return 0.1;
    const d=(new Date(e.starts_at).getTime()-nowMs)/86400000;
    if(Math.abs(d)<=1) return 1; if(d>1 && d<=14) return 0.8; if(d<0 && d>=-7) return 0.25; return 0.05;
  }
  const all=[
    ...events.map(x=>({...x,_kind:'event',text:`${x.title} ${x.event_type}`,score:scoreText(query,`${x.title} ${x.event_type}`)*3+temporalEvent(x)*3+clamp(x.importance)+clamp(x.confidence)})),
    ...beliefs.map(x=>({...x,_kind:'belief',text:`${x.subject} ${x.predicate} ${x.object_text}`,score:scoreText(query,`${x.subject} ${x.predicate} ${x.object_text}`)*3+recency(x.updated_at)+clamp(x.confidence)})),
    ...goals.map(x=>({...x,_kind:'goal',text:x.title,score:scoreText(query,x.title)*3+recency(x.updated_at)+clamp(x.priority)})),
    ...threads.map(x=>({...x,_kind:'thread',text:x.topic,score:scoreText(query,x.topic)*3+recency(x.updated_at)+0.6})),
    ...intentions.map(x=>({...x,_kind:'intention',text:x.description,score:scoreText(query,x.description)*3+recency(x.updated_at)+0.8})),
    ...problems.map(x=>({...x,_kind:'problem',text:x.description,score:scoreText(query,x.description)*3+recency(x.updated_at)+0.7})),
  ];
  all.sort((a,b)=>b.score-a.score);
  return all.slice(0,limit);
}

function formatCompanionContext(world,retrieved){
  const pick=(arr,n)=>arr.slice(0,n);
  return [
    `COMPANION WORLD STATE\n${JSON.stringify({
      now:world.now,
      conversation:world.conversation,
      activeEvents:pick(world.events,5),
      activeGoals:pick(world.goals,4),
      pendingIntentions:pick(world.intentions,4),
      openProblems:pick(world.problems,4),
      activeThreads:pick(world.threads,4),
      activeBeliefs:pick(world.beliefs,8),
    })}`,
    `RELEVANT COMPANION MEMORY\n${JSON.stringify(retrieved.map(x=>({kind:x._kind,text:x.text,score:Number(x.score.toFixed(2)),status:x.status||null,startsAt:x.starts_at||null,validUntil:x.valid_until||null,confidence:x.confidence||null})))}`,
    `COMPANION RULES\n- Historical events remain history; never present completed/past events as current.\n- A new instance of the same event type is a distinct event unless evidence links them.\n- Use old memories only when they materially help the current turn.\n- Treat inferred patterns as hypotheses; user statements outrank model inference.\n- Prefer resolving "it/that/again/the previous one" through the active thread/event before global search.\n- Ask only for missing information that materially improves the task.`,
  ].join('\n\n');
}


async function recordAssistantCommitments(userId,text,messageId){
  const db=getDb(); const v=String(text||'');
  const matches=[...v.matchAll(/\b(?:i(?:'ll| will)|let me|i can)\s+([^.!?\n]{4,180})/gi)];
  const now=nowIso();
  const seen=new Set();
  for(const m of matches){
    const description=m[1].trim(); const key=normalizeKey(description);
    if(!key || seen.has(key) || /^(?:help|explain|tell|show|give)\b/i.test(description)) continue;
    seen.add(key);
    const existing=await db.get(`SELECT id FROM assistant_commitments WHERE user_id=? AND status='pending' AND lower(description)=lower(?) LIMIT 1`,userId,description);
    if(!existing) await db.run(`INSERT INTO assistant_commitments(user_id,description,trigger_type,status,source_message_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?)`,userId,description,'next_turn','pending',messageId,now,now);
  }
  return seen.size;
}

module.exports={ingestTurn,buildWorldState,retrieveCompanionContext,formatCompanionContext,findOrCreateEntity,upsertEvent,upsertGoal,upsertIntention,upsertBelief,resolveCompletion,recordAssistantCommitments};
