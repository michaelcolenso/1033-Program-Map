import { CATEGORY_MAP } from '../../shared/categories.js';
import { AGENCY_TYPES } from '../../shared/fsc.js';
import type {
  DatasetLens,
  DemilFilter,
  EquipmentCategory,
  MetricKey,
} from '../../shared/types.js';
import {
  getLegendBuckets,
  METRIC_DEFINITIONS,
  type ThemeMode,
  ZERO_FILL_COLOR,
} from '../lib/colorScales.js';
import { formatNumber } from '../lib/format.js';

interface MapLegendProps {
  lens: DatasetLens;
  metric: MetricKey;
  category: EquipmentCategory | 'all';
  demil: DemilFilter;
  yearMin: number | null;
  yearMax: number | null;
  gearQuery: string;
  bubbles: boolean;
  agencyPointCount: number;
  theme: ThemeMode;
}

const BUBBLE_LEGEND_TYPES = AGENCY_TYPES.filter((a) => a.mapsToCounty && a.type !== 'territory');

export function MapLegend({
  lens,
  metric,
  category,
  demil,
  yearMin,
  yearMax,
  gearQuery,
  bubbles,
  agencyPointCount,
  theme,
}: MapLegendProps) {
  const isActive2026 = lens === 'active_2026';
  const hasDynamicFilter = Boolean(
    gearQuery || (isActive2026 && (demil !== 'all' || yearMin !== null || yearMax !== null)),
  );
  const def = METRIC_DEFINITIONS[metric];
  const buckets = getLegendBuckets(metric, category, hasDynamicFilter, theme);

  const contextParts: string[] = [];
  if (gearQuery) contextParts.push(`Matching "${gearQuery}"`);
  if (category !== 'all') contextParts.push(CATEGORY_MAP[category].shortLabel);
  if (isActive2026 && demil !== 'all') {
    contextParts.push(demil === 'combat' ? 'DEMIL D/C Controlled' : `DEMIL ${demil}`);
  }
  if (isActive2026 && (yearMin !== null || yearMax !== null)) {
    contextParts.push(`Shipped ${yearMin ?? 1990}–${yearMax ?? 2026}`);
  }

  const context =
    contextParts.length > 0
      ? contextParts.join(' · ')
      : isActive2026
        ? 'Active Controlled Inventory (Sep 30, 2026)'
        : 'Historical Transfers (2006–2014)';

  return (
    <aside className="map-legend" aria-label="Map color legend">
      <div className="legend-header">
        <div className="legend-title">{def.label}</div>
        <div className="legend-subtitle">{context}</div>
      </div>

      <div className="legend-steps" aria-hidden="true">
        {buckets.map((b) => (
          <div
            key={b.label}
            className="legend-swatch"
            style={{ backgroundColor: b.color }}
          />
        ))}
      </div>

      <div className="legend-labels">
        {buckets.map((b) => (
          <div key={b.label} className="legend-row">
            <span className="legend-row-left">
              <span className="legend-chip" style={{ backgroundColor: b.color }} />
              <span>{b.label}</span>
            </span>
          </div>
        ))}
        <div className="legend-row">
          <span className="legend-row-left">
            <span
              className="legend-chip"
              style={{ backgroundColor: ZERO_FILL_COLOR[theme] }}
            />
            <span>{isActive2026 ? 'No controlled items currently held' : 'No recorded acquisitions'}</span>
          </span>
        </div>
      </div>

      {bubbles && isActive2026 && (
        <div className="legend-bubbles-section">
          <div className="legend-title" style={{ fontSize: '0.73rem' }}>
            Local Agencies ({formatNumber(agencyPointCount)} plotted)
          </div>
          <div className="legend-bubbles-grid">
            {BUBBLE_LEGEND_TYPES.map((t) => (
              <span
                key={t.type}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: '0.7rem',
                  color: 'var(--ink-secondary)',
                }}
              >
                <span
                  className="legend-bubble-dot"
                  style={{ backgroundColor: theme === 'dark' ? t.darkColor : t.color }}
                />
                <span>{t.shortLabel}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="legend-source">
        {isActive2026
          ? 'Source: DoD DLA LESO (09/30/2026) & 2025 U.S. Census. Click any county or agency bubble to inspect its ledger.'
          : 'Source: DoD DLA 1033 Program via The New York Times Upshot (2006–2014).'}
      </div>
    </aside>
  );
}
