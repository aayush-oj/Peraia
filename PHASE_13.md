# Phase 13 — Memory Intelligence

Phase 13 adds a decision layer before a candidate memory is persisted.

## Behavior

Peraia now evaluates:

- whether a candidate is worth remembering
- memory type
- confidence
- importance
- expiration
- transient vs stable information
- sensitive-memory protection

Examples:

- `I love football` → preference memory
- `I want to prepare for my interview` → goal memory
- `Tomorrow I have an interview` → episodic memory with expiration
- `I'm tired today` → transient state; not promoted to long-term memory
- very short conversational noise → rejected
- sensitive content marked by policy → requires explicit consent before persistence

Memory decisions are recorded in `memory_events`, so rejected candidates are auditable without becoming user memories.

## Verification

`npm --prefix server run check` was run after the Phase 13 changes and completed successfully. The command includes the Phase 13 intelligence test, Phase 12 memory test, Phase 11 policy test, Phase 10 emotion test, Phase 9 intent test, Phase 8 personality test, Phase 7 routing test, Phase 6 provider adapter test, PRAYA contract test, SQLite schema integration, and backend syntax checks.

A live provider test was also attempted. It reported that no GROQ, MISTRAL, or GEMINI API key was configured in the execution environment, so no live external-model response was claimed as passed.
