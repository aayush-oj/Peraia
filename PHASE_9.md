# Phase 9 — Intent Engine

Adds a dedicated provider-neutral intent classifier and response-mode mapping. The chat route now uses the classified intent instead of deriving intent only from the provider-routing class.

Intent categories include crisis, emotional support, venting, celebration, casual chat, greeting, farewell, planning, analysis, advice, information, creative, joke, question, and general.

Tests: `server/tests/intent_engine_test.js` plus the existing Phase 8 suite.
