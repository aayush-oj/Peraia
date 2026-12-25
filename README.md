# Peraia — Single-account AI companion

Peraia uses one Peraia account for registration, sign-in, profile, conversations and memories. A separate Puter account is no longer required by the web application.

## Architecture

```text
Peraia Web (React + TypeScript)
  └─ Peraia email/password account
       └─ HttpOnly session cookie
            └─ Node.js / Express API
                 ├─ Authentication and session validation
                 ├─ Chat orchestration and safety checks
                 ├─ Memory and Companion Brain
                 └─ Server-side AI provider gateway
                      ├─ Ollama (optional local model)
                      ├─ Gemini API (optional server key)
                      └─ Other configured providers

Supabase PostgreSQL (production source of truth)
  ├─ Users and password hashes
  ├─ Auth sessions and revocation
  ├─ One lifetime conversation per user
  ├─ User and assistant messages
  ├─ Profiles, preferences and memories
  ├─ Companion events, goals and reminders
  └─ Separate opt-in training records
```

## Account and data ownership

- Registration and login are handled by Peraia. There is one account and one login flow.
- Passwords are stored as salted scrypt hashes, never as plaintext.
- Web sessions use an HttpOnly cookie. Session records and revocation state are stored in PostgreSQL.
- Every chat request is authorized from the Peraia session. User IDs and profile data are read from the database, not trusted from the browser.
- Each user has one canonical lifetime conversation. Both user messages and assistant replies are saved in Peraia's database.
- Existing Peraia accounts, messages, memories and historical Puter link rows are preserved. Puter is no longer required by the web application.
- Training data remains opt-in and separate from permanent conversation history.

## AI providers

Peraia's chat API runs on the server. Configure at least one server-side provider to receive model-generated answers.

### Local Ollama

Set these environment variables on the API server:

```env
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=llama3.2:3b
OLLAMA_TIMEOUT_MS=120000
```

The example address is for local development only. On Vercel, localhost points to the serverless function container, not your personal computer. For production, use a secured private network or authenticated gateway to reach a separately hosted Ollama instance. Never expose an unauthenticated Ollama port publicly.

### Gemini or other hosted providers

Configure server-side API credentials, for example `GEMINI_API_KEY`. Never place provider secrets into frontend code or `VITE_*` variables.

If no model provider is configured, authentication and chat storage still work. Peraia saves the message and returns a clearly identifiable local fallback until a model endpoint is configured; users are not asked to create a second provider account.

## Run locally

Requirements: Node.js 20+, npm and Python 3 for SQLite regression tests.

1. Install backend dependencies: `npm --prefix server install`.
2. Install web dependencies: `npm --prefix web install`.
3. Copy `server/.env.example` to `server/.env` and set a random `AUTH_SECRET` of at least 32 characters.
4. Start the API: `npm run server`.
5. Start the web app: `npm run web`.
6. Open `http://localhost:5173`, create one Peraia account and use the same account for future sign-ins.

## Verification

- Web build: `npm run build:web`
- Backend regression suite: `npm --prefix server run check`
- Single-account and persistent chat test: `npm --prefix server run test:single-account`

Production should use Supabase PostgreSQL as its source of truth, automated backups with restore tests, rotated private bridge credentials, and a secured/reachable AI provider endpoint.
