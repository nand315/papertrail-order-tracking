const { execFileSync } = require('child_process');
const path = require('path');

const apiDir = path.resolve(__dirname, '..');
const rootDir = path.resolve(apiDir, '..');
const binExt = process.platform === 'win32' ? '.cmd' : '';
const prismaBin = path.resolve(rootDir, 'node_modules', '.bin', `prisma${binExt}`);
const tsxBin = path.resolve(rootDir, 'node_modules', '.bin', `tsx${binExt}`);

const dbPath = path.resolve(apiDir, 'prisma', 'dev.db');
const env = {
  ...process.env,
  DATABASE_URL: process.env.DATABASE_URL || `file:${dbPath}`,
};
const runOpts = {
  cwd: apiDir,
  stdio: 'inherit',
  env,
  shell: process.platform === 'win32',
};

execFileSync(prismaBin, ['generate'], runOpts);
execFileSync(prismaBin, ['db', 'push', '--skip-generate'], runOpts);
execFileSync(tsxBin, ['prisma/seed.ts'], runOpts);
