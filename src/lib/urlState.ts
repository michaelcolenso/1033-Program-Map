import type {
  DatasetLens,
  DemilFilter,
  EquipmentCategory,
  MetricKey,
} from '../../shared/types.js';

export type AppView = 'map' | 'activity' | 'analytics' | 'compare';
export type MapRenderMode = '2d' | '3d';

export interface UrlAppState {
  lens: DatasetLens;
  view: AppView;
  county: string | null;
  agency: number | null;
  metric: MetricKey;
  category: EquipmentCategory | 'all';
  demil: DemilFilter;
  yearMin: number | null;
  yearMax: number | null;
  bubbles: boolean;
  q: string;
  mode: MapRenderMode;
  compare: string[];
  state: string | null;
}

const VALID_METRICS = new Set<MetricKey>([
  'costPerHousehold',
  'totalCost',
  'costPerCapita',
  'totalQty',
  'itemCount',
]);

const VALID_CATEGORIES = new Set<EquipmentCategory | 'all'>([
  'all',
  'armored_vehicles',
  'aircraft',
  'weapons',
  'optics_nvg',
  'tactical_gear',
  'vehicles_machinery',
  'comms_electronics',
  'other',
]);

const VALID_DEMIL = new Set<DemilFilter>(['all', 'combat', 'D', 'C', 'F', 'Q', 'E', 'A']);

function parseYear(raw: string | null): number | null {
  if (!raw || !/^\d{4}$/.test(raw)) return null;
  const yr = Number(raw);
  return yr >= 1990 && yr <= 2026 ? yr : null;
}

export function parseUrlState(search: string): UrlAppState {
  const params = new URLSearchParams(search);

  const lens: DatasetLens =
    params.get('lens') === 'historical_2014' ? 'historical_2014' : 'active_2026';

  const rawView = params.get('view');
  const view: AppView =
    rawView === 'activity' || rawView === 'analytics' || rawView === 'compare' ? rawView : 'map';

  const rawCounty = params.get('county');
  const county = rawCounty && /^\d{5}$/.test(rawCounty) ? rawCounty : null;

  const rawAgency = params.get('agency');
  const parsedAgency = rawAgency && /^\d+$/.test(rawAgency) ? Number(rawAgency) : null;
  const agency = parsedAgency && parsedAgency > 0 && !county ? parsedAgency : null;

  const rawMetric = params.get('metric') as MetricKey | null;
  const metric: MetricKey =
    rawMetric && VALID_METRICS.has(rawMetric) ? rawMetric : 'costPerHousehold';

  const rawCategory = params.get('category') as (EquipmentCategory | 'all') | null;
  const category: EquipmentCategory | 'all' =
    rawCategory && VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'all';

  const rawDemil = params.get('demil') as DemilFilter | null;
  const demil: DemilFilter =
    lens === 'active_2026' && rawDemil && VALID_DEMIL.has(rawDemil) ? rawDemil : 'all';

  let yearMin = lens === 'active_2026' ? parseYear(params.get('yearMin')) : null;
  let yearMax = lens === 'active_2026' ? parseYear(params.get('yearMax')) : null;
  if (yearMin !== null && yearMax !== null && yearMin > yearMax) {
    [yearMin, yearMax] = [yearMax, yearMin];
  }

  const bubbles = lens === 'active_2026' && (params.get('bubbles') === '1' || params.get('bubbles') === 'true');
  const q = params.get('q')?.trim() ?? '';
  const mode: MapRenderMode = params.get('mode') === '3d' ? '3d' : '2d';

  const rawCompare = params.get('compare') ?? '';
  const compare = Array.from(
    new Set(
      rawCompare
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^\d{5}$/.test(s)),
    ),
  ).slice(0, 3);

  const rawState = params.get('state')?.trim().toUpperCase() ?? null;
  const state = rawState && /^[A-Z]{2}$/.test(rawState) ? rawState : null;

  return {
    lens,
    view,
    county,
    agency,
    metric,
    category,
    demil,
    yearMin,
    yearMax,
    bubbles,
    q,
    mode,
    compare,
    state,
  };
}

export function serializeUrlState(state: UrlAppState): string {
  const params = new URLSearchParams();
  if (state.lens !== 'active_2026') params.set('lens', state.lens);
  if (state.view !== 'map') params.set('view', state.view);
  if (state.county) params.set('county', state.county);
  if (state.agency && !state.county) params.set('agency', String(state.agency));
  if (state.metric !== 'costPerHousehold') params.set('metric', state.metric);
  if (state.category !== 'all') params.set('category', state.category);
  if (state.lens === 'active_2026' && state.demil !== 'all') params.set('demil', state.demil);
  if (state.lens === 'active_2026' && state.yearMin !== null) {
    params.set('yearMin', String(state.yearMin));
  }
  if (state.lens === 'active_2026' && state.yearMax !== null) {
    params.set('yearMax', String(state.yearMax));
  }
  if (state.lens === 'active_2026' && state.bubbles) params.set('bubbles', '1');
  if (state.q.trim()) params.set('q', state.q.trim());
  if (state.mode !== '2d') params.set('mode', state.mode);
  if (state.compare.length > 0) params.set('compare', state.compare.join(','));
  if (state.state) params.set('state', state.state);

  const str = params.toString();
  return str ? `?${str}` : '';
}
