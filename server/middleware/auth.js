const { verifyToken } = require('../services/security');
const { getDb } = require('../services/db');
const config = require('../config');

async function requireAuth(req, res, next) {
  const header = String(req.headers.authorization || '');
  let token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) {
    const cookie = String(req.headers.cookie || '').split(';').map(value => value.trim());
    const sessionCookie = cookie.find(value => value.startsWith('peraia_session='));
    if (sessionCookie) {
      try { token = decodeURIComponent(sessionCookie.slice('peraia_session='.length)); } catch { token = ''; }
    }
  }
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  try {
    const claims = verifyToken(token, config.authSecret);
    const session = await getDb().get(
      `SELECT id, user_id, expires_at, revoked_at FROM auth_sessions WHERE token_id=? AND user_id=?`,
      claims.jti,
      Number(claims.sub),
    );

    if (!session) return res.status(401).json({ error: 'Session not found' });
    if (session.revoked_at) return res.status(401).json({ error: 'Session revoked' });
    if (new Date(session.expires_at).getTime() <= Date.now()) return res.status(401).json({ error: 'Session expired' });

    await getDb().run('UPDATE auth_sessions SET last_seen_at=? WHERE id=?', new Date().toISOString(), session.id);
    req.auth = claims;
    req.sessionId = session.id;
    next();
  } catch (error) {
    return res.status(401).json({ error: error.message || 'Invalid session' });
  }
}

module.exports = { requireAuth };
