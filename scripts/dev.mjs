import { existsSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const sqlitePath = resolve(process.cwd(), 'data/1033.sqlite');
const topoPath = resolve(process.cwd(), 'public/data/us-counties.topo.json');

if (!existsSync(sqlitePath) || !existsSync(topoPath)) {
  console.log('[dev] Generated data artifacts missing. Running build:data...');
  const res = spawnSync('npm', ['run', 'build:data'], { stdio: 'inherit' });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

const server = spawn(
  'npx',
  ['tsx', 'watch', 'server/index.ts'],
  {
    stdio: 'inherit',
    env: { ...process.env, PORT: '3001', NODE_NO_WARNINGS: '1' },
  },
);

const client = spawn(
  'npx',
  ['vite', '--port', '5173'],
  {
    stdio: 'inherit',
    env: process.env,
  },
);

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  server.kill(signal);
  client.kill(signal);
  setTimeout(() => process.exit(0), 500);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

server.on('exit', (code) => {
  if (!shuttingDown && code && code !== 0) {
    shutdown('SIGTERM');
    process.exit(code);
  }
});

client.on('exit', (code) => {
  if (!shuttingDown && code && code !== 0) {
    shutdown('SIGTERM');
    process.exit(code);
  }
});
