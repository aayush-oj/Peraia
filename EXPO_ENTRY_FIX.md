# Expo entry fix

The project no longer points Metro at Expo's internal `node_modules/expo/AppEntry.js` path.

- `package.json` now uses `"main": "index.js"`.
- `index.js` registers the root component with Expo using `registerRootComponent`.
- `react-native-svg` remains a declared dependency for the Peraia SVG icons.
- `npm run verify:expo` checks the entry/dependency setup before starting Expo.

Recommended Windows recovery after replacing the project:

```powershell
Remove-Item -Recurse -Force node_modules -ErrorAction SilentlyContinue
npm ci
npx expo install react-native-svg
npm run verify:expo
npx expo start --clear
```

Do not set `main` back to `node_modules/expo/AppEntry.js`.
