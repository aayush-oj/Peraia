# Phase 2 — SQLite Data Architecture

Phase 2 turns SQLite into a proper persistent data layer rather than a few JSON-heavy tables.

## Added normalized domains

- `user_profiles`
- `user_preferences`
- `user_onboarding`
- `conversations`
- `messages`
- `memories`
- `memory_events`
- `emotional_states`
- `risk_events`
- `relationship_state`
- `notification_preferences`
- `notification_jobs`
- `checkins`
- `agent_events`
- `safety_events`
- `provider_usage`
- `provider_events`
- `schema_meta`

## Compatibility

Existing Phase 1 databases retain `profile_json` and `onboarding_json` on `users` for compatibility. When the database opens, the normalized profile/preferences/onboarding records are created or synchronized from the legacy fields.

New code reads the normalized tables through the user repository while the legacy JSON fields remain available for a controlled migration period.

## Persistence principle

SQLite is the source of truth for application state. The LLM never becomes the authoritative memory store.

## Validation performed

The phase includes a direct SQLite integration test using the same `server/database/schema.sql`. The test validates table creation, foreign keys, inserts across the main domains, and cascade cleanup.
