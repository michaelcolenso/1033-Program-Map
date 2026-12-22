import type {
  AgencyDossier,
  AgencyMapPoint,
  AgencySummary,
  AgencyType,
  CatalogEquipmentItem,
  CompareResponse,
  CountyDossier,
  CountySummary,
  DatasetLens,
  DemilFilter,
  EquipmentCategory,
  EquipmentMapResponse,
  NationalSummary,
  QuarterlyActivityItem,
  SearchResponse,
  StateSummary,
} from '../../shared/types.js';

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // ignore non-JSON body
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export function fetchSummary(
  lens: DatasetLens = 'active_2026',
  signal?: AbortSignal,
): Promise<NationalSummary> {
  const sp = new URLSearchParams({ lens });
  return fetchJson<NationalSummary>(`/api/summary?${sp.toString()}`, signal);
}

export function fetchCountyDossier(
  fips: string,
  lens: DatasetLens = 'active_2026',
  signal?: AbortSignal,
): Promise<CountyDossier> {
  const sp = new URLSearchParams({ lens });
  return fetchJson<CountyDossier>(
    `/api/counties/${encodeURIComponent(fips)}?${sp.toString()}`,
    signal,
  );
}

export function getCountyCsvUrl(fips: string, lens: DatasetLens = 'active_2026'): string {
  const sp = new URLSearchParams({ lens });
  return `/api/counties/${encodeURIComponent(fips)}/export.csv?${sp.toString()}`;
}

export function fetchCountiesList(
  params: {
    lens?: DatasetLens;
    state?: string;
    category?: EquipmentCategory | 'all';
    search?: string;
    sort?: string;
    order?: 'asc' | 'desc';
    participatingOnly?: boolean;
    limit?: number;
    offset?: number;
  },
  signal?: AbortSignal,
): Promise<{ items: CountySummary[]; total: number; limit: number; offset: number }> {
  const sp = new URLSearchParams();
  if (params.lens) sp.set('lens', params.lens);
  if (params.state && params.state !== 'ALL') sp.set('state', params.state);
  if (params.category && params.category !== 'all') sp.set('category', params.category);
  if (params.search?.trim()) sp.set('search', params.search.trim());
  if (params.sort) sp.set('sort', params.sort);
  if (params.order) sp.set('order', params.order);
  if (params.participatingOnly) sp.set('participatingOnly', 'true');
  if (params.limit !== undefined) sp.set('limit', String(params.limit));
  if (params.offset !== undefined) sp.set('offset', String(params.offset));
  return fetchJson(`/api/counties?${sp.toString()}`, signal);
}

export function fetchStatesList(
  params: { lens?: DatasetLens; sort?: string; order?: 'asc' | 'desc' } = {},
  signal?: AbortSignal,
): Promise<{ items: StateSummary[] }> {
  const sp = new URLSearchParams();
  if (params.lens) sp.set('lens', params.lens);
  if (params.sort) sp.set('sort', params.sort);
  if (params.order) sp.set('order', params.order);
  return fetchJson(`/api/states?${sp.toString()}`, signal);
}

export function fetchAgenciesList(
  params: {
    state?: string;
    agencyType?: AgencyType | 'all';
    search?: string;
    sort?: string;
    order?: 'asc' | 'desc';
    limit?: number;
    offset?: number;
  },
  signal?: AbortSignal,
): Promise<{ items: AgencySummary[]; total: number; limit: number; offset: number }> {
  const sp = new URLSearchParams();
  if (params.state && params.state !== 'ALL') sp.set('state', params.state);
  if (params.agencyType && params.agencyType !== 'all') sp.set('agencyType', params.agencyType);
  if (params.search?.trim()) sp.set('search', params.search.trim());
  if (params.sort) sp.set('sort', params.sort);
  if (params.order) sp.set('order', params.order);
  if (params.limit !== undefined) sp.set('limit', String(params.limit));
  if (params.offset !== undefined) sp.set('offset', String(params.offset));
  return fetchJson(`/api/agencies?${sp.toString()}`, signal);
}

export function fetchAgencyPoints(
  params: {
    state?: string;
    agencyType?: AgencyType | 'all';
    category?: EquipmentCategory | 'all';
    demil?: DemilFilter;
    yearMin?: number | null;
    yearMax?: number | null;
    q?: string;
  } = {},
  signal?: AbortSignal,
): Promise<{ totalAgencies: number; points: AgencyMapPoint[] }> {
  const sp = new URLSearchParams();
  if (params.state && params.state !== 'ALL') sp.set('state', params.state);
  if (params.agencyType && params.agencyType !== 'all') sp.set('agencyType', params.agencyType);
  if (params.category && params.category !== 'all') sp.set('category', params.category);
  if (params.demil && params.demil !== 'all') sp.set('demil', params.demil);
  if (params.yearMin !== null && params.yearMin !== undefined) {
    sp.set('yearMin', String(params.yearMin));
  }
  if (params.yearMax !== null && params.yearMax !== undefined) {
    sp.set('yearMax', String(params.yearMax));
  }
  if (params.q?.trim()) sp.set('q', params.q.trim());
  return fetchJson(`/api/agencies/points?${sp.toString()}`, signal);
}

export function fetchAgencyDossier(id: number, signal?: AbortSignal): Promise<AgencyDossier> {
  return fetchJson<AgencyDossier>(`/api/agencies/${id}`, signal);
}

export function getAgencyCsvUrl(id: number): string {
  return `/api/agencies/${id}/export.csv`;
}

export function fetchEquipmentCatalog(
  params: {
    lens?: DatasetLens;
    category?: EquipmentCategory | 'all';
    demil?: DemilFilter;
    search?: string;
    sort?: string;
    order?: 'asc' | 'desc';
    limit?: number;
    offset?: number;
  },
  signal?: AbortSignal,
): Promise<{ items: CatalogEquipmentItem[]; total: number; limit: number; offset: number }> {
  const sp = new URLSearchParams();
  if (params.lens) sp.set('lens', params.lens);
  if (params.category && params.category !== 'all') sp.set('category', params.category);
  if (params.demil && params.demil !== 'all') sp.set('demil', params.demil);
  if (params.search?.trim()) sp.set('search', params.search.trim());
  if (params.sort) sp.set('sort', params.sort);
  if (params.order) sp.set('order', params.order);
  if (params.limit !== undefined) sp.set('limit', String(params.limit));
  if (params.offset !== undefined) sp.set('offset', String(params.offset));
  return fetchJson(`/api/equipment?${sp.toString()}`, signal);
}

export function fetchEquipmentMap(
  params: {
    lens?: DatasetLens;
    q?: string;
    category?: EquipmentCategory | 'all';
    demil?: DemilFilter;
    yearMin?: number | null;
    yearMax?: number | null;
  },
  signal?: AbortSignal,
): Promise<EquipmentMapResponse> {
  const sp = new URLSearchParams();
  if (params.lens) sp.set('lens', params.lens);
  if (params.q?.trim()) sp.set('q', params.q.trim());
  if (params.category && params.category !== 'all') sp.set('category', params.category);
  if (params.demil && params.demil !== 'all') sp.set('demil', params.demil);
  if (params.yearMin !== null && params.yearMin !== undefined) {
    sp.set('yearMin', String(params.yearMin));
  }
  if (params.yearMax !== null && params.yearMax !== undefined) {
    sp.set('yearMax', String(params.yearMax));
  }
  return fetchJson(`/api/equipment/map?${sp.toString()}`, signal);
}

export function fetchActivityList(
  params: {
    kind?: 'all' | 'shipment' | 'cancellation';
    state?: string;
    category?: EquipmentCategory | 'all';
    search?: string;
    sort?: string;
    order?: 'asc' | 'desc';
    limit?: number;
    offset?: number;
  },
  signal?: AbortSignal,
): Promise<{ items: QuarterlyActivityItem[]; total: number; limit: number; offset: number }> {
  const sp = new URLSearchParams();
  if (params.kind && params.kind !== 'all') sp.set('kind', params.kind);
  if (params.state && params.state !== 'ALL') sp.set('state', params.state);
  if (params.category && params.category !== 'all') sp.set('category', params.category);
  if (params.search?.trim()) sp.set('search', params.search.trim());
  if (params.sort) sp.set('sort', params.sort);
  if (params.order) sp.set('order', params.order);
  if (params.limit !== undefined) sp.set('limit', String(params.limit));
  if (params.offset !== undefined) sp.set('offset', String(params.offset));
  return fetchJson(`/api/activity?${sp.toString()}`, signal);
}

export function fetchUnifiedSearch(
  q: string,
  lens: DatasetLens = 'active_2026',
  signal?: AbortSignal,
): Promise<SearchResponse> {
  const sp = new URLSearchParams({ q: q.trim(), lens });
  return fetchJson(`/api/search?${sp.toString()}`, signal);
}

export function fetchCompareCounties(
  fipsList: string[],
  lens: DatasetLens = 'active_2026',
  signal?: AbortSignal,
): Promise<CompareResponse> {
  const sp = new URLSearchParams({ fips: fipsList.join(','), lens });
  return fetchJson(`/api/compare?${sp.toString()}`, signal);
}

export async function fetchCountyTopoJson(signal?: AbortSignal): Promise<unknown> {
  return fetchJson('/data/us-counties.topo.json', signal);
}
