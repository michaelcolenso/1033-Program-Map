import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { createD1Repository, type D1DatabaseLike } from './db-d1.js';
import { DATA_VERSION } from './data-version.js';
import { buildApiCacheKey, CLIENT_CACHE_CONTROL, EDGE_CACHE_CONTROL } from './edge-cache.js';
import { createApiRouter } from './routes/api.js';

export interface WorkerEnv {
  DB: D1DatabaseLike;
  ASSETS: {
    fetch(request: Request | string): Promise<Response>;
  };
}

interface CfCache {
  match(request: Request | string): Promise<Response | undefined>;
  put(request: Request | string, response: Response): Promise<void>;
}

const CSP_DIRECTIVES = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'", 'https://static.cloudflareinsights.com'],
  styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  fontSrc: ["'self'", 'https://fonts.gstatic.com'],
  imgSrc: ["'self'", 'data:', 'blob:', 'https://*.basemaps.cartocdn.com'],
  connectSrc: ["'self'", 'https://*.basemaps.cartocdn.com', 'https://cloudflareinsights.com'],
  workerSrc: ["'self'", 'blob:'],
  childSrc: ["'self'", 'blob:'],
};

function cloneMutable(res: Response): Response {
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers: new Headers(res.headers),
  });
}

function getEdgeCache(): CfCache | null {
  const storage = (globalThis as { caches?: { default?: CfCache } }).caches;
  return storage?.default ?? null;
}

const app = new Hono<{ Bindings: WorkerEnv }>();

app.use(
  '*',
  secureHeaders({
    strictTransportSecurity: 'max-age=15552000; includeSubDomains',
    contentSecurityPolicy: CSP_DIRECTIVES,
  }),
);

app.all('/api/*', async (c) => {
  const isCacheableGet = c.req.method === 'GET' && c.req.path !== '/api/health';
  const cache = isCacheableGet ? getEdgeCache() : null;
  const cacheKey = isCacheableGet ? buildApiCacheKey(c.req.url, DATA_VERSION) : null;

  if (cache && cacheKey) {
    const hit = await cache.match(cacheKey);
    if (hit) {
      const cloned = cloneMutable(hit);
      cloned.headers.set('Cache-Control', CLIENT_CACHE_CONTROL);
      cloned.headers.set('X-Edge-Cache', 'HIT');
      return cloned;
    }
  }

  const repo = createD1Repository(c.env.DB);
  const api = createApiRouter(repo);
  const url = new URL(c.req.url);
  const apiPath = url.pathname.replace(/^\/api/, '') || '/';
  const forwardedUrl = new URL(`${apiPath}${url.search}`, url.origin);
  const rawRes = await api.fetch(new Request(forwardedUrl, c.req.raw));
  const res = cloneMutable(rawRes);

  if (isCacheableGet && res.status === 200) {
    if (cache && cacheKey) {
      const stored = cloneMutable(res.clone());
      stored.headers.set('Cache-Control', EDGE_CACHE_CONTROL);
      c.executionCtx.waitUntil(cache.put(cacheKey, stored));
    }
    res.headers.set('Cache-Control', CLIENT_CACHE_CONTROL);
    res.headers.set('X-Edge-Cache', 'MISS');
  }

  return res;
});

app.get('*', async (c) => {
  const assetRes = await c.env.ASSETS.fetch(c.req.raw);
  // Always wrap ASSETS responses so Hono's secureHeaders middleware can mutate headers safely.
  if (assetRes.status === 404) {
    return new Response('Not Found', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  return cloneMutable(assetRes);
});

app.onError((err, c) => {
  console.error('[worker] Unhandled error:', err);
  return c.json({ error: 'Internal server error' }, 500);
});

export default app;
