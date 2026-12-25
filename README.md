# Peraia — Web-first AI companion

Peraia is a browser-first conversational companion with one continuous, account-scoped conversation, long-term memory retrieval, emotion-aware response policy, companion-persona settings, and opt-in data export for future fine-tuning work.

The original Expo/React Native client remains in the repository as reference code. Its old direct-provider `/chat` endpoint is intentionally retired (HTTP 410); the supported product entry point on this branch is `web/`.

## Product architecture

```text
Web browser (React + Vite)
  ├─ Peraia email/password account
  │    └─ HttpOnly session cookie
  ├─ Puter account authorization (separate consent)
  │    └─ Puter User-Pays AI access
  └─ Puter.js browser SDK
       └─ Google Gemini 3.5 Flash-Lite only
             provider = google
             fallback = false

Peraia Node/Express API
  └─ one SQLite database (server/data/peraia.sqlite)
       ├─ Peraia users and sessions
       ├─ one canonical lifetime conversation per user
       ├─ every user and assistant message
       ├─ long-term memories and semantic memory
       ├─ companion brain: events, goals, beliefs, routines, commitments
       ├─ hashed Puter identity association
       └─ separate, opt-in training_records table
```

Peraia does not require a Gemini or other model API key and does not host a model. Every user authorizes their own Puter account, and Puter applies its User-Pays allowance to that account. This does not guarantee unlimited free inference: users may reach their Puter allowance and need to wait, upgrade, or pay.

## Gemini-only policy

The browser uses the exact model ID `google/gemini-3.5-flash-lite`, and passes both `provider: "google"` and `fallback: false`. This instructs Puter to return an error when Google cannot serve the selected request rather than silently routing it to a different model provider.

The model ID is verified in Puter's live model catalog. Gemini 3.5 Flash-Lite is the selected cost-efficient Flash-Lite model for this build.

## Data ownership and privacy

- The Peraia backend database—not Puter KV—is the canonical store for chat history and Peraia memory.
- Every message row has both `user_id` and `conversation_id`. All chat and memory routes require a validated Peraia session and use the authenticated user ID, never a user ID supplied by the browser. Cookie-authenticated write requests also require an allowed Origin.
- A unique `user_lifetime_conversations` mapping enforces one lifetime thread per Peraia user. The create-and-merge operation is serialized in a SQLite write transaction to prevent duplicate first-time threads. The first read migrates older conversation records into that canonical thread, reassigns dependent event records, and removes only the now-empty old conversation shells.
- Puter account UUIDs are never stored in plaintext. Peraia stores a SHA-256 digest as a consistency guard against accidental account mismatch. This is not a cryptographic proof of Puter identity; actual AI authorization remains in the user's Puter browser session, and no Puter access token is copied to the Peraia backend.
- Web Peraia sessions are stored in an HttpOnly cookie; no Peraia session token is written to localStorage.
- Conversation history remains in Peraia's database regardless of training consent. A separate training dataset is created only after the user explicitly opts in. It can be exported as JSONL. Turning consent off deletes that user's separate training records but does not delete their conversation history.
- The training table uses composite foreign keys tied to the same `user_id` and `conversation_id` as the source messages, preventing accidental cross-user references at the database layer.
- Account deletion cascades across conversations, memories, training rows, and Puter account links through user-owned foreign keys.

**Fine-tuning boundary:** The training dataset is a consent-gated export-ready corpus. Puter does not fine-tune Gemini 3.5 Flash-Lite for Peraia through this integration. The export can support future evaluation or a separate fine-tuning project where the chosen model provider and license explicitly allow it.

## Memory and personality

New web users complete a first-run profile step for their name, preferred language, interests, and companion style before connecting AI access. Peraia keeps the existing profile, memory engine, semantic retrieval, emotional-state history, relationship state, and Phase 31 Companion Brain. Each web chat request combines the latest conversation turns, relevant earlier messages retrieved from the user's own lifetime conversation, long-term memories ranked by relevance and importance, companion world state and events, and the user's selected companion style: friend, romantic companion, mentor, or calm listener.

Everyday response policy favors short, complete answers and natural curiosity. Peraia can be warm, playful, expressive, and gently confident, but remains transparent that it is AI. It must not claim human consciousness or feelings, simulate jealousy or resentment, guilt users for leaving, or pressure them to keep chatting.

## Proactive check-ins

The existing server worker can deliver reminders and limited proactive check-ins. It scans users in pages instead of silently stopping at the first 500 accounts, avoids overlapping sweeps, and respects quiet hours plus quiet, sleep, meeting, and study modes. Check-ins are limited to at most two per day with a six-hour cooldown and are based on meaningful triggers.

This is not continuous unsupervised chat. The web application currently shows server-delivered messages while a tab is open. Browser push delivery while the tab is closed needs a separate Web Push subscription/service-worker deployment, VAPID credentials, permission UX, and end-to-end testing. AI-generated proactive messages while the user is away would also require a server-side user-authorized inference mechanism; this branch intentionally does not store Puter session tokens on the Peraia server.

## Run locally

Requirements: Node.js 20 or newer, npm, and Python 3 for the existing SQLite tests.

1. Install backend dependencies: `npm --prefix server install`
2. Install web dependencies: `npm --prefix web install`
3. Copy `server/.env.example` to `server/.env` and set a long random `AUTH_SECRET`:

   No Gemini API key is needed.

4. Start the API: `npm run server`
5. Start the website in another terminal: `npm run web`
6. Open `http://localhost:5173`, sign in to Peraia, then authorize the Puter account requested by Peraia.

## Build and deployment

- Web production build: `npm run build:web`
- Web preview: `npm run preview:web`
- API start: `npm run server`
- Server tests: `npm --prefix server run check`
- Web ownership/migration regression test: `npm --prefix server run test:web`

Set `VITE_API_BASE_URL` at web build time. On the API set `NODE_ENV=production`, a long random `AUTH_SECRET`, exact `WEB_ORIGINS`, and `PERAIA_COOKIE_SAME_SITE=lax` for same-site deployment. Use `none` only for truly cross-site hosts with HTTPS on both ends. Put both services behind HTTPS and use persistent storage for SQLite during development/pilot.

## Market-launch checklist

SQLite is appropriate for development and a single-instance pilot, but it is not the recommended database for a multi-instance public service. Before market launch, migrate the repository layer to managed PostgreSQL, add encrypted automated backups and restore drills, central monitoring/alerting, durable background workers, abuse/rate controls, email verification/password reset, deletion/export workflows, formal privacy terms and data-retention policy, a production Web Push path if desired, and independent security/privacy review.

Do not advertise 24/7 availability, unlimited free Gemini usage, or human-equivalent emotional consciousness. Those claims are not provided by this architecture.
