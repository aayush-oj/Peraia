const buckets = new Map();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;

function keyFor(req, email) {
  const ip = String(req.ip || req.socket?.remoteAddress || 'unknown');
  return `${ip}|${String(email || '').toLowerCase()}`;
}

function checkAuthRateLimit(req, email) {
  const key = keyFor(req, email);
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { attempts: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, remaining: MAX_ATTEMPTS - 1 };
  }
  if (existing.attempts >= MAX_ATTEMPTS) {
    return { allowed: false, retryAfter: Math.ceil((existing.resetAt - now) / 1000) };
  }
  existing.attempts += 1;
  return { allowed: true, remaining: MAX_ATTEMPTS - existing.attempts };
}

function clearAuthAttempts(req, email) {
  buckets.delete(keyFor(req, email));
}

function resetForTests() {
  buckets.clear();
}

module.exports = { checkAuthRateLimit, clearAuthAttempts, resetForTests, MAX_ATTEMPTS, WINDOW_MS };
