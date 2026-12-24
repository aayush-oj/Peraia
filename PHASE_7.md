# Phase 7 — Intelligent Model Routing

Phase 7 adds a policy-driven provider router on top of the Phase 6 adapter system.

## What changed

- Added `server/services/router.js`.
- Classifies a request as `casual`, `sensitive`, `complex`, or `general` using the current PRAYA context plus the latest message.
- Scores configured providers using request class, provider preference, recent failures, cooldown state, and configured priority order.
- Preserves Phase 6 provider adapters and retry/failover behavior.
- Records recent provider latency in in-memory health state and successful/failure provider events in SQLite when available.
- Returns a `routing` object with the classification, ranked candidates, selected provider, and selected-call latency.

## Current policy

Provider preferences are deliberately configuration-driven rather than claiming a hard-coded model-quality ranking.

Defaults:

- Groq: strongest default preference for short/casual requests.
- Mistral: stronger default preference for complex/planning requests.
- Gemini: stronger default preference for sensitive/complex requests.

These are routing preferences, not claims that one provider is objectively better. They can be overridden with:

```env
PRAYA_ROUTE_GROQ_PREF=1
PRAYA_ROUTE_MISTRAL_PREF=1
PRAYA_ROUTE_GEMINI_PREF=1
```

The configured `AI_PROVIDER_ORDER` remains the tie-breaker and fallback ordering source.

## Testing

Run:

```bash
cd server
npm run check
```

The Phase 7 test verifies request classification, complex-request provider selection, and cooldown-aware provider fallback.
