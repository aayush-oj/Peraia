const crypto = require('crypto');

const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  try {
    const [salt, expectedHex] = String(stored || '').split(':');
    if (!salt || !expectedHex) return false;
    const actual = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function createTokenId() {
  return crypto.randomBytes(24).toString('hex');
}

function sign(payload, secret) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'PRAYA' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${signature}`;
}

function verifyToken(token, secret) {
  const [header, body, signature] = String(token || '').split('.');
  if (!header || !body || !signature) throw new Error('Invalid token');

  const expected = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new Error('Invalid token');

  const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) throw new Error('Token expired');
  if (!payload.sub || !payload.jti) throw new Error('Invalid token claims');
  return payload;
}

function createAccessToken(userId, secret, tokenId = createTokenId()) {
  const now = Math.floor(Date.now() / 1000);
  return {
    token: sign({ sub: String(userId), jti: tokenId, iat: now, exp: now + TOKEN_TTL_SECONDS }, secret),
    tokenId,
    expiresAt: new Date((now + TOKEN_TTL_SECONDS) * 1000).toISOString(),
  };
}

module.exports = {
  hashPassword,
  verifyPassword,
  createAccessToken,
  verifyToken,
  createTokenId,
  TOKEN_TTL_SECONDS,
};
