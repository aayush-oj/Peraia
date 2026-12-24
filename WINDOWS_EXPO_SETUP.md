# Windows Expo setup

This package fixes the Metro `buffer` resolution error used by the Peraia SVG icon component. It also keeps Expo SDK 57, React Native 0.86, and a pinned `react-native-svg` dependency.

## Clean install

```powershell
npm run install:clean
npm run verify:expo
npm run verify:ui
npx expo start --clear
```

`install:clean` removes `node_modules` and the root lockfile, then runs a normal `npm install`. This avoids `npm ci` failures when the lockfile is stale and avoids the Windows `spawnSync npm.cmd EINVAL` issue from the previous helper.

## Manual fallback

```powershell
Remove-Item -Recurse -Force node_modules -ErrorAction SilentlyContinue
Remove-Item -Force package-lock.json -ErrorAction SilentlyContinue
npm install
npm run verify:expo
npm run verify:ui
npx expo start --clear
```
