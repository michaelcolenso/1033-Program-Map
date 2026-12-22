import type { ExpressionSpecification } from 'maplibre-gl';
import { AGENCY_TYPE_MAP } from '../../shared/fsc.js';
import type { DatasetLens, EquipmentCategory, MetricKey } from '../../shared/types.js';
import { formatCompactCurrency, formatCompactNumber } from './format.js';

export type ThemeMode = 'light' | 'dark';

export interface MetricDefinition {
  key: MetricKey;
  label: string;
  shortLabel: string;
  description: string;
  stops: [number, number, number, number, number];
  isCurrency: boolean;
}

export const METRIC_DEFINITIONS: Record<MetricKey, MetricDefinition> = {
  costPerHousehold: {
    key: 'costPerHousehold',
    label: 'Cost per Housing Unit',
    shortLabel: 'Cost / Housing Unit',
    description: 'Total original military acquisition value divided by Census county housing units.',
    stops: [1, 10, 50, 150, 500],
    isCurrency: true,
  },
  totalCost: {
    key: 'totalCost',
    label: 'Total Acquisition Value',
    shortLabel: 'Total Value',
    description: 'Cumulative original DoD acquisition dollar value of equipment transferred.',
    stops: [25_000, 250_000, 1_000_000, 5_000_000, 15_000_000],
    isCurrency: true,
  },
  costPerCapita: {
    key: 'costPerCapita',
    label: 'Cost per Capita',
    shortLabel: 'Cost / Capita',
    description: 'Total original military acquisition value divided by county population.',
    stops: [0.5, 4, 20, 60, 200],
    isCurrency: true,
  },
  totalQty: {
    key: 'totalQty',
    label: 'Equipment Units Received',
    shortLabel: 'Total Units',
    description: 'Total physical unit count across all DoD 1033 transfers.',
    stops: [25, 250, 1_000, 5_000, 25_000],
    isCurrency: false,
  },
  itemCount: {
    key: 'itemCount',
    label: 'Equipment Line Items',
    shortLabel: 'Item Diversity',
    description: 'Number of distinct military equipment line-item types received.',
    stops: [5, 25, 75, 200, 500],
    isCurrency: false,
  },
};

export const CHOROPLETH_RAMPS: Record<ThemeMode, readonly [string, string, string, string, string]> = {
  light: ['#F2E8D5', '#E8B87D', '#DC7644', '#B83B2A', '#6B1218'],
  dark: ['#2B2623', '#6E3F24', '#B55828', '#DF4B2C', '#FF8A4C'],
};

export const ZERO_FILL_COLOR: Record<ThemeMode, string> = {
  light: '#E2DFD6',
  dark: '#1D2129',
};

export interface LegendBucket {
  color: string;
  label: string;
}

function formatStopValue(val: number, isCurrency: boolean): string {
  return isCurrency ? formatCompactCurrency(val) : formatCompactNumber(val);
}

export function getActiveMetricStops(
  metric: MetricKey,
  category: EquipmentCategory | 'all',
  hasDynamicFilter: boolean,
): [number, number, number, number, number] {
  if (hasDynamicFilter) {
    if (metric === 'totalQty') return [1, 5, 20, 100, 500];
    if (metric === 'itemCount') return [1, 2, 4, 8, 16];
    if (metric === 'costPerHousehold') return [0.1, 1, 5, 25, 100];
    if (metric === 'costPerCapita') return [0.05, 0.5, 2, 10, 50];
    return [5_000, 50_000, 250_000, 1_000_000, 5_000_000];
  }

  if (category !== 'all') {
    if (metric === 'totalQty') return [1, 10, 50, 250, 1_500];
    if (metric === 'costPerHousehold') return [0.25, 2, 10, 40, 150];
    if (metric === 'costPerCapita') return [0.1, 1, 4, 15, 60];
    if (metric === 'totalCost') return [10_000, 75_000, 350_000, 1_500_000, 7_500_000];
  }

  return METRIC_DEFINITIONS[metric].stops;
}

export function getColorForValue(
  value: number | null | undefined,
  stops: [number, number, number, number, number],
  theme: ThemeMode,
): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) {
    return ZERO_FILL_COLOR[theme];
  }
  const ramp = CHOROPLETH_RAMPS[theme];
  if (value < stops[1]) return ramp[0];
  if (value < stops[2]) return ramp[1];
  if (value < stops[3]) return ramp[2];
  if (value < stops[4]) return ramp[3];
  return ramp[4];
}

export function getLegendBuckets(
  metric: MetricKey,
  category: EquipmentCategory | 'all',
  hasDynamicFilter: boolean,
  theme: ThemeMode,
): LegendBucket[] {
  const def = METRIC_DEFINITIONS[metric];
  const stops = getActiveMetricStops(metric, category, hasDynamicFilter);
  const ramp = CHOROPLETH_RAMPS[theme];
  const fmt = (v: number) => formatStopValue(v, def.isCurrency);

  return [
    { color: ramp[0], label: `< ${fmt(stops[1])}` },
    { color: ramp[1], label: `${fmt(stops[1])} – ${fmt(stops[2])}` },
    { color: ramp[2], label: `${fmt(stops[2])} – ${fmt(stops[3])}` },
    { color: ramp[3], label: `${fmt(stops[3])} – ${fmt(stops[4])}` },
    { color: ramp[4], label: `${fmt(stops[4])}+` },
  ];
}

export function getActivePropertyName(
  metric: MetricKey,
  category: EquipmentCategory | 'all',
  hasDynamicFilter: boolean,
  lens: DatasetLens = 'active_2026',
): string {
  if (hasDynamicFilter) {
    if (metric === 'totalQty') return 'q_active';
    if (metric === 'itemCount') return 'i_active';
    if (metric === 'costPerHousehold') return 'cph_active';
    if (metric === 'costPerCapita') return 'cpc_active';
    return 'c_active';
  }

  const isHist = lens === 'historical_2014';

  if (category !== 'all') {
    if (metric === 'totalQty') return isHist ? `hq_${category}` : `q_${category}`;
    if (metric === 'costPerHousehold') return isHist ? `hcph_${category}` : `cph_${category}`;
    if (metric === 'costPerCapita') return isHist ? `hcpc_${category}` : `cpc_${category}`;
    if (metric === 'totalCost') return isHist ? `hc_${category}` : `c_${category}`;
    return isHist ? 'h_items' : 'items';
  }

  switch (metric) {
    case 'costPerHousehold':
      return isHist ? 'h_cph' : 'cph';
    case 'totalCost':
      return isHist ? 'h_cost' : 'cost';
    case 'costPerCapita':
      return isHist ? 'h_cpc' : 'cpc';
    case 'totalQty':
      return isHist ? 'h_qty' : 'qty';
    case 'itemCount':
      return isHist ? 'h_items' : 'items';
  }
}

export function buildChoroplethExpression(
  propName: string,
  stops: [number, number, number, number, number],
  theme: ThemeMode,
): ExpressionSpecification {
  const ramp = CHOROPLETH_RAMPS[theme];
  const zero = ZERO_FILL_COLOR[theme];

  return [
    'case',
    ['<=', ['coalesce', ['get', propName], 0], 0],
    zero,
    [
      'step',
      ['coalesce', ['get', propName], 0],
      ramp[0],
      stops[1],
      ramp[1],
      stops[2],
      ramp[2],
      stops[3],
      ramp[3],
      stops[4],
      ramp[4],
    ],
  ];
}

export function buildExtrusionHeightExpression(
  propName: string,
  stops: [number, number, number, number, number],
): ExpressionSpecification {
  return [
    'case',
    ['<=', ['coalesce', ['get', propName], 0], 0],
    0,
    [
      'interpolate',
      ['linear'],
      ['coalesce', ['get', propName], 0],
      0,
      2_000,
      stops[1],
      18_000,
      stops[2],
      55_000,
      stops[3],
      125_000,
      stops[4],
      240_000,
      stops[4] * 3,
      400_000,
    ],
  ];
}

export function buildAgencyBubbleColorExpression(theme: ThemeMode): ExpressionSpecification {
  const pick = (key: keyof typeof AGENCY_TYPE_MAP) =>
    theme === 'dark' ? AGENCY_TYPE_MAP[key].darkColor : AGENCY_TYPE_MAP[key].color;

  return [
    'match',
    ['get', 'type'],
    'municipal_pd',
    pick('municipal_pd'),
    'county_sheriff',
    pick('county_sheriff'),
    'campus_school',
    pick('campus_school'),
    'tribal',
    pick('tribal'),
    'task_force',
    pick('task_force'),
    'statewide',
    pick('statewide'),
    'federal',
    pick('federal'),
    'territory',
    pick('territory'),
    pick('municipal_pd'),
  ];
}
