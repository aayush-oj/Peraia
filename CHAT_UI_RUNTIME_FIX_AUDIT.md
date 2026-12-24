# Peraia Chat UI Runtime + Layout Fix Audit

## Scope
UI/runtime only. No backend, API, memory, reminder, provider, database, or Companion Brain behavior was intentionally changed.

## Fixes
- Removed conflicting Animated.Value native/JS driver reuse that caused the React Native error:
  `Attempting to run JS driven animation on animated node that has been moved to "native" earlier...`
- Replaced keyboard-lift transform architecture with a stable `KeyboardAvoidingView` layout.
- Composer is a normal bottom footer inside the keyboard-aware viewport, preventing the large blank gap and keyboard overlap.
- Message history remains independently scrollable.
- Auto-follow remains enabled when the user is already at the bottom.
- Manual history scrolling is preserved; new content does not forcibly jump a user who is reading older messages.
- Existing jump-to-latest control remains positioned above the composer.
- Microphone → send transition now uses one native-driven action progress value.
- Press feedback uses a separate native-driven press scale value, avoiding mixed-driver collisions.
- Camera visibility is handled by stable conditional layout instead of animated width + opacity driver mixing.
- The input-to-send state is now driven directly from `text.trim().length > 0`, so typing transitions reliably.
- Date grouping and lifetime-chat behavior were preserved.

## Verification
- `scripts/verify-expo-entry.js`: PASS
- `scripts/verify-ui-deps.js`: PASS
- TypeScript JSX transpilation of `src/screens/TalkScreen.tsx`: PASS
- `src/components/PeraiaSvgIcon.tsx`: PASS
- `src/utils/messageDates.ts`: PASS
- `index.js`: PASS
- `metro.config.js`: PASS

## Device validation
A physical Expo device cannot be executed in this environment, so the final confirmation still needs to be performed in Expo Go on the user's device.
