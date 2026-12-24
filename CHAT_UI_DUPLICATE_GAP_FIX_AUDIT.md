# Peraia Chat UI — Duplicate Message + Bottom Gap Fix

## Scope
This patch addresses only the reported chat UI/message duplication and composer spacing problems.

## Duplicate message fix
- Added client-side message reconciliation using `clientMessageId` and a short time/text fallback.
- Server conversation history now returns canonical ISO `created_at` timestamps and `clientMessageId`.
- `/chat` returns persisted user/assistant message IDs and timestamps.
- User messages are idempotent by `clientMessageId`, so an optimistic message is reconciled with the persisted record instead of being appended twice.
- The prior "same text means duplicate" heuristic was removed so two intentional identical messages can still exist.

## Composer / bottom gap fix
- Composer is anchored to the bottom of the chat viewport.
- On Android, Expo's resize behavior lets the viewport move with the keyboard without an extra manual offset.
- On iOS, `KeyboardAvoidingView` manages the keyboard while the composer remains bottom anchored.
- Message list bottom padding follows the measured composer height so the last message remains visible.
- Removed the extra outer shell bottom padding.

## Verification
- TSX/TS source transpilation: PASS
- Node syntax checks for modified server files: PASS
- Optimistic-to-persisted duplicate reconciliation test: PASS
- ZIP integrity after packaging: verified
