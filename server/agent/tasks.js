const { getDb } = require('../services/db');
const { scheduleNotification, cancelNotification } = require('../notifications/service');
const { nextRecurringOccurrence } = require('./time');

function safeJson(value, fallback = {}) {
  try { return JSON.parse(value || ''); } catch { return fallback; }
}

async function createAgentTask({ userId, conversationId, type='reminder', title='', message='', scheduledFor, timeZone='UTC', recurrence=null, status='scheduled', sourceMessageId=null, metadata={} }) {
  const db = getDb();
  const now = new Date().toISOString();
  const result = await db.run(
    `INSERT INTO agent_tasks(user_id,conversation_id,task_type,title,message,scheduled_for,time_zone,recurrence_json,status,source_message_id,metadata_json,created_at,updated_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    userId, conversationId || null, type, String(title || '').slice(0,120), String(message || '').slice(0,500),
    new Date(scheduledFor).toISOString(), String(timeZone || 'UTC'), JSON.stringify(recurrence || null), status,
    sourceMessageId || null, JSON.stringify(metadata || {}), now, now,
  );
  const task = await getAgentTask(userId, result.lastID);
  if (status === 'scheduled') {
    try {
      const job = await scheduleNotification({
        userId,
        type,
        payload: { taskId: task.id, conversationId: conversationId || null, message: task.message, title: task.title || (type === 'scheduled_message' ? 'Peraia' : 'Peraia reminder') },
        scheduledFor: task.scheduled_for,
        taskId: task.id,
      });
      await db.run('UPDATE agent_tasks SET notification_job_id=?,updated_at=? WHERE id=? AND user_id=?', job.id, new Date().toISOString(), task.id, userId);
      return getAgentTask(userId, task.id);
    } catch (error) {
      await db.run("UPDATE agent_tasks SET status='cancelled',updated_at=? WHERE id=? AND user_id=?", new Date().toISOString(), task.id, userId);
      throw error;
    }
  }
  return task;
}

async function getAgentTask(userId, id) {
  return getDb().get('SELECT * FROM agent_tasks WHERE id=? AND user_id=?', Number(id), userId);
}

async function listAgentTasks(userId, { includeCompleted=false }={}) {
  const statusClause = includeCompleted ? '' : "AND status IN ('proposed','scheduled','processing')";
  return getDb().all(`SELECT * FROM agent_tasks WHERE user_id=? ${statusClause} ORDER BY scheduled_for ASC, id DESC LIMIT 50`, userId);
}

async function updateAgentTask(userId, id, patch={}) {
  const db = getDb();
  const task = await getAgentTask(userId, id);
  if (!task) throw Object.assign(new Error('Task not found.'), { code:'TASK_NOT_FOUND' });
  if (!['proposed','scheduled','processing'].includes(task.status)) throw Object.assign(new Error('Task is no longer editable.'), { code:'TASK_NOT_EDITABLE' });

  const message = patch.message !== undefined ? String(patch.message).slice(0,500) : task.message;
  const title = patch.title !== undefined ? String(patch.title).slice(0,120) : task.title;
  const scheduledFor = patch.scheduledFor ? new Date(patch.scheduledFor).toISOString() : task.scheduled_for;
  const recurrence = patch.recurrence !== undefined ? patch.recurrence : safeJson(task.recurrence_json, null);
  const timeZone = patch.timeZone || task.time_zone;
  const now = new Date().toISOString();

  if (patch.scheduledFor && new Date(scheduledFor).getTime() <= Date.now() + 5000) throw new Error('The updated task time must be in the future.');
  let replacementJob;
  try {
    replacementJob = await scheduleNotification({
      userId,
      type: task.task_type,
      payload: { taskId: id, conversationId: task.conversation_id, message, title: title || 'Peraia' },
      scheduledFor,
      taskId: id,
    });
    await db.run(`UPDATE agent_tasks SET title=?,message=?,scheduled_for=?,time_zone=?,recurrence_json=?,status='scheduled',updated_at=?,notification_job_id=? WHERE id=? AND user_id=?`,
      title, message, scheduledFor, timeZone, JSON.stringify(recurrence || null), now, replacementJob.id, id, userId);
    if (task.notification_job_id) await cancelNotification(userId, task.notification_job_id);
  } catch (error) {
    if (replacementJob?.id) await cancelNotification(userId, replacementJob.id).catch(() => {});
    throw error;
  }
  return getAgentTask(userId, id);
}

async function cancelAgentTask(userId, id) {
  const db = getDb();
  const task = await getAgentTask(userId, id);
  if (!task) throw Object.assign(new Error('Task not found.'), { code:'TASK_NOT_FOUND' });
  if (task.notification_job_id) await cancelNotification(userId, task.notification_job_id);
  await db.run(`UPDATE agent_tasks SET status='cancelled',updated_at=? WHERE id=? AND user_id=?`, new Date().toISOString(), id, userId);
  return getAgentTask(userId, id);
}

async function activateProposedTask(userId, id) {
  const task = await getAgentTask(userId, id);
  if (!task || task.status !== 'proposed') throw Object.assign(new Error('Proposed task not found.'), { code:'TASK_NOT_FOUND' });
  return updateAgentTask(userId, id, { scheduledFor: task.scheduled_for, recurrence: safeJson(task.recurrence_json, null) });
}

async function markTaskProcessing(taskId) {
  await getDb().run("UPDATE agent_tasks SET status='processing',updated_at=? WHERE id=? AND status='scheduled'", new Date().toISOString(), taskId);
}

async function markTaskDelivered(taskId) {
  await getDb().run("UPDATE agent_tasks SET status='completed',last_delivered_at=?,updated_at=? WHERE id=?", new Date().toISOString(), new Date().toISOString(), taskId);
}

async function scheduleNextOccurrence(task) {
  const recurrence = safeJson(task.recurrence_json, null);
  const next = nextRecurringOccurrence(task.scheduled_for, recurrence, task.time_zone);
  if (!next || next.getTime() <= Date.now()) return null;
  const db = getDb();
  const now = new Date().toISOString();
  const updated = await db.run(`UPDATE agent_tasks SET status='scheduled',scheduled_for=?,last_delivered_at=?,updated_at=? WHERE id=? AND status='processing'`, next.toISOString(), task.last_delivered_at || now, now, task.id);
  if (!updated.changes) return null;
  const job = await scheduleNotification({
    userId: task.user_id,
    type: task.task_type,
    payload: { taskId: task.id, conversationId: task.conversation_id, message: task.message, title: task.title || 'Peraia' },
    scheduledFor: next.toISOString(),
    taskId: task.id,
  });
  await db.run('UPDATE agent_tasks SET notification_job_id=?,updated_at=? WHERE id=?', job.id, new Date().toISOString(), task.id);
  return getAgentTask(task.user_id, task.id);
}

async function markTaskMessageDelivered(taskId, text) {
  const db = getDb();
  const task = await db.get('SELECT metadata_json FROM agent_tasks WHERE id=?', taskId);
  let metadata = {};
  try { metadata = JSON.parse(task?.metadata_json || '{}'); } catch {}
  metadata.lastDeliveryText = String(text || '').slice(0, 2000);
  await db.run('UPDATE agent_tasks SET last_delivered_at=?,metadata_json=?,updated_at=? WHERE id=?', new Date().toISOString(), JSON.stringify(metadata), new Date().toISOString(), taskId);
  return metadata.lastDeliveryText;
}

async function getLastDeliveryText(task) {
  const metadata = safeJson(task?.metadata_json, {});
  return typeof metadata.lastDeliveryText === 'string' ? metadata.lastDeliveryText : '';
}

module.exports = { createAgentTask, getAgentTask, listAgentTasks, updateAgentTask, cancelAgentTask, activateProposedTask, markTaskProcessing, markTaskDelivered, markTaskMessageDelivered, getLastDeliveryText, scheduleNextOccurrence };
