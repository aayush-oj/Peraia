# Peraia Chat UI Final Audit

Scope: chat UI/UX only.

Implemented:
- One continuous lifetime conversation view; no new-chat control added by this screen.
- Independently scrollable message history.
- Auto-follow to newest message only while the user is at/near the bottom.
- Manual upward scrolling is preserved when new content arrives.
- Floating jump-to-latest control when the user leaves the bottom.
- Composer is absolutely bottom-anchored so it does not create a blank layout region.
- Android software keyboard layout mode is set to resize.
- iOS keyboard frame events animate the composer above the keyboard.
- Composer grows with multiline content without permanently retaining stale height.
- Empty state: plus + input + sticker/emoji + camera + microphone.
- Typing state: plus + input + sticker/emoji + animated send action; camera collapses smoothly.
- Send action uses a stable circular action footprint and subtle press scaling.
- Sticker/emoji panel inserts emoji without external dependencies.
- Camera/voice/attachments remain explicit non-fake actions with a clear availability message because the existing project did not expose media/recording functionality.
- Date grouping uses the local calendar date: Today, Yesterday, or weekday + month + day + year.
- Duplicate date separators are avoided by comparing adjacent normalized date keys.
- Message timestamps are displayed from parsed timestamps in local time.
- User delivery ticks become Peraia blue only when an assistant message has followed that user message in the conversation sequence.
- Video/audio call sheets keep only the top back icon and no secondary center back button.
- SVG icon set includes send, video/camera, phone, back, chevron, double-check, plus, microphone, and smile.

Verification performed:
- TypeScript/TSX transpile parse of modified UI files.
- JSON parse of package.json and app.json.
- Structural checks for the root Expo entry, Metro resolver, SVG dependency, buffer dependency, and keyboard resize setting.
