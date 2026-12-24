# Phase 3 — Authentication & Identity Hardening

## Implemented

- Revocable `auth_sessions` table in SQLite.
- JWT-like access tokens now contain a unique `jti`.
- Every login/register creates a persistent session record.
- Auth middleware validates token signature, expiry, JTI, user ID, session existence, revocation and expiration.
- Logout revokes the active session.
- Logout-all revokes every active session for the user.
- Basic in-memory login/register attempt throttling per IP/email key.
- Session metadata records created/last-seen timestamps, IP and user-agent.
- API responses include `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer`.
- Mobile API clears its local token after an authenticated HTTP 401.

## Verification

Security unit test, SQLite auth schema test, and backend JavaScript syntax checks were run in the build terminal. The outputs are reported in the conversation exactly as produced by those commands.
