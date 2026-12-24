# Phase 5 — Internal PRAYA Message Contract

The backend now uses a provider-neutral internal contract for messages, conversation context, generation requests, and generation responses.

Core contract: `server/contracts/praya.js`

The provider layer receives normalized internal messages instead of database-shaped rows or provider-specific message objects. The chat route constructs the PRAYA context before routing to an AI provider.

This phase intentionally does not add new providers, intent classification, advanced memory, or the agent controller. Those belong to later phases.
