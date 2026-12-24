const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');

function removeIfPresent(target) {
  if (fs.existsSync(target)) fs.rmSync(target, { recursive: true, force: true });
}

console.log('Peraia clean Expo dependency install');
removeIfPresent(path.join(root, 'node_modules'));
removeIfPresent(path.join(root, 'package-lock.json'));

try {
  if (process.platform === 'win32') {
    execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm install'], {
      cwd: root,
      stdio: 'inherit',
      windowsHide: false,
    });
  } else {
    execFileSync('npm', ['install'], {
      cwd: root,
      stdio: 'inherit',
    });
  }
} catch (error) {
  const status = typeof error.status === 'number' ? error.status : 1;
  console.error(`npm install failed with exit code ${status}.`);
  console.error('You can also run `npm install` directly from this project folder.');
  process.exit(status);
}
