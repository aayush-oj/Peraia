# Peraia SVG / Buffer Metro Fix

The Expo app uses `react-native-svg` for Peraia's SVG icons. Some installed `react-native-svg` releases import the `buffer` npm package from their JS implementation. React Native does not provide Node core modules automatically, so the browser/Node-style `buffer` module must be installed as a normal app dependency and resolved by Metro.

This release:

- pins `react-native-svg` to `15.15.5`;
- adds `buffer` `6.0.3` as a direct dependency;
- adds `metro.config.js` with an explicit `buffer` resolver;
- adds `npm run verify:ui` to detect the missing-dependency condition before Expo starts.

## Fresh Windows install

```powershell
Remove-Item -Recurse -Force node_modules -ErrorAction SilentlyContinue
Remove-Item -Force package-lock.json -ErrorAction SilentlyContinue
npm install
npm run verify:ui
npx expo start --clear
```

Do not install `react-native-svg` again with an unconstrained command after this package is installed; keep the pinned version from `package.json`.
