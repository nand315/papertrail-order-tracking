const { execFileSync } = require('child_process');
const path = require('path');

const apiDir = path.resolve(__dirname, '..');
const prismaBin = path.resolve(
  apiDir,
  '..',
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'prisma.cmd' : 'prisma',
);

execFileSync(prismaBin, ['generate'], {
  cwd: apiDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
