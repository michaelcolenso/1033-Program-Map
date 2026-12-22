import { useEffect, useState } from 'react';
import { MapPin, Plus, X } from 'lucide-react';
import { CATEGORY_MAP } from '../../shared/categories.js';
import type { CompareResponse, DatasetLens, SearchCountyHit } from '../../shared/types.js';
import { fetchCompareCounties, fetchUnifiedSearch } from '../lib/api.js';
import type { ThemeMode } from '../lib/colorScales.js';
import {
  formatCompactCurrency,
  formatCurrency,
  formatExactCurrency,
  formatNumber,
  formatPercent,
} from '../lib/format.js';

interface CompareViewProps {
  lens: DatasetLens;
  compareList: string[];
  onAddCompare: (fips: string) => void;
  onRemoveCompare: (fips: string) => void;
  onSetCompareList: (fipsList: string[]) => void;
  onInspectCountyOnMap: (fips: string) => void;
  theme: ThemeMode;
}

const PRESET_COMPARISONS = [
  {
    label: 'Major Metros (Los Angeles CA · Maricopa AZ · Harris TX)',
    fips: ['06037', '04013', '48201'],
  },
  {
    label: 'Top Active 2026 Counties (Los Angeles CA · Sacramento CA · Pinal AZ)',
    fips: ['06037', '06067', '04021'],
  },
  {
    label: 'Virginia Disambiguation (Bedford County vs Bedford City)',
    fips: ['51019', '51515'],
  },
];

export function CompareView({
  lens,
  compareList,
  onAddCompare,
  onRemoveCompare,
  onSetCompareList,
  onInspectCountyOnMap,
  theme,
}: CompareViewProps) {
  const [data, setData] = useState<CompareResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerHits, setPickerHits] = useState<SearchCountyHit[]>([]);

  useEffect(() => {
    if (compareList.length === 0) {
      setData(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    fetchCompareCounties(compareList, lens, controller.signal)
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') setLoading(false);
      });
    return () => controller.abort();
  }, [compareList, lens]);

  useEffect(() => {
    const trimmed = pickerQuery.trim();
    if (!trimmed) {
      setPickerHits([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchUnifiedSearch(trimmed, lens, controller.signal)
        .then((res) => setPickerHits(res.counties))
        .catch(() => {});
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [pickerQuery, lens]);

  const isActive2026 = lens === 'active_2026';

  return (
    <main className="page-container">
      <div className="page-intro">
        <div>
          <h2>Side-by-Side County Comparison</h2>
          <p>
            Pin up to 3 counties under the{' '}
            <strong>{isActive2026 ? 'Active Sep 2026 Inventory' : '2006–2014 Historical Archive'}</strong>{' '}
            lens to compare acquisition value, household burden, category mix, and shared hardware.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {PRESET_COMPARISONS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="btn-compact"
              onClick={() => onSetCompareList(preset.fips)}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <section className="editorial-panel">
        <div className="toolbar-row">
          <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: 420 }}>
            <input
              id="input-compare-picker"
              type="search"
              className="input-field"
              style={{ width: '100%' }}
              placeholder={
                compareList.length >= 3
                  ? 'Maximum 3 counties selected — remove one to add another'
                  : 'Add a U.S. county by name or FIPS code…'
              }
              disabled={compareList.length >= 3}
              value={pickerQuery}
              onChange={(e) => setPickerQuery(e.target.value)}
            />
            {pickerHits.length > 0 && pickerQuery.trim() && (
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  left: 0,
                  right: 0,
                  zIndex: 25,
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 'var(--radius-md)',
                  boxShadow: 'var(--shadow-lg)',
                  padding: 6,
                  maxHeight: 260,
                  overflowY: 'auto',
                }}
              >
                {pickerHits.map((hit) => {
                  const already = compareList.includes(hit.fips);
                  return (
                    <button
                      key={hit.fips}
                      type="button"
                      className="command-item"
                      disabled={already}
                      onClick={() => {
                        onAddCompare(hit.fips);
                        setPickerQuery('');
                        setPickerHits([]);
                      }}
                    >
                      <span>
                        <strong>{hit.name}</strong> ({hit.fips})
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span className="mono">{formatCompactCurrency(hit.totalCost)}</span>
                        <Plus size={14} />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
            {compareList.length} / 3 selected
          </div>
        </div>
      </section>

      {compareList.length === 0 ? (
        <section className="editorial-panel">
          <div className="empty-state">
            <h3 style={{ marginBottom: 8 }}>No Counties Selected Yet</h3>
            <p style={{ maxWidth: 480, margin: '0 auto 14px', fontSize: '0.88rem' }}>
              Search above, click “Compare” inside any county dossier on the map, or load one of
              the editorial presets above.
            </p>
            <button
              type="button"
              className="btn-compact primary"
              onClick={() => onSetCompareList(PRESET_COMPARISONS[0].fips)}
            >
              Load Major Metros Comparison
            </button>
          </div>
        </section>
      ) : loading && !data ? (
        <section className="editorial-panel">
          <div className="empty-state">Loading side-by-side comparison…</div>
        </section>
      ) : data ? (
        <>
          <div className="compare-grid">
            {data.counties.map((dossier) => {
              const c = dossier.county;
              return (
                <article key={c.fips} className="compare-card">
                  <div className="compare-card-head">
                    <div>
                      <div className="drawer-kicker">
                        {c.stateName} · FIPS {c.fips}
                      </div>
                      <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.25rem', marginTop: 2 }}>
                        {c.name}
                      </h3>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn-compact"
                        onClick={() => onInspectCountyOnMap(c.fips)}
                        title="Open on map"
                      >
                        <MapPin size={12} />
                      </button>
                      <button
                        type="button"
                        className="btn-compact"
                        onClick={() => onRemoveCompare(c.fips)}
                        aria-label={`Remove ${c.name} from comparison`}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  </div>

                  <div className="stat-grid-2x2">
                    <div className="stat-cell">
                      <div className="stat-cell-label">Total Value</div>
                      <div className="stat-cell-value">{formatCompactCurrency(c.totalCost)}</div>
                      <div className="stat-cell-sub">{formatExactCurrency(c.totalCost)}</div>
                    </div>
                    <div className="stat-cell">
                      <div className="stat-cell-label">Cost / Housing Unit</div>
                      <div className="stat-cell-value">{formatCurrency(c.costPerHousehold)}</div>
                      <div className="stat-cell-sub">
                        {c.rankCph ? `#${formatNumber(c.rankCph)} nationally` : '—'}
                      </div>
                    </div>
                    <div className="stat-cell">
                      <div className="stat-cell-label">
                        {isActive2026 ? 'Local Agencies' : 'Population'}
                      </div>
                      <div className="stat-cell-value">
                        {isActive2026 ? formatNumber(c.agencyCount) : formatNumber(c.population)}
                      </div>
                      <div className="stat-cell-sub">
                        Pop. {formatNumber(c.population)}
                      </div>
                    </div>
                    <div className="stat-cell">
                      <div className="stat-cell-label">Units / Line Items</div>
                      <div className="stat-cell-value">{formatNumber(c.totalQty)}</div>
                      <div className="stat-cell-sub">{formatNumber(c.itemCount)} distinct items</div>
                    </div>
                  </div>

                  {isActive2026 && (
                    <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>
                      <strong className="mono">{c.hardware.mraps}</strong> MRAP ·{' '}
                      <strong className="mono">{c.hardware.aircraft}</strong> Air ·{' '}
                      <strong className="mono">{c.hardware.firearms}</strong> Firearms ·{' '}
                      <strong className="mono">{c.hardware.nightVision}</strong> NVG ·{' '}
                      <strong className="mono">{c.hardware.groundRobots}</strong> Robots
                    </div>
                  )}

                  {dossier.categories.length > 0 && (
                    <div>
                      <div className="section-heading">Category Mix</div>
                      <div className="stacked-bar" style={{ marginBottom: 8 }}>
                        {dossier.categories.map((cat) => {
                          const meta = CATEGORY_MAP[cat.category];
                          return (
                            <div
                              key={cat.category}
                              className="stacked-segment"
                              style={{
                                width: `${Math.max(cat.share, 2)}%`,
                                backgroundColor: theme === 'dark' ? meta.darkColor : meta.color,
                              }}
                              title={`${cat.label}: ${formatCurrency(cat.totalCost)}`}
                            />
                          );
                        })}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {dossier.categories.slice(0, 4).map((cat) => {
                          const meta = CATEGORY_MAP[cat.category];
                          return (
                            <div
                              key={cat.category}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                fontSize: '0.76rem',
                                color: 'var(--ink-secondary)',
                              }}
                            >
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                <span
                                  className="cat-dot"
                                  style={{
                                    backgroundColor:
                                      theme === 'dark' ? meta.darkColor : meta.color,
                                  }}
                                />
                                {meta.shortLabel}
                              </span>
                              <span className="mono">{formatPercent(cat.share)}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="section-heading">Top Acquisitions</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {dossier.items.slice(0, 6).map((item) => (
                        <div
                          key={`${item.id}-${item.agencyId ?? 0}`}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: 8,
                            fontSize: '0.79rem',
                            paddingBottom: 6,
                            borderBottom: '1px solid var(--border-subtle)',
                          }}
                        >
                          <span style={{ fontWeight: 500 }}>
                            {item.desc}{' '}
                            <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                              (×{formatNumber(item.qty)})
                            </span>
                          </span>
                          <span className="mono" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                            {formatCurrency(item.cost)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {data.sharedEquipment.length > 0 && (
            <section className="editorial-panel">
              <div className="panel-header">
                <div>
                  <div className="panel-title">Shared Equipment Across Selected Counties</div>
                  <div className="panel-subtitle">
                    Military equipment types received by at least two of your selected counties
                  </div>
                </div>
              </div>

              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Equipment Description</th>
                      <th>Category</th>
                      {data.counties.map((d) => (
                        <th key={d.county.fips} className="align-right">
                          {d.county.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.sharedEquipment.map((row) => {
                      const meta = CATEGORY_MAP[row.category];
                      return (
                        <tr key={row.desc}>
                          <td style={{ fontWeight: 600 }}>{row.desc}</td>
                          <td>{meta.shortLabel}</td>
                          {data.counties.map((d) => {
                            const cell = row.counties[d.county.fips];
                            return (
                              <td key={d.county.fips} className="align-right mono">
                                {cell
                                  ? `${formatNumber(cell.qty)} (${formatCurrency(cell.cost)})`
                                  : '—'}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      ) : null}
    </main>
  );
}
