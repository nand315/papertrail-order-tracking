const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const apiDir = path.resolve(__dirname, '..');
const rootDir = path.resolve(apiDir, '..');
const generatedClientPath = path.resolve(
  rootDir,
  'node_modules',
  '.prisma',
  'client',
  'index.js',
);

const force = process.argv.includes('--force');

// Skip regenerating when the client already exists so Windows users can run
// `npm test` while `npm run dev` holds a lock on query_engine-windows.dll.node.
if (!force && fs.existsSync(generatedClientPath)) {
  process.exit(0);
}

const prismaBin = path.resolve(
  rootDir,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'prisma.cmd' : 'prisma',
);

execFileSync(prismaBin, ['generate'], {
  cwd: apiDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
