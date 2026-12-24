const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { findUserById } = require('../lib/users');
const { parseJson } = require('../lib/json');
const { lastCheckin, createCheckin } = require('../repositories/checkins');
const { normalizeProfile } = require('../services/praya');

router.use(requireAuth);
router.post('/', async (req, res) => {
  try {
    const user = await findUserById(req.auth.sub);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    const profile = normalizeProfile(parseJson(user.profile_json, {}));
    if (!profile.proactiveCheckIns || !profile.notifications || profile.quietMode || profile.sleepMode || profile.meetingMode) return res.json({ shouldSend: false });

    const state = parseJson((await require('../services/db').getDb().get('SELECT history_json FROM emotional_states WHERE user_id=?', Number(req.auth.sub)))?.history_json, []);
    const recent = state.slice(-6).map((item) => item.emotion);
    if (!recent.some((emotion) => ['sad', 'lonely', 'stressed'].includes(emotion))) return res.json({ shouldSend: false });

    const latest = await lastCheckin(Number(req.auth.sub));
    if (latest && Date.now() - new Date(latest.created_at).getTime() < 8 * 60 * 60 * 1000) return res.json({ shouldSend: false });

    const message = recent.includes('lonely')
      ? `Hey ${profile.name || 'there'} 💛 Just checking in gently. Has the day felt a little quiet, or are you feeling a bit better now?`
      : recent.includes('stressed')
        ? `Hey ${profile.name || 'there'} 🌿 You seemed pretty stressed earlier. How are things feeling now?`
        : `Hey ${profile.name || 'there'} 💛 You seemed a little low earlier, so I wanted to check in. How are you doing now?`;

    const created = await createCheckin(Number(req.auth.sub), message);
    try { await require('../notifications/service').scheduleNotification({ userId:Number(req.auth.sub), type:'checkin', payload:{message} }); } catch {}
    res.json({ shouldSend: true, ...created });
  } catch (error) {
    res.status(500).json({ error: 'Unable to evaluate a check-in.' });
  }
});

module.exports = router;
