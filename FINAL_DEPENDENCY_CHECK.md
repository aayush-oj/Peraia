# Final Dependency / Expo Check

- `package.json` parses successfully.
- Expo entry is `index.js`.
- `index.js` exists.
- `react-native-svg` is declared at `15.12.1`.
- Clean-install script syntax passes Node `--check`.
- Expo verification script syntax passes Node `--check`.
- UI dependency verification script syntax passes Node `--check`.
- Root `package-lock.json` is intentionally omitted so `npm run install:clean` can generate a fresh lockfile instead of using a stale/incomplete one.
- Windows clean-install spawning is implemented via `%ComSpec%` to avoid the observed Node 24 `spawnSync npm.cmd EINVAL` failure.
