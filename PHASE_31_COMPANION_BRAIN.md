# Peraia Companion Brain — Phase 31

This phase turns Peraia from a memory-enabled chatbot into a persistent companion runtime.

## Core design law

> Store everything required for reconstruction, retrieve only what is justified by the current situation, and mention only what is socially useful.

## Mental model

```text
Experience → Perception → Memory → World Model → Situation → Attention
→ Social Reasoning → Decision → Response/Action → Outcome → Learning → Memory
```

## Two-speed runtime

### Fast mind
Used on every turn:

```text
input normalization
temporal/reference resolution
current-session state
small relevant memory recall
social policy
response generation
```

### Deep mind
Runs asynchronously:

```text
experience extraction
event/entity/belief updates
contradiction handling
memory consolidation
routine discovery
problem/open-loop maintenance
relationship learning
world-model refresh
```

### Dream/sleep cycle
Periodic background work:

```text
cluster related episodes
promote repeated observations into patterns
compress redundant memories
detect stale or superseded beliefs
rebuild world-state projections
prepare future intentions
```

## Memory fabric

Peraia now separates:

- immutable raw conversation history
- episodic memories
- semantic beliefs
- goals
- future intentions
- events and event instances
- entities and relationships
- routines
- problems/open loops
- conversational threads
- assistant commitments
- current world-state projection

The original `memories` table remains for backward compatibility. The new companion tables provide temporal and relational structure without deleting existing data.

## Temporal model

Facts and events have lifecycle and validity. A completed past event is not equivalent to a current event.

Important fields include:

```text
observed_at
created_at
valid_from
valid_until
starts_at
ends_at
completed_at
superseded_by
timezone
status
```

Relative expressions such as `today`, `tomorrow`, `yesterday`, weekdays, and durations are resolved against a reference instant and user timezone.

## Event instance rule

```text
same event type != same event instance
```

Example:

```text
Physics exam #1
    Sep 16
    completed

Physics exam #2
    Oct 14
    planned
```

The first event remains historical evidence and does not get resurrected when the user discusses the second.

## Belief update rule

User statements are stored as evidence. Derived beliefs can be superseded without erasing the original message.

```text
Company A
    valid_until = date left

Company B
    valid_from = date joined
    valid_until = null
```

This separates:

```text
what was said
what is currently believed
what is currently relevant
```

## Retrieval model

Companion retrieval combines:

```text
lexical relevance
semantic relevance
temporal proximity
event relevance
goal relevance
thread continuity
confidence
importance
recency
```

Retrieved memories still pass through a relevance/social gate before being placed in the LLM context.

## Conversational continuity

The companion tracks meaningful threads rather than creating a thread for every casual message.

A thread may remain active while it contains:

```text
an event
a goal
an intention
an unfinished outcome
a required follow-up
```

This supports natural follow-ups without repeatedly asking already-resolved questions.

## Proactive behavior

Proactivity is not a simple reminder timer.

Candidates can come from:

```text
time
event completion
upcoming event
state transition
active goal
unfinished thread
emotional check-in
```

Before sending, Peraia checks:

```text
user consent/settings
quiet hours
notification availability
daily limit
recent contact cooldown
duplicate message
temporal validity
interruption cost
```

## Database

New Phase 31 tables:

```text
companion_entities
companion_relations
companion_events
companion_goals
companion_intentions
companion_problems
companion_threads
companion_beliefs
companion_routines
companion_world_state
assistant_commitments
```

`user_preferences.timezone` was added so server-side proactive processing can use the user's local day and clock.

## Research alignment

The architecture follows several established directions:

- CoALA organizes language agents around modular memory, actions, and decision-making.
- Generative Agents use experience memory, reflection, retrieval, and planning.
- LongMemEval highlights multi-session reasoning, temporal reasoning, knowledge updates, and abstention.
- Zep demonstrates temporally-aware graph memory for changing relationships.
- SimpleMem explores structured compression, recursive consolidation, and adaptive query-aware retrieval.
- Letta uses persistent memory blocks and explicit context management.

This implementation is deliberately inspired by those ideas while keeping Peraia's application state owned by its own database.

## What is still intentionally not claimed

This phase does not claim biological human cognition, consciousness, or perfect memory. It provides an engineering system that approximates useful properties of long-lived human-like interaction: persistence, temporal context, selective recall, continuity, goals, future intentions, relationship state, learning from outcomes, and controlled proactivity.
