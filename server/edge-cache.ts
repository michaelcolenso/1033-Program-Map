/** Lifetime of a stored response in caches.default. Never sent to clients. */
export const EDGE_CACHE_CONTROL = 'public, s-maxage=86400';
/** What browsers see, on both hits and misses. Public URLs carry no version, so keep it short. */
export const CLIENT_CACHE_CONTROL = 'public, max-age=300';

/** Internal cache key only: the version never appears in a public URL. */
export function buildApiCacheKey(url: string, dataVersion: string): Request {
  const keyUrl = new URL(url);
  keyUrl.searchParams.set('__data_version', dataVersion);
  return new Request(keyUrl.toString(), { method: 'GET' });
}
