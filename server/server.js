const express = require('express');
const cors = require('cors');
const config = require('./config');
const { connectDb, closeDb, getDb } = require('./services/db');

const authRoutes = require('./routes/auth');
const profileRoutes = require('./routes/profile');
const conversationRoutes = require('./routes/conversations');
const memoryRoutes = require('./routes/memory');
const emotionRoutes = require('./routes/emotion');
const checkinRoutes = require('./routes/checkins');
const systemRoutes = require('./routes/system');
const relationshipRoutes = require('./routes/relationship');
const settingsRoutes = require('./routes/settings');
const privacyRoutes = require('./routes/privacy');
const agentRoutes = require('./routes/agent');
const notificationRoutes = require('./routes/notifications');
const puterChatRoutes = require('./routes/puterChat');
const trainingRoutes = require('./routes/training');
const puterLinkRoutes = require('./routes/puterLink');
const { runWorker } = require('./notifications/service');
const { evaluateUser } = require('./proactive/engine');
const { scheduleNotification } = require('./notifications/service');
const { saveMessage } = require('./repositories/messages');
const { updateConversationTimestamp } = require('./repositories/conversations');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  const allowedOrigins = String(process.env.WEB_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',').map(value => value.trim()).filter(Boolean);
  app.use(cors({
    origin(origin, callback) {
      if (!origin || process.env.NODE_ENV !== 'production' || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error('Origin is not allowed by the Peraia API.'));
    },
    credentials: true,
  }));
  app.use((req, res, next) => {
    const unsafeMethod = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
    const usesCookieSession = String(req.headers.cookie || '').includes('peraia_session=');
    if (unsafeMethod && usesCookieSession) {
      const origin = req.get('origin');
      if (!origin || !allowedOrigins.includes(origin)) {
        return res.status(403).json({ error: 'Origin validation failed for this session.' });
      }
    }
    return next();
  });
  app.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  app.use(systemRoutes);
  app.use('/auth', authRoutes);
  app.use('/me', profileRoutes);
  app.use('/profile', profileRoutes);
  app.use('/conversations', conversationRoutes);
  app.use('/memory', memoryRoutes);
  app.use('/emotion', emotionRoutes);
  app.use('/chat', (req, res) => res.status(410).json({ error: 'The legacy direct-provider chat endpoint is retired. Use the Peraia web client and Puter-authenticated Gemini endpoint.' }));
  app.use('/puter-chat', puterChatRoutes);
  app.use('/training', trainingRoutes);
  app.use('/puter-link', puterLinkRoutes);
  app.use('/check-in', checkinRoutes);
  app.use('/relationship', relationshipRoutes);
  app.use('/settings', settingsRoutes);
  app.use('/privacy', privacyRoutes);
  app.use('/agent', agentRoutes);
  app.use('/notifications', notificationRoutes);

  return app;
}

async function start() {
  await connectDb(config.sqlitePath);
  const app = createApp();
  const worker = await runWorker({ dispatcher: async (job) => {
    if (job.job_type === 'reminder' || job.job_type === 'alarm' || job.job_type === 'timer' || job.job_type === 'proactive-checkin') {
      const payload = JSON.parse(job.payload_json || '{}');
      let conversationId = Number(payload.conversationId);
      if (!Number.isInteger(conversationId)) {
        const latest = await getDb().get('SELECT id FROM conversations WHERE user_id=? ORDER BY updated_at DESC LIMIT 1', job.user_id);
        conversationId = Number(latest?.id);
      }
      if (!Number.isInteger(conversationId)) throw new Error('Notification conversation is missing.');
      const prefix = job.job_type === 'timer' ? 'Timer' : job.job_type === 'alarm' ? 'Alarm' : job.job_type === 'reminder' ? 'Reminder' : '';
      const text = prefix ? `${prefix}: ${String(payload.message || 'You asked me to remember this.')}` : String(payload.message || 'Just checking in.');
      await saveMessage(job.user_id, conversationId, 'assistant', text, 'supportive', job.job_type === 'proactive-checkin' ? 'companion-proactive' : 'chat-reminder', { notificationJobId: job.id, proactiveReason: payload.reason || null });
      await updateConversationTimestamp(job.user_id, conversationId, new Date().toISOString());
      if (job.job_type === 'proactive-checkin') {
        const tokens = await getDb().all('SELECT expo_push_token FROM device_tokens WHERE user_id=? AND enabled=1', job.user_id);
        if (tokens.length) {
          const messages = tokens.map((tt) => ({ to:tt.expo_push_token, title: payload.title || 'Peraia', body: text, data: payload.data || {} }));
          const response = await fetch('https://exp.host/--/api/v2/push/send', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(messages) });
          if (!response.ok) throw new Error(`Expo push failed (${response.status})`);
          const result = await response.json();
          const errors = (result.data || []).filter((ticket) => ticket.status === 'error');
          if (errors.length) throw new Error(`Expo push rejected notification: ${errors.map((ticket) => ticket.message || ticket.details?.error || 'unknown error').join('; ')}`);
        }
      }
      return;
    }
    const tokens = await getDb().all('SELECT expo_push_token FROM device_tokens WHERE user_id=? AND enabled=1', job.user_id);
    if (!tokens.length) throw new Error('No enabled phone notification token is registered.');
    const payload = JSON.parse(job.payload_json || '{}');
    const messages = tokens.map((t) => ({ to:t.expo_push_token, title: payload.title || 'Peraia', body: payload.message || 'A gentle check-in from Peraia.', data: payload.data || {} }));
    const response = await fetch('https://exp.host/--/api/v2/push/send', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(messages) });
    if (!response.ok) throw new Error(`Expo push failed (${response.status})`);
    const result = await response.json();
    const errors = (result.data || []).filter((ticket) => ticket.status === 'error');
    if (errors.length) throw new Error(`Expo push rejected notification: ${errors.map((ticket) => ticket.message || ticket.details?.error || 'unknown error').join('; ')}`);
  }, once:false });
  let proactiveSweepRunning = false;
  const runProactiveSweep = async () => {
    if (proactiveSweepRunning) return;
    proactiveSweepRunning = true;
    let scanned = 0;
    try {
      const batchSize = Math.max(1, Math.min(500, Number(process.env.PROACTIVE_BATCH_SIZE || 200)));
      let cursor = 0;
      while (true) {
        const users = await getDb().all(
          'SELECT id FROM users WHERE id>? ORDER BY id ASC LIMIT ?',
          cursor,
          batchSize,
        );
        if (!users.length) break;
        for (const user of users) {
          cursor = Number(user.id);
          try {
            const decision = await evaluateUser(user.id);
            if (decision.shouldAct) {
              await scheduleNotification({
                userId: user.id,
                type: 'proactive-checkin',
                payload: {
                  message: decision.message,
                  reason: decision.reason,
                  eventId: decision.eventId || null,
                  conversationId: decision.conversationId || null,
                },
              });
            }
          } catch (error) {
            console.warn(`[proactive] User ${user.id} was skipped:`, error.message);
          }
        }
        scanned += users.length;
      }
      console.info(`[proactive] Sweep complete; scanned ${scanned} users.`);
    } catch (error) {
      console.error('[proactive] Sweep failed:', error.message);
    } finally {
      proactiveSweepRunning = false;
    }
  };
  const proactiveTimer = setInterval(
    () => { void runProactiveSweep(); },
    Math.max(60_000, Number(process.env.PROACTIVE_SWEEP_INTERVAL_MS || 15 * 60 * 1000)),
  );
  void runProactiveSweep();
  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`✨ Peraia backend running on http://0.0.0.0:${config.port}`);
    console.log(`🗃️ SQLite: ${config.sqlitePath}`);
    console.log('🤖 Web AI: Puter.js → Google Gemini 3.5 Flash-Lite (no provider fallback)');
  });

  const shutdown = async () => {
    if (worker && typeof worker === 'object' && worker.close) worker.close(); else if (worker) clearInterval(worker);
    clearInterval(proactiveTimer);
    server.close(async () => {
      await closeDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  start().catch((error) => {
    console.error('❌ Peraia backend failed to start');
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { createApp, start };
