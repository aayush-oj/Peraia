# Peraia — Web-first AI Companion

Peraia is moving to a browser-first product. The original Expo/React Native client remains in the repository for compatibility; the primary new experience lives in `web/`.

## Web architecture

```text
Browser (React + Vite)
  ├── Peraia email/password session (HttpOnly cookie)
  ├── Puter.js account authorization (separate user consent)
  └── Google Gemini 3.5 Flash-Lite through Puter.js
             │
             ├── Browser -> Puter: AI inference, user-pays allowance
             │              Google provider is pinned; fallback=false
             │
             └── Browser -> Peraia API (authenticated)
                            └── SQLite (single server database)
                                ├── one canonical lifetime conversation per user
                                ├── every user/assistant message
                                ├── long-term and semantic memories
                                ├── companion world state / events / goals
                                └── separate consent-gated training_records
```

Peraia never stores a Gemini API key. Each person authorizes their own Puter account in the browser. Puter manages AI access and applies its per-account allowance and billing. The allowance is not unlimited or guaranteed to remain free; a user may need to upgrade or pay after the allowance is exhausted.

### Gemini-only model policy

The browser is pinned to `google/gemini-3.5-flash-lite`, with `provider: "google"` and `fallback: false`. If Google does not serve the requested model, Peraia displays an error rather than silently sending the conversation to another AI provider.

Gemini 2.5 Flash-Lite is not selected for a new launch because Google's lifecycle schedule lists its retirement on October 20, 2026. Gemini 3.5 Flash-Lite is the current cost-efficient Flash-Lite successor selected for this build.

### Privacy and storage

- Peraia's server database is the source of truth for conversation history and companion memory. Puter KV is not used for the canonical chat archive.
- Each authenticated database query is scoped by the Peraia user ID. A unique mapping provides one lifetime conversation per user.
- The migration consolidates existing conversation messages into the user's canonical lifetime conversation without deleting message rows.
- Training copies are stored in a separate `training_records` table only after explicit opt-in. Consent is off by default. Revoking consent deletes the user's separate training copies while retaining private chat history.
- The authenticated web session uses an HttpOnly cookie. The frontend does not persist a bearer session token in localStorage.
- Puter authorization is separate from Peraia account authentication. Users must authorize both services once.

### Companion behavior

The selected companion style is stored in the user's profile: friend, affectionate companion, mentor, or calm listener. Peraia stays transparent that it is AI; expressive style must never become claims of human consciousness, possessiveness, jealousy, guilt, or pressure to reply. Responses are tuned for short, complete, natural conversation and one useful follow-up question when appropriate.

Proactive check-ins are opt-in and rate-limited (maximum two/day, with cooldown and quiet-hour checks). This build does not promise continuous unsupervised conversations or a web push delivery channel when the browser is closed. Background web notifications require a separate VAPID/Web Push subscription flow and production testing.

## Run the web app

1. Install the API dependencies:

   ```bash
   npm install
   npm --prefix server install
   ```

2. Install the browser app:

   ```bash
   npm --prefix web install
   ```

3. Start the backend in one terminal:

   ```bash
   npm run server
   ```

4. Start the browser app in another terminal:

   ```bash
   npm run web
   ```

5. Open `http://localhost:5173`.

For deployment, set `VITE_API_BASE_URL` in the web build environment. On the backend set:
- `NODE_ENV=production`
- `AUTH_SECRET` to a long random secret
- `WEB_ORIGINS` to the exact frontend origin(s), comma-separated
- `PERAIA_COOKIE_SAME_SITE=lax` when frontend and API share the same site; use `none` only with HTTPS and a deliberate cross-site cookie deployment.

Build with `npm run build:web`; preview with `npm run preview:web`.

## Database and launch-readiness boundary

SQLite remains the current database because it is the existing Peraia source of truth. It is suitable for local development and a single-instance pilot, not a high-availability multi-instance production launch. Before public market launch, migrate the data layer to managed PostgreSQL, configure encrypted backups and restore drills, TLS, monitoring, abuse controls, data-retention and deletion workflows, and complete an independent privacy/security review.

Puter's User-Pays model means users cover their own AI usage. Peraia does not need to buy or configure a Gemini API key, but it cannot promise unlimited free model usage.

---

# Peraia — SQLite Edition

Peraia is an Expo/React Native AI companion with account-based conversations, four-question onboarding, persistent memory, emotion-aware responses, proactive check-ins, and automatic AI-provider failover.

This edition uses **SQLite on the laptop** instead of MongoDB. There is no MongoDB server, Windows service, Atlas account, or MongoDB CLI requirement.

## Architecture

```text
Expo Go
   ↓
Peraia mobile app
   ↓ HTTP/LAN
Node.js + Express backend
   ├── Authentication
   ├── Conversation manager
   ├── Memory engine
   ├── Emotion + risk detection
   ├── Peraia personality/context engine
   ├── Provider router
   └── Proactive check-in engine
            ↓
      SQLite database
      server/data/peraia.sqlite

AI providers are called directly:
Groq → Mistral → Gemini
```

Peraia's database owns the application state. AI provider conversation state is never the source of truth. This is what allows Peraia to switch providers without forgetting the conversation.

## Phase 31 Companion Brain

Peraia now includes a temporal companion-brain layer on top of the original memory system. It adds event instances, temporal beliefs with supersession, goals, future intentions, meaningful conversation threads, entities/relationships, open problems, a current world-state projection, assistant commitments, user-timezone persistence, and event-aware proactive follow-up.

The runtime is deliberately dual-speed: a fast conversational path handles the current turn, while a deeper companion layer updates long-lived world state and memory structures. See `PHASE_31_COMPANION_BRAIN.md` for the architecture and design rules.

## Features

- Email/password registration and login.
- Password hashing using Node.js `scrypt`.
- Signed 30-day application sessions.
- Four-question onboarding for name, interests, communication style, and companionship goal.
- Persistent conversations in SQLite.
- Persistent user profiles.
- Lightweight long-term memory extraction for preferences, dislikes, goals, and upcoming events.
- Relevant memory retrieval before generation.
- Emotion detection for sadness, loneliness, stress, anger, happiness, excitement, calm, and neutral states.
- High-risk message handling before normal generation.
- Natural conversational style with contextual follow-up questions and light emoji use.
- Automatic provider failover and short provider cooldowns for quota/rate-limit/timeout/server failures.
- Agentic check-in evaluation with notification, quiet-mode, sleep-mode, meeting-mode, and cooldown checks.
- Local fallback reply if all configured providers fail.
- Local chat cache for a smoother Expo experience while SQLite remains the backend source of truth.

## Why SQLite

SQLite is a local database stored in one file. For local development and a single-device/server Peraia prototype, it removes the MongoDB installation and Windows service requirement.

The database is created automatically at:

```text
server/data/peraia.sqlite
```

The server enables WAL mode, foreign keys, and a busy timeout. Tables and indexes are created automatically when the backend starts.

## Database tables

```text
users
conversations
messages
memories
emotional_states
provider_usage
checkins
```

Relationships are enforced with SQLite foreign keys and cascading deletes for user-owned data.

## AI provider failover

Peraia talks directly to the providers. There is no OmniRoute or third-party AI gateway in this build.

The default order is:

```env
AI_PROVIDER_ORDER=groq,mistral,gemini
```

The router skips providers that are not configured, temporarily cools down providers that fail, and tries the next configured provider.

The user's:

- profile
- conversation history
- long-term memories
- emotion state
- response style

remain in Peraia/SQLite, so a provider change does not reset the conversation.

## Project structure

```text
Peraia/
├── App.tsx
├── assets/
│   └── peraia-logo.png
├── src/
│   ├── components/
│   │   ├── GlassCard.tsx
│   │   ├── Icon.tsx
│   │   ├── LiquidBackdrop.tsx
│   │   └── TopBar.tsx
│   ├── screens/
│   │   ├── SplashScreen.tsx
│   │   ├── AuthScreen.tsx
│   │   ├── OnboardingScreen.tsx
│   │   └── TalkScreen.tsx
│   ├── services/
│   │   └── api.ts
│   ├── theme/
│   │   └── colors.ts
│   └── types/
│       └── index.ts
├── server/
│   ├── server.js
│   ├── package.json
│   ├── data/
│   │   └── peraia.sqlite   # created at runtime
│   └── services/
│       ├── db.js
│       ├── praya.js
│       ├── providers.js
│       └── security.js
├── .env
├── .env.example
└── setup.ps1
```

## Requirements

- Windows 10/11.
- Node.js 18 or newer.
- npm.
- Expo Go on the phone.
- Phone and laptop connected to the same network.

**MongoDB is not required.**

## 1. Install the project

Open PowerShell in the project root:

```powershell
.
setup.ps1
```

If PowerShell blocks the local script because of execution policy, run:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

This is only a temporary bypass for that command.

You can also install manually:

```powershell
npm install
npm --prefix server install
```

## 2. Configure `.env`

Use the real AI keys already available to you. The important part for Expo is:

```env
EXPO_PUBLIC_API_URL=http://YOUR_LAPTOP_LAN_IP:8091
```

Example:

```env
EXPO_PUBLIC_API_URL=http://192.168.1.15:8091
```

Do not use `localhost` or `127.0.0.1` in the phone's Expo configuration because those addresses refer to the phone itself.

AI provider keys stay in the backend `.env` and are never sent to Expo as API credentials.

## 3. Start Peraia backend

From the project root:

```powershell
npm run server
```

Or:

```powershell
cd server
npm start
```

Expected output:

```text
✨ Peraia backend running on http://0.0.0.0:8091
🗃️ SQLite: server/data/peraia.sqlite
🔁 Provider failover: groq,mistral,gemini
```

The SQLite file is created automatically.

## 4. Test the backend

On the laptop open:

```text
http://127.0.0.1:8091/health
```

A healthy response contains:

```json
{
  "status": "ok",
  "database": "sqlite"
}
```

## 5. Start Expo Go

Open another PowerShell window in the Peraia root:

```powershell
npm start
```

Scan the Expo QR code with Expo Go.

The phone and laptop must be on the same Wi-Fi/network.

## Authentication and onboarding

New users:

```text
Create account
   ↓
Login session
   ↓
4 onboarding questions
   ↓
Profile saved to SQLite
   ↓
Peraia chat
```

Existing users:

```text
Login
  ↓
Load profile + conversation history
  ↓
Continue chatting
```

## Conversation pipeline

```text
User message
   ↓
Authenticated request
   ↓
Emotion detection
   ↓
Risk detection
   ↓
Recent SQLite conversation
   ↓
Relevant SQLite memories
   ↓
Peraia personality/context
   ↓
Provider router
   ↓
AI response
   ↓
Safety-aware storage
   ↓
Expo response
```

## Memory behavior

Peraia does not permanently memorize every sentence.

It selectively extracts useful candidates such as:

- preferences
- dislikes
- goals
- upcoming events

Short-term emotional states are stored separately from long-term memories.

This makes provider switching safe: the application can rebuild the same context for another provider.

## Proactive check-ins

Peraia can evaluate whether a gentle check-in should be generated when recent emotional state suggests sadness, loneliness, or stress.

Check-ins are blocked when:

- the user disabled proactive messages
- notifications are disabled
- quiet mode is enabled
- sleep mode is enabled
- meeting mode is enabled
- a recent check-in is within the cooldown period

The AI does not directly control the phone's notifications or decide unrestrictedly when to message the user.

## Safety behavior

High-risk language is handled before normal generation. Peraia should not provide self-harm instructions, violent instructions, or other dangerous guidance.

The app remains an AI companion, not a human or medical professional.

## SQLite management

The database file is excluded from git/archives by default:

```text
server/data/*.sqlite
```

To reset development data, stop the backend and delete:

```text
server/data/peraia.sqlite
```

The database will be recreated on the next backend start.

This deletes local accounts, conversations, memories, emotions, and check-in history.

## Backup

To back up all local Peraia state, copy:

```text
server/data/peraia.sqlite
```

Because SQLite is file-based, this is the main local database artifact.

## Troubleshooting

### `ECONNREFUSED 127.0.0.1:27017`

This build does not use MongoDB. You should not see this error from the clean SQLite backend. If you see it, you are running an older backend copy. Replace the project with this SQLite edition and run:

```powershell
npm --prefix server install
npm run server
```

### Expo cannot reach the backend

Check:

1. Backend is running.
2. `.env` has your laptop's LAN IP.
3. Phone and laptop are on the same network.
4. Windows Firewall permits Node.js on the private network.
5. Open `http://<laptop-ip>:8091/health` from the phone's browser.

### All AI providers fail

Open:

```text
http://127.0.0.1:8091/health
```

and check the configured provider flags and health information.

The app will return a local fallback response if every configured provider fails.

### npm reports vulnerabilities

Do not use `npm audit fix --force` as part of the first setup. First make sure the application runs. Then review the audit output and upgrade dependencies intentionally.

## Production note

This is a local development architecture. Before exposing it to the public internet, add HTTPS, production secret management, a stricter CORS policy, rate limiting, secure deployment configuration, persistent backups, observability, and a production-grade authentication/token strategy.

## Phase 1 architecture

The backend is now a modular monolith. Persistent state remains in SQLite, while HTTP routes, authentication middleware, repositories, configuration, and core services are separated.

```text
server/
├── config/
├── middleware/
├── routes/
├── repositories/
├── lib/
└── services/
```

The request flow is:

```text
Expo client
   ↓
Route layer
   ↓
Authentication middleware
   ↓
Repository / domain service
   ↓
SQLite + PRAYA services
   ↓
Provider router
```

Phase 1 intentionally does not add new product behavior. It isolates existing behavior so later PRAYA Core phases can be implemented without turning the backend into one large route file.


## Phase 3 — Authentication & identity hardening

Phase 3 adds revocable authentication sessions, token IDs (JTI), logout and logout-all endpoints, authentication rate limiting, session metadata, and security response headers. Passwords continue to use Node scrypt hashing. The mobile client clears its stored token when an authenticated request returns HTTP 401.


## Phase 4 — structured personalization

Onboarding now collects identity/life-stage context, interests and favorite topics, communication style, and companionship goals. Draft progress is saved after each onboarding step through `/profile/onboarding`, while the final profile is committed transactionally. Structured personalization is stored in SQLite in `user_profiles.personalization_json`.

## Phase 9 — Intent Engine

Peraia now classifies the user intent independently from provider routing and compiles a response mode such as welcoming, comforting, listening, celebrating, structured help, deep analysis, informative, playful, or safety.

## Master environment configuration

Peraia uses the root `.env` as the master environment file. Copy `.env.example` to `.env` and fill in your provider keys. The full fallback layout supports OpenAI, Groq, Mistral, and one primary plus five additional Gemini API keys/models.

For Expo Go on a phone, set `EXPO_PUBLIC_API_URL` to either your laptop LAN URL or the HTTPS URL printed by `cloudflared tunnel --url http://localhost:8091`.

Run the backend with `npm run server`, run the tunnel in a second terminal, and run Expo with `npx expo start --clear`.
