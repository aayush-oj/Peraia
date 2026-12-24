const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const problems = [];

for (const name of ['react-native-svg', 'buffer']) {
  if (!pkg.dependencies?.[name]) problems.push(`${name} is missing from dependencies`);
}

if (!fs.existsSync(path.join(root, 'metro.config.js'))) {
  problems.push('metro.config.js is missing');
}

if (problems.length) {
  console.error('UI dependency check failed:');
  for (const p of problems) console.error(`- ${p}`);
  process.exit(1);
}

console.log('UI dependency check passed: react-native-svg + buffer + Metro resolver');
