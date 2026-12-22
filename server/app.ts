import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { secureHeaders } from 'hono/secure-headers';
import { serveStatic } from '@hono/node-server/serve-static';
import type { MiddlewareHandler } from 'hono';
import type { ProgramRepository } from './db.js';
import { createApiRouter } from './routes/api.js';

export interface CreateAppOptions {
  staticDir?: string;
  enableRateLimit?: boolean;
}

function createApiRateLimiter(maxPerMinute = 300): MiddlewareHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return async (c, next) => {
    if (c.req.path === '/api/health') {
      await next();
      return;
    }

    const now = Date.now();
    if (hits.size > 5000) {
      for (const [k, v] of hits.entries()) {
        if (v.resetAt <= now) hits.delete(k);
      }
    }

    const forwarded = c.req.header('x-forwarded-for');
    const ip = forwarded ? forwarded.split(',')[0].trim() : 'local';
    const current = hits.get(ip);

    if (!current || current.resetAt <= now) {
      hits.set(ip, { count: 1, resetAt: now + 60_000 });
    } else {
      current.count += 1;
      if (current.count > maxPerMinute) {
        return c.json({ error: 'Rate limit exceeded. Please try again shortly.' }, 429);
      }
    }

    await next();
  };
}

export function createApp(repo: ProgramRepository, options: CreateAppOptions = {}): Hono {
  const app = new Hono();
  const staticDir = options.staticDir ?? resolve(process.cwd(), 'dist/client');
  const relativeStaticRoot = relative(process.cwd(), staticDir) || '.';
  const indexHtmlPath = resolve(staticDir, 'index.html');

  app.use('*', compress());
  if (process.env.DEBUG_HTTP === '1') {
    app.use('*', async (c, next) => {
      await next();
      console.log(`[http] ${c.req.method} ${c.req.path} -> ${c.res.status}`);
    });
  }
  app.use(
    '*',
    secureHeaders({
      strictTransportSecurity:
        process.env.NODE_ENV === 'production' ? 'max-age=15552000; includeSubDomains' : false,
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://*.basemaps.cartocdn.com'],
        connectSrc: ["'self'", 'https://*.basemaps.cartocdn.com'],
        workerSrc: ["'self'", 'blob:'],
        childSrc: ["'self'", 'blob:'],
      },
    }),
  );

  if (options.enableRateLimit !== false) {
    app.use('/api/*', createApiRateLimiter(300));
  }

  app.use('/api/*', async (c, next) => {
    await next();
    if (
      c.req.method === 'GET' &&
      c.res.status === 200 &&
      c.req.path !== '/api/health' &&
      !c.res.headers.has('Cache-Control')
    ) {
      c.header('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400');
    }
  });

  app.route('/api', createApiRouter(repo));

  if (existsSync(staticDir)) {
    app.use('/assets/*', async (c, next) => {
      await next();
      if (c.res.status === 200) {
        c.header('Cache-Control', 'public, max-age=31536000, immutable');
      }
    });

    app.use('/data/*', async (c, next) => {
      await next();
      if (c.res.status === 200) {
        c.header('Cache-Control', 'public, max-age=86400');
      }
    });

    app.use('*', serveStatic({ root: relativeStaticRoot }));

    app.get('*', (c) => {
      if (c.req.path.startsWith('/api/')) {
        return c.json({ error: 'API endpoint not found' }, 404);
      }
      if (!existsSync(indexHtmlPath)) {
        return c.text('Client build missing. Run npm run build.', 503);
      }
      const html = readFileSync(indexHtmlPath, 'utf8');
      return c.html(html);
    });
  }

  app.onError((err, c) => {
    console.error('[server] Unhandled error:', err);
    return c.json({ error: 'Internal server error' }, 500);
  });

  return app;
}
