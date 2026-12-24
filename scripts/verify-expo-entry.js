const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const pkgPath = path.join(root, 'package.json');
const indexPath = path.join(root, 'index.js');
const metroPath = path.join(root, 'metro.config.js');
const appPath = path.join(root, 'app.json');

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const problems = [];

if (pkg.main !== 'index.js') problems.push(`package.json main must be index.js (found ${pkg.main})`);
if (!fs.existsSync(indexPath)) problems.push('index.js is missing');
if (!fs.existsSync(metroPath)) problems.push('metro.config.js is missing');
if (!fs.existsSync(appPath)) problems.push('app.json is missing');
if (!pkg.dependencies?.expo) problems.push('expo is missing from dependencies');
if (!pkg.dependencies?.['react-native']) problems.push('react-native is missing from dependencies');
if (!pkg.dependencies?.['react-native-svg']) problems.push('react-native-svg is missing from dependencies');
if (!pkg.dependencies?.buffer) problems.push('buffer is missing from dependencies');
if (pkg.dependencies?.['react-native-svg'] === '15.15.5') {
  problems.push('react-native-svg 15.15.5 is no longer the SDK-57 expected version; use Expo-managed 15.15.4');
}

if (problems.length) {
  console.error('Expo entry/dependency check failed:');
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}

console.log('Expo entry/dependency check passed.');
