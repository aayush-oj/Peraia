const router = require('express').Router();
const { getDb } = require('../services/db');
const { hashPassword, verifyPassword, createAccessToken } = require('../services/security');
const { requireAuth } = require('../middleware/auth');
const { checkAuthRateLimit, clearAuthAttempts } = require('../services/authRateLimit');
const config = require('../config');
const { findUserByEmail, toUser } = require('../lib/users');

const COOKIE_SAME_SITE = (() => {
  const configured = String(process.env.PERAIA_COOKIE_SAME_SITE || 'lax').toLowerCase();
  return ['lax', 'strict', 'none'].includes(configured) ? configured : 'lax';
})();

function sendSession(req, res, session, user, status = 200) {
  const response = { expiresAt: session.expiresAt, user: toUser(user) };
  if (req.get('x-peraia-client') === 'web') {
    const production = process.env.NODE_ENV === 'production';
    res.cookie('peraia_session', session.token, {
      httpOnly: true,
      secure: production,
      sameSite: COOKIE_SAME_SITE,
      path: '/',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
  } else {
    response.token = session.token;
  }
  return res.status(status).json(response);
}

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();
const validPassword = (value) => String(value || '').length >= 8 && String(value || '').length <= 128;

router.post('/register', async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || '');
    if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (!validPassword(password)) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    const limiter = checkAuthRateLimit(req, email);
    if (!limiter.allowed) return res.status(429).json({ error: 'Too many authentication attempts. Try again later.', retryAfter: limiter.retryAfter });

    if (await findUserByEmail(email)) return res.status(409).json({ error: 'An account with that email already exists.' });

    const now = new Date().toISOString();
    const result = await getDb().run(
      'INSERT INTO users(email,password_hash,created_at,updated_at,profile_json,onboarding_json) VALUES(?,?,?,?,?,?)',
      email, hashPassword(password), now, now, '{}', '{"completed":false}',
    );
    await getDb().run(
      'INSERT INTO user_profiles(user_id,created_at,updated_at) VALUES(?,?,?)',
      result.lastID, now, now,
    );
    await getDb().run(
      'INSERT INTO user_preferences(user_id,updated_at) VALUES(?,?)',
      result.lastID, now,
    );
    await getDb().run(
      'INSERT INTO user_onboarding(user_id,completed,answers_json) VALUES(?,?,?)',
      result.lastID, 0, '{}',
    );
    await getDb().run(
      'INSERT INTO relationship_state(user_id,updated_at) VALUES(?,?)',
      result.lastID, now,
    );
    await getDb().run(
      'INSERT INTO notification_preferences(user_id,updated_at) VALUES(?,?)',
      result.lastID, now,
    );
    const user = await require('../lib/users').findUserById(result.lastID);
    const session = createAccessToken(result.lastID, config.authSecret);
    await getDb().run(
      'INSERT INTO auth_sessions(user_id,token_id,created_at,expires_at,last_seen_at,ip_address,user_agent) VALUES(?,?,?,?,?,?,?)',
      result.lastID, session.tokenId, now, session.expiresAt, now, req.ip || null, String(req.get('user-agent') || '').slice(0, 500),
    );
    clearAuthAttempts(req, email);
    return sendSession(req, res, session, user, 201);
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Unable to create the account.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || '');
    const limiter = checkAuthRateLimit(req, email);
    if (!limiter.allowed) return res.status(429).json({ error: 'Too many authentication attempts. Try again later.', retryAfter: limiter.retryAfter });
    const user = await findUserByEmail(email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }
    const session = createAccessToken(user.id, config.authSecret);
    const now = new Date().toISOString();
    await getDb().run(
      'INSERT INTO auth_sessions(user_id,token_id,created_at,expires_at,last_seen_at,ip_address,user_agent) VALUES(?,?,?,?,?,?,?)',
      user.id, session.tokenId, now, session.expiresAt, now, req.ip || null, String(req.get('user-agent') || '').slice(0, 500),
    );
    clearAuthAttempts(req, email);
    return sendSession(req, res, session, user);
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Unable to sign in.' });
  }
});

router.post('/logout', requireAuth, async (req, res) => {
  await getDb().run('UPDATE auth_sessions SET revoked_at=? WHERE id=?', new Date().toISOString(), req.sessionId);
  res.clearCookie('peraia_session', { path: '/', httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: COOKIE_SAME_SITE });
  res.json({ ok: true });
});

router.post('/logout-all', requireAuth, async (req, res) => {
  await getDb().run('UPDATE auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL', new Date().toISOString(), Number(req.auth.sub));
  res.clearCookie('peraia_session', { path: '/', httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: COOKIE_SAME_SITE });
  res.json({ ok: true });
});

module.exports = router;
