const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Exercise the exact cookie/session flow used by the deployed web client.
process.env.NODE_ENV = 'production';
process.env.AUTH_SECRET = 'peraia-auth-cookie-test-secret-at-least-32-characters';
process.env.WEB_ORIGINS = 'https://peraia-mvp.vercel.app';
process.env.PERAIA_COOKIE_SAME_SITE = 'lax';

const { connectDb, closeDb } = require('../services/db');
const { createApp } = require('../server');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'peraia-auth-cookie-'));
  let server;
  try {
    await connectDb(path.join(dir, 'auth.sqlite'));
    server = createApp().listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const address = server.address();
    const base = `http://127.0.0.1:${address.port}`;
    const origin = 'https://peraia-mvp.vercel.app';

    const request = (route, options = {}) => {
      const headers = new Headers(options.headers || {});
      headers.set('Origin', origin);
      if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
      return fetch(`${base}${route}`, { ...options, headers });
    };

    const register = await request('/auth/register', {
      method: 'POST',
      headers: { 'X-Peraia-Client': 'web' },
      body: JSON.stringify({ email: 'cookie-test@example.test', password: 'secure-test-password' }),
    });
    assert.equal(register.status, 201, 'registration must succeed and set a web session');
    const registerCookie = register.headers.get('set-cookie') || '';
    assert.match(registerCookie, /peraia_session=/, 'registration must issue the session cookie');
    assert.match(registerCookie, /HttpOnly/i, 'session cookie must be HttpOnly');
    assert.match(registerCookie, /Secure/i, 'production session cookie must be Secure');
    assert.match(registerCookie, /SameSite=Lax/i, 'same-origin Vercel proxy must use SameSite=Lax');
    assert.match(registerCookie, /Path=\//i, 'session cookie must be scoped to the application root');

    const cookie = registerCookie.split(';')[0];
    const workspace = await request('/me', { headers: { Cookie: cookie } });
    assert.equal(workspace.status, 200, 'the issued cookie must authenticate /me');

    const logout = await request('/auth/logout', {
      method: 'POST',
      headers: { Cookie: cookie, 'X-Peraia-Client': 'web' },
      body: '{}',
    });
    assert.equal(logout.status, 200, 'logout must revoke the web session');

    const login = await request('/auth/login', {
      method: 'POST',
      headers: { 'X-Peraia-Client': 'web' },
      body: JSON.stringify({ email: 'cookie-test@example.test', password: 'secure-test-password' }),
    });
    assert.equal(login.status, 200, 'login must succeed after logout');
    const loginCookie = login.headers.get('set-cookie') || '';
    assert.match(loginCookie, /peraia_session=/, 'login must issue a fresh session cookie');
    assert.match(loginCookie, /HttpOnly/i);
    assert.match(loginCookie, /Secure/i);
    assert.match(loginCookie, /SameSite=Lax/i);
    const loginWorkspace = await request('/me', { headers: { Cookie: loginCookie.split(';')[0] } });
    assert.equal(loginWorkspace.status, 200, 'the login cookie must authenticate /me');

    console.log('WEB AUTH COOKIE + SESSION FLOW TEST: PASS');
  } finally {
    if (server) {
      await new Promise(resolve => server.close(resolve));
      server.closeAllConnections?.();
    }
    await closeDb();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(error => {
  console.error(error);
  process.exit(1);
});
