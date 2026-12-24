# Peraia Chat UI Update

This update is UI-only. It does not intentionally change the backend, API providers, memory/Companion Brain, reminder system, prompts, or server behavior.

## Updated files
- `src/screens/TalkScreen.tsx`
- `src/components/PeraiaSvgIcon.tsx`
- `package.json` (adds `react-native-svg` for SVG UI icons)

## Chat behavior
- One lifetime conversation in the chat screen; the new-chat/history controls are removed.
- Existing remote conversations are merged into a single chronological lifetime view when loaded.
- Messages remain independently scrollable.
- Composer is keyboard-aware and stays above the keyboard.
- Scrolling upward does not get forced back to the latest message.
- New messages auto-scroll when the user is already following the latest conversation.
- A floating Peraia-colored down button appears while reading older history and returns to the latest message.
- Dragging the conversation dismisses the keyboard using platform-appropriate behavior.
- User messages show an SVG double-check; it becomes the Peraia light-blue state after an assistant response has appeared.
- Send button uses a Peraia-colored SVG arrow matching the supplied reference shape.
- Audio/video buttons are added to the top-right. They open an under-development sheet with a back button.

## Install
After extracting, run:

```powershell
npm install
```

Because the UI now uses `react-native-svg`, `npm install` will resolve that dependency before starting Expo.

Then:

```powershell
npx expo start --clear
```
