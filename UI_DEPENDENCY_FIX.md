# Peraia UI dependency fix

The custom Peraia SVG icon component uses `react-native-svg`. Expo Go includes the native SVG implementation, but the JavaScript package must still be installed in the app project. Expo documents `npx expo install react-native-svg` as the supported installation command.

## Windows clean fix

```powershell
cd "C:\Users\acer\OneDrive\Desktop\Peraia Testing"
Remove-Item -Recurse -Force node_modules -ErrorAction SilentlyContinue
npx expo install react-native-svg
npm install
npm run verify:ui
npx expo start --clear
```

If `npm install` reports an existing dependency but Metro still cannot resolve it, run the clean sequence above once and restart the Expo process.

## Why the error happened

`package.json` declared `react-native-svg`, but the local `node_modules` directory did not contain the package. Metro therefore correctly reported `Unable to resolve module react-native-svg`.

The updated package now also records `react-native-svg` in the root lockfile and includes `npm run verify:ui` so the missing-module condition can be detected before Expo starts.
