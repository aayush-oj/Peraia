const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { findUserById, toUser } = require('../lib/users');
const { updateProfile, updateOnboardingDraft } = require('../repositories/profile');

router.use(requireAuth);


router.patch('/onboarding', async (req, res) => {
  try {
    const step = Number(req.body?.step);
    if (!Number.isInteger(step) || step < 1 || step > 4) return res.status(400).json({ error: 'Invalid onboarding step.' });
    const allowed = ['name','language','interests','communicationStyle','companionshipGoals','personalization'];
    const draft = {};
    for (const key of allowed) if (req.body?.answers && Object.prototype.hasOwnProperty.call(req.body.answers, key)) draft[key] = req.body.answers[key];
    const result = await updateOnboardingDraft(req.auth.sub, draft, step);
    res.json({ onboarding: result });
  } catch (error) {
    res.status(500).json({ error: 'Unable to save onboarding progress.' });
  }
});

router.get('/', async (req, res) => {
  const user = await findUserById(req.auth.sub);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  res.json({ user: toUser(user) });
});

router.put('/', async (req, res) => {
  try {
    const profile = await updateProfile(req.auth.sub, req.body?.profile || {});
    if (!profile.profile.name) return res.status(400).json({ error: 'Your name is required.' });
    res.json({ user: profile });
  } catch (error) {
    res.status(500).json({ error: 'Unable to save your profile.' });
  }
});

module.exports = router;
