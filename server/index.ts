import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { serve } from '@hono/node-server';
import { createRepository } from './db.js';
import { createApp } from './app.js';

const port = Number(process.env.PORT || 8080);
const dbPath = resolve(process.cwd(), process.env.SQLITE_PATH || 'data/1033.sqlite');
const staticDir = resolve(process.cwd(), 'dist/client');

if (!existsSync(dbPath)) {
  console.error(`[server] Missing SQLite database at ${dbPath}. Run "npm run build:data" first.`);
  process.exit(1);
}

const repo = createRepository(dbPath);
const app = createApp(repo, { staticDir });

const server = serve(
  {
    fetch: app.fetch,
    port,
  },
  (info) => {
    console.log(
      `[server] 1033 Program Map v3 listening on http://localhost:${info.port} (env=${process.env.NODE_ENV || 'development'})`,
    );
  },
);

function shutdown(signal: string): void {
  console.log(`[server] Received ${signal}, shutting down cleanly...`);
  server.close(() => {
    repo.close();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
