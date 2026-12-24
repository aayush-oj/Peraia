# Phase 8 — Peraia Personality Engine

Phase 8 adds a provider-neutral personality contract and response-policy compiler.

## Added

- `server/personality/config.js`
- canonical Peraia identity/tone/communication/boundary configuration
- emotion-specific response policies
- intent-specific response policies
- structured `responsePolicy` values passed through the PRAYA context contract
- provider-neutral personality prompt compilation
- chat route integration

## Behavior

The LLM no longer receives only a generic personality paragraph. The backend supplies a structured policy covering tone, energy, verbosity, follow-up-question limit, emoji level, advice permission, language preservation, and user communication preference.

The personality remains owned by Peraia rather than by any model provider.

## Verification

Run:

```bash
cd server
npm run check
```

The Phase 8 test verifies canonical identity, emotion policy, risk policy, intent policy, and provider-neutral prompt compilation, followed by the existing provider, router, contract, and backend syntax checks.
