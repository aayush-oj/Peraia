const { generateWithFailover } = require('../services/providers');
const { getDb } = require('../services/db');

function extractJson(text) {
  const raw = String(text || '').trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1] : raw;
  try { return JSON.parse(candidate); } catch {}
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(candidate.slice(start, end + 1)); } catch {}
  }
  return null;
}

function clean(value, max = 500) {
  return String(value || '').trim().slice(0, max);
}

async function loadAgentContext(userId, conversationId) {
  const db = getDb();
  const [tasks, messages] = await Promise.all([
    db.all(`SELECT id,task_type,title,message,scheduled_for,time_zone,recurrence_json,status,updated_at
            FROM agent_tasks
            WHERE user_id=? AND status IN ('proposed','scheduled')
            ORDER BY scheduled_for ASC, id DESC LIMIT 20`, userId),
    db.all(`SELECT role,text,created_at FROM messages WHERE user_id=? AND conversation_id=? ORDER BY id DESC LIMIT 12`, userId, conversationId),
  ]);
  return {
    pendingTasks: tasks.map((row) => ({
      id: row.id,
      type: row.task_type,
      title: row.title,
      message: row.message,
      scheduledFor: row.scheduled_for,
      timeZone: row.time_zone,
      recurrence: safeJson(row.recurrence_json, null),
      status: row.status,
    })),
    recentMessages: messages.reverse().map((row) => ({ role: row.role, content: row.text })),
  };
}

function safeJson(value, fallback) {
  try { return JSON.parse(value || ''); } catch { return fallback; }
}

function isExecutablePlan(plan) {
  if (!plan || !['create','update','propose'].includes(plan.action)) return true;
  if (!plan.scheduledFor) return plan.action === 'update';
  const time = new Date(plan.scheduledFor);
  if (Number.isNaN(time.getTime()) || time.getTime() <= Date.now() + 5000) return false;
  if (plan.recurrence && !['daily','weekly','monthly','yearly'].includes(String(plan.recurrence.frequency || '').toLowerCase())) return false;
  return true;
}

function normalizePlan(plan) {
  if (!plan || typeof plan !== 'object') return { action: 'none' };
  const allowed = new Set(['none', 'create', 'propose', 'update', 'cancel']);
  const action = allowed.has(String(plan.action || '').toLowerCase()) ? String(plan.action).toLowerCase() : 'none';
  const type = plan.type === 'scheduled_message' ? 'scheduled_message' : 'reminder';
  const recurrence = plan.recurrence && typeof plan.recurrence === 'object' ? {
    frequency: clean(plan.recurrence.frequency, 20).toLowerCase(),
    interval: Math.max(1, Math.min(365, Number(plan.recurrence.interval || 1))),
    until: plan.recurrence.until ? clean(plan.recurrence.until, 40) : null,
  } : null;
  return {
    action,
    type,
    targetTaskId: Number.isInteger(Number(plan.targetTaskId)) ? Number(plan.targetTaskId) : null,
    title: clean(plan.title, 120),
    message: clean(plan.message, 500),
    scheduledFor: clean(plan.scheduledFor, 40),
    timeZone: clean(plan.timeZone || 'UTC', 80),
    recurrence,
    confidence: Math.max(0, Math.min(1, Number(plan.confidence || 0))),
    reason: clean(plan.reason, 200),
  };
}

async function planAgentAction({ userId, conversationId, message, clientTimeZone = 'UTC', clientNow = null }) {
  const context = await loadAgentContext(userId, conversationId);
  const now = clientNow && !Number.isNaN(new Date(clientNow).getTime()) ? new Date(clientNow) : new Date();
  const plannerPrompt = `You are Peraia's private server-side task planner. You do NOT write the user-facing response. Return ONLY valid JSON.

Your job is to detect whether the newest user message asks Peraia to schedule, edit, delete, or propose a future task.
Supported task types:
- reminder: remind the user about an event or task at a future time.
- scheduled_message: send a message into the user's Peraia chat at a future time.

Important behavior:
1. Explicit requests to remind, schedule, remember at a time, send me a message later, in X minutes/hours, at 7 PM, tomorrow at 8, etc. should become action=create.
2. Explicit edits such as change/move/reschedule/postpone/earlier/later should become action=update and target the best matching existing task.
3. Explicit deletion/cancellation such as cancel/delete/remove/stop the reminder should become action=cancel.
4. If the user is merely discussing a meaningful future event (birthday, anniversary, travel, appointment, medical event, office time, lunch/dinner, bath, movie, friend/family time, study/work time, etc.) WITHOUT directly asking to schedule it, become action=propose. Peraia should later naturally offer to set a reminder.
5. Do NOT propose reminders for every incidental date/time mention. Only meaningful future events where a reminder would plausibly help.
6. If the user says yes/okay/do it/set it after a previous proposal, use the pending proposed task as the target and become action=create.
7. For relative time, calculate scheduledFor using the supplied CURRENT TIME and timezone. For absolute time/date, calculate the correct future ISO timestamp. Never invent missing time information.
8. For recurring tasks, return recurrence such as {"frequency":"daily|weekly|monthly|yearly","interval":1,"until":null}.
9. Never schedule anything in the past. If the time is ambiguous, use action=none unless the conversation context clearly resolves it.
10. The actual task message should preserve what the user asked to receive. For scheduled_message, message is the message Peraia should deliver. For reminder, message is what Peraia should remind them about.
11. Return confidence between 0 and 1.

CURRENT TIME: ${now.toISOString()}
USER TIMEZONE: ${clientTimeZone}
USER MESSAGE: ${JSON.stringify(message)}
PENDING TASKS: ${JSON.stringify(context.pendingTasks)}
RECENT CONVERSATION: ${JSON.stringify(context.recentMessages)}

JSON shape:
{"action":"none|create|propose|update|cancel","type":"reminder|scheduled_message","targetTaskId":null,"title":"","message":"","scheduledFor":"","timeZone":"${clientTimeZone}","recurrence":null,"confidence":0,"reason":""}`;

  try {
    const result = await generateWithFailover({
      systemPrompt: plannerPrompt,
      messages: [{ role: 'user', content: message }],
      db: getDb(),
    });
    const plan = normalizePlan(extractJson(result.reply));
    if (!isExecutablePlan(plan)) return { action:'none', confidence:0, reason:'invalid_or_past_time', provider:result.provider, failures:result.failures || [], context };
    return { ...plan, provider: result.provider, failures: result.failures || [], context };
  } catch (error) {
    return { action: 'none', confidence: 0, error: error.message, context };
  }
}

module.exports = { planAgentAction, normalizePlan, isExecutablePlan };
