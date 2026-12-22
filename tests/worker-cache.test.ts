import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeDataVersion, DATA_VERSION_INPUTS } from '../scripts/lib/data-version.js';
import { DATA_VERSION } from '../server/data-version.js';
import { buildApiCacheKey } from '../server/edge-cache.js';
import type { WorkerEnv } from '../server/worker.js';

const URL_COUNTY = 'https://1033.test/api/counties/04013';

/** Minimal D1 stand-in over the built SQLite file. */
function createEnv(): WorkerEnv {
  const db = new DatabaseSync('data/1033.sqlite', { readOnly: true });
  const statement = (sql: string, args: Array<string | number | null> = []) => ({
    bind: (...next: Array<string | number | null>) => statement(sql, next),
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    first: async () => db.prepare(sql).get(...args) ?? null,
  });
  return {
    DB: {
      prepare: (sql: string) => statement(sql),
      batch: (stmts: Array<ReturnType<typeof statement>>) => Promise.all(stmts.map((s) => s.all())),
    },
    ASSETS: { fetch: async () => new Response('', { status: 404 }) },
  } as unknown as WorkerEnv;
}

describe('Worker API edge cache', () => {
  const store = new Map<string, Response>();
  const env = createEnv();

  async function request(url: string, version = DATA_VERSION): Promise<Response> {
    vi.resetModules();
    vi.doMock('../server/data-version.js', () => ({ DATA_VERSION: version }));
    const { default: worker } = await import('../server/worker.js');
    const pending: Promise<unknown>[] = [];
    const res = await worker.fetch(new Request(url), env, {
      waitUntil: (p: Promise<unknown>) => pending.push(p),
      passThroughOnException: () => {},
      props: {},
    } as never);
    await Promise.all(pending);
    return res;
  }

  beforeEach(() => {
    store.clear();
    vi.stubGlobal('caches', {
      default: {
        match: async (req: Request) => store.get(req.url)?.clone(),
        put: async (req: Request, res: Response) => void store.set(req.url, res),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.doUnmock('../server/data-version.js');
  });

  it('gives different data versions different keys and keeps the request parameters', () => {
    const a = buildApiCacheKey(`${URL_COUNTY}?lens=active_2026`, 'aaa').url;
    const b = buildApiCacheKey(`${URL_COUNTY}?lens=active_2026`, 'bbb').url;
    expect(a).not.toBe(b);
    expect(a).toContain('lens=active_2026');
    expect(buildApiCacheKey(`${URL_COUNTY}?lens=active_2026`, 'aaa').url).toBe(a);
  });

  it('hits within a version, misses after a version change, and sends browsers max-age=300', async () => {
    const miss = await request(URL_COUNTY, 'v1');
    const hit = await request(URL_COUNTY, 'v1');
    const afterUpdate = await request(URL_COUNTY, 'v2');

    expect([miss, hit, afterUpdate].map((r) => r.status)).toEqual([200, 200, 200]);
    expect([miss, hit, afterUpdate].map((r) => r.headers.get('x-edge-cache'))).toEqual([
      'MISS',
      'HIT',
      'MISS',
    ]);
    for (const res of [miss, hit]) {
      expect(res.headers.get('cache-control')).toBe('public, max-age=300');
    }
    expect(await hit.text()).toBe(await miss.text());
    expect([...store.values()][0]?.headers.get('cache-control')).toContain('s-maxage=86400');
  });

  it('does not cache errors', async () => {
    expect((await request('https://1033.test/api/counties/abc')).status).toBe(400);
    expect((await request('https://1033.test/api/counties/99999')).status).toBe(404);
    expect(store.size).toBe(0);
  });
});

describe('Data version', () => {
  it('matches the committed inputs, so a stale server/data-version.ts fails here', () => {
    const db = new DatabaseSync('data/1033.sqlite', { readOnly: true });
    const row = db.prepare("SELECT value FROM metadata WHERE key = 'asOfDate'").get() as {
      value: string;
    };
    db.close();
    expect(DATA_VERSION).toBe(computeDataVersion(process.cwd(), row.value));
  });

  it('changes when any input or the as-of date changes', () => {
    const base = computeDataVersion(process.cwd(), '2026-09-30');
    expect(computeDataVersion(process.cwd(), '2026-12-31')).not.toBe(base);
    expect(
      computeDataVersion(process.cwd(), '2026-09-30', { [DATA_VERSION_INPUTS[9]]: 'package.json' }),
    ).not.toBe(base);
  });
});
