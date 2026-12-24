# Phase 14 — Semantic Memory

Phase 14 adds provider-independent semantic retrieval to the layered memory engine without introducing a new paid API.

## Implemented

- Local 192-dimensional deterministic text embeddings.
- Concept normalization for related terms such as football/soccer, interview/recruitment, exam/test, music/songs, and similar companion topics.
- Hybrid memory ranking:
  - lexical overlap
  - semantic cosine similarity
  - recency
  - importance
  - confidence
  - memory type boost
- Embeddings are persisted in SQLite in `memories.embedding_json`.
- `embedding_version` is stored so the representation can be migrated later.
- Existing memories without embeddings are backfilled lazily during retrieval.
- Semantic scores are exposed on retrieved memory objects for observability.

## Verification

The isolated semantic test passed and the complete Phase 6–14 regression suite passed in the available environment.

A true SQLite runtime integration test was also added. In the current execution environment it could not run because the extracted project did not contain the `sqlite` npm runtime package, and a dependency installation attempt timed out. The test is retained and will run after `npm install` on the development machine.

The available live AI test reported that no configured provider key was available in the execution environment, so no external AI call was claimed as successful.
