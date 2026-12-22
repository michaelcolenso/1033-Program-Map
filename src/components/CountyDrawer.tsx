import { useEffect, useMemo, useState } from 'react';
import { Building2, Check, ChevronRight, Copy, Download, GitCompareArrows, X } from 'lucide-react';
import { CATEGORY_MAP } from '../../shared/categories.js';
import { AGENCY_TYPE_MAP, DEMIL_MAP } from '../../shared/fsc.js';
import type { CountyDossier, DatasetLens, EquipmentCategory } from '../../shared/types.js';
import { fetchCountyDossier, getCountyCsvUrl } from '../lib/api.js';
import type { ThemeMode } from '../lib/colorScales.js';
import {
  formatCurrency,
  formatExactCurrency,
  formatNumber,
  formatOrdinal,
  formatPercent,
} from '../lib/format.js';

interface CountyDrawerProps {
  fips: string | null;
  lens: DatasetLens;
  onClose: () => void;
  onLoaded: (dossier: CountyDossier) => void;
  onSelectAgency: (agencyId: number) => void;
  compareList: string[];
  onToggleCompare: (fips: string) => void;
  initialCategoryFilter: EquipmentCategory | 'all';
  theme: ThemeMode;
}

type LedgerSort = 'cost' | 'qty' | 'unitCost' | 'desc';

export function CountyDrawer({
  fips,
  lens,
  onClose,
  onLoaded,
  onSelectAgency,
  compareList,
  onToggleCompare,
  initialCategoryFilter,
  theme,
}: CountyDrawerProps) {
  const [dossier, setDossier] = useState<CountyDossier | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ledgerQuery, setLedgerQuery] = useState('');
  const [ledgerSort, setLedgerSort] = useState<LedgerSort>('cost');
  const [activeCategory, setActiveCategory] = useState<EquipmentCategory | 'all'>('all');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setActiveCategory(initialCategoryFilter);
    setLedgerQuery('');
  }, [fips, initialCategoryFilter, lens]);

  useEffect(() => {
    if (!fips) {
      setDossier(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchCountyDossier(fips, lens, controller.signal)
      .then((res) => {
        setDossier(res);
        onLoaded(res);
        setLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') {
          setError((err as Error).message || 'Unable to load county dossier.');
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [fips, lens, onLoaded]);

  const filteredItems = useMemo(() => {
    if (!dossier) return [];
    const needle = ledgerQuery.trim().toLowerCase();
    const list = dossier.items.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) return false;
      if (
        needle &&
        !item.desc.toLowerCase().includes(needle) &&
        !(item.agencyName ?? '').toLowerCase().includes(needle) &&
        !(item.nsn ?? '').toLowerCase().includes(needle)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      switch (ledgerSort) {
        case 'qty':
          return b.qty - a.qty || b.cost - a.cost;
        case 'unitCost':
          return b.unitCost - a.unitCost || b.cost - a.cost;
        case 'desc':
          return a.desc.localeCompare(b.desc);
        case 'cost':
        default:
          return b.cost - a.cost || b.qty - a.qty;
      }
    });
  }, [dossier, ledgerQuery, ledgerSort, activeCategory]);

  if (!fips) return null;

  const isPinned = compareList.includes(fips);
  const maxItemCost = dossier?.items[0]?.cost ?? 0;
  const isActive2026 = lens === 'active_2026';

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard denial
    }
  };

  return (
    <aside
      id="county-dossier-drawer"
      className="county-drawer"
      aria-label="County 1033 Program Dossier"
    >
      <div className="drawer-header">
        <div className="drawer-title-row">
          <div>
            <div className="drawer-kicker">
              {dossier ? `${dossier.county.stateName} · FIPS ${dossier.county.fips}` : `FIPS ${fips}`}
              {isActive2026 ? ' · Active 2026' : ' · 2006–2014 Archive'}
            </div>
            <h2 className="drawer-title" id="drawer-county-name">
              {dossier ? dossier.county.name : 'Loading county…'}
            </h2>
          </div>
          <button
            id="btn-close-drawer"
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close county dossier"
          >
            <X size={16} />
          </button>
        </div>

        {dossier && (
          <>
            <div className="drawer-ranks">
              {dossier.county.rankCost && (
                <span className="rank-pill">
                  #{formatNumber(dossier.county.rankCost)} Nationally by Value
                </span>
              )}
              {dossier.county.stateRankCost && (
                <span className="rank-pill">
                  {formatOrdinal(dossier.county.stateRankCost)} in {dossier.county.stateCode}
                </span>
              )}
              {dossier.county.rankCph && (
                <span className="rank-pill">
                  #{formatNumber(dossier.county.rankCph)} Cost/Housing Unit
                </span>
              )}
              <span className="rank-pill">
                {dossier.county.populationSource === 'census_2025'
                  ? '2025 U.S. Census'
                  : 'Legacy Census'}
              </span>
            </div>

            <div className="drawer-actions">
              <button
                id="btn-drawer-compare"
                type="button"
                className={`btn-compact ${isPinned ? 'primary' : ''}`}
                onClick={() => onToggleCompare(dossier.county.fips)}
                disabled={!isPinned && compareList.length >= 3}
                title={
                  !isPinned && compareList.length >= 3
                    ? 'Maximum 3 counties in comparison'
                    : 'Pin to side-by-side Compare view'
                }
              >
                <GitCompareArrows size={13} />
                <span>{isPinned ? 'Pinned to Compare' : 'Compare'}</span>
              </button>

              <button
                id="btn-drawer-copy-link"
                type="button"
                className="btn-compact"
                onClick={handleCopyLink}
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                <span>{copied ? 'Link Copied' : 'Share Link'}</span>
              </button>

              {dossier.county.itemCount > 0 && (
                <a
                  id="btn-drawer-export-csv"
                  className="btn-compact"
                  href={getCountyCsvUrl(dossier.county.fips, lens)}
                  download
                >
                  <Download size={13} />
                  <span>Export CSV</span>
                </a>
              )}
            </div>
          </>
        )}
      </div>

      <div className="drawer-body">
        {loading && <div className="empty-state">Loading equipment records…</div>}
        {error && (
          <div className="empty-state" role="alert">
            {error}
          </div>
        )}

        {dossier && !loading && (
          <>
            {dossier.county.itemCount === 0 ? (
              <>
                <div className="empty-state">
                  <h3 style={{ marginBottom: 6 }}>No Controlled Items Currently Held</h3>
                  <p style={{ fontSize: '0.86rem' }}>
                    {dossier.county.name} has no local law enforcement agencies holding active 1033
                    transfers in the{' '}
                    {isActive2026 ? 'September 30, 2026 DLA inventory' : '2006–2014 NYT archive'}.
                    {isActive2026 &&
                      ' Statewide patrols and federal agencies are tracked separately.'}
                  </p>
                </div>
                <div className="stat-grid-2x2">
                  <div className="stat-cell">
                    <div className="stat-cell-label">Population</div>
                    <div className="stat-cell-value">{formatNumber(dossier.county.population)}</div>
                  </div>
                  <div className="stat-cell">
                    <div className="stat-cell-label">Housing Units</div>
                    <div className="stat-cell-value">{formatNumber(dossier.county.households)}</div>
                  </div>
                </div>
              </>
            ) : (
              <>
                <p className="drawer-summary-prose">
                  {isActive2026 ? (
                    <>
                      <strong>{formatNumber(dossier.county.agencyCount)}</strong> local law
                      enforcement agencies in <strong>{dossier.county.name}</strong> hold{' '}
                    </>
                  ) : (
                    <>
                      Law enforcement agencies in <strong>{dossier.county.name}</strong> received{' '}
                    </>
                  )}
                  <strong>{formatExactCurrency(dossier.county.totalCost)}</strong> in original
                  acquisition value across{' '}
                  <strong>{formatNumber(dossier.county.itemCount)}</strong> line items (
                  <strong>{formatNumber(dossier.county.totalQty)}</strong> units).
                  {dossier.county.households && dossier.county.costPerHousehold !== null && (
                    <>
                      {' '}
                      Across {formatNumber(dossier.county.households)} Census housing units, that represents{' '}
                      <strong>{formatExactCurrency(dossier.county.costPerHousehold)}</strong> per
                      housing unit
                      {dossier.stateAvgCostPerHousehold !== null
                        ? ` (vs. ${formatCurrency(dossier.stateAvgCostPerHousehold)} ${dossier.county.stateCode} avg).`
                        : '.'}
                    </>
                  )}
                </p>

                <div className="stat-grid-2x2">
                  <div className="stat-cell">
                    <div className="stat-cell-label">Local Acquisition Value</div>
                    <div className="stat-cell-value" id="drawer-total-cost">
                      {formatExactCurrency(dossier.county.totalCost)}
                    </div>
                    <div className="stat-cell-sub">
                      {formatNumber(dossier.county.totalQty)} total units
                    </div>
                  </div>

                  <div className="stat-cell">
                    <div className="stat-cell-label">Cost per Housing Unit</div>
                    <div className="stat-cell-value" id="drawer-cph">
                      {formatExactCurrency(dossier.county.costPerHousehold)}
                    </div>
                    <div className="stat-cell-sub">
                      US avg {formatCurrency(dossier.nationalAvgCostPerHousehold)}
                    </div>
                  </div>

                  <div className="stat-cell">
                    <div className="stat-cell-label">Cost per Capita</div>
                    <div className="stat-cell-value">
                      {formatExactCurrency(dossier.county.costPerCapita)}
                    </div>
                    <div className="stat-cell-sub">
                      Pop. {formatNumber(dossier.county.population)}
                    </div>
                  </div>

                  <div className="stat-cell">
                    <div className="stat-cell-label">Controlled Hardware</div>
                    <div className="stat-cell-value">
                      {formatNumber(
                        dossier.county.hardware.mraps +
                          dossier.county.hardware.aircraft +
                          dossier.county.hardware.firearms +
                          dossier.county.hardware.nightVision +
                          dossier.county.hardware.groundRobots,
                      )}
                    </div>
                    <div className="stat-cell-sub">
                      {dossier.county.hardware.mraps} MRAP · {dossier.county.hardware.aircraft} Air
                      · {dossier.county.hardware.firearms} Firearms
                    </div>
                  </div>
                </div>

                {isActive2026 && dossier.agencies.length > 0 && (
                  <div>
                    <div className="section-heading">
                      <span>Participating Local Agencies</span>
                      <span className="mono">{formatNumber(dossier.agencies.length)}</span>
                    </div>
                    <div className="agency-list">
                      {dossier.agencies.map((ag) => {
                        const typeMeta = AGENCY_TYPE_MAP[ag.agencyType];
                        return (
                          <button
                            key={ag.id}
                            type="button"
                            className="agency-list-item"
                            onClick={() => onSelectAgency(ag.id)}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 6,
                                  fontWeight: 600,
                                  fontSize: '0.8rem',
                                }}
                              >
                                <Building2 size={13} style={{ flexShrink: 0 }} />
                                <span
                                  style={{
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {ag.agencyName}
                                </span>
                              </div>
                              <div
                                style={{
                                  fontSize: '0.71rem',
                                  color: 'var(--ink-muted)',
                                  marginTop: 2,
                                }}
                              >
                                {typeMeta?.shortLabel ?? ag.agencyType} · {formatNumber(ag.totalQty)}{' '}
                                units · DEMIL D/C {formatCurrency(ag.combatCost)}
                              </div>
                            </div>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                fontFamily: 'var(--font-mono)',
                                fontSize: '0.77rem',
                                fontWeight: 600,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {formatCurrency(ag.totalCost)}
                              <ChevronRight size={14} style={{ color: 'var(--ink-muted)' }} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {isActive2026 && dossier.demilBreakdown.length > 0 && (
                  <div>
                    <div className="section-heading">
                      <span>DEMIL Control Tiers</span>
                    </div>
                    <div className="stacked-bar" aria-label="DEMIL spending proportions">
                      {dossier.demilBreakdown.map((d) => {
                        const meta = DEMIL_MAP[d.code];
                        const color = theme === 'dark' ? meta.darkColor : meta.color;
                        return (
                          <div
                            key={d.code}
                            className="stacked-segment"
                            style={{ width: `${Math.max(d.share, 2)}%`, backgroundColor: color }}
                            title={`${d.label}: ${formatCurrency(d.totalCost)} (${formatPercent(d.share)})`}
                          />
                        );
                      })}
                    </div>
                    <div className="category-legend-list">
                      {dossier.demilBreakdown.map((d) => {
                        const meta = DEMIL_MAP[d.code];
                        const color = theme === 'dark' ? meta.darkColor : meta.color;
                        return (
                          <div
                            key={d.code}
                            className="category-legend-row"
                            style={{ cursor: 'default' }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span className="cat-dot" style={{ backgroundColor: color }} />
                              <span>{d.shortLabel}</span>
                            </span>
                            <span className="mono" style={{ fontSize: '0.76rem' }}>
                              {formatCurrency(d.totalCost)} ({formatPercent(d.share)})
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <div className="section-heading">
                    <span>Equipment Mix by Category</span>
                    {activeCategory !== 'all' && (
                      <button
                        type="button"
                        className="btn-compact"
                        style={{ padding: '2px 7px', fontSize: '0.7rem' }}
                        onClick={() => setActiveCategory('all')}
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  <div className="stacked-bar" aria-label="Category spending proportions">
                    {dossier.categories.map((cat) => {
                      const meta = CATEGORY_MAP[cat.category];
                      const color = theme === 'dark' ? meta.darkColor : meta.color;
                      const widthPct =
                        dossier.county.totalCost > 0
                          ? Math.max(cat.share, 1.5)
                          : (cat.itemRows / dossier.county.itemCount) * 100;
                      return (
                        <div
                          key={cat.category}
                          className="stacked-segment"
                          style={{ width: `${widthPct}%`, backgroundColor: color }}
                          title={`${cat.label}: ${formatCurrency(cat.totalCost)} (${formatPercent(cat.share)})`}
                          onClick={() =>
                            setActiveCategory(
                              activeCategory === cat.category ? 'all' : cat.category,
                            )
                          }
                        />
                      );
                    })}
                  </div>

                  <div className="category-legend-list">
                    {dossier.categories.map((cat) => {
                      const meta = CATEGORY_MAP[cat.category];
                      const color = theme === 'dark' ? meta.darkColor : meta.color;
                      const isActive = activeCategory === cat.category;
                      return (
                        <button
                          key={cat.category}
                          type="button"
                          className={`category-legend-row ${isActive ? 'active' : ''}`}
                          onClick={() => setActiveCategory(isActive ? 'all' : cat.category)}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span
                              className="cat-dot"
                              style={{ backgroundColor: color }}
                              aria-hidden="true"
                            />
                            <span>{cat.shortLabel}</span>
                          </span>
                          <span className="mono" style={{ fontSize: '0.76rem' }}>
                            {formatCurrency(cat.totalCost)} ({formatPercent(cat.share)})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="section-heading">
                    <span>Equipment Ledger</span>
                    <span className="mono">
                      {formatNumber(filteredItems.length)} / {formatNumber(dossier.items.length)}
                    </span>
                  </div>

                  <div className="ledger-controls">
                    <input
                      id="input-ledger-filter"
                      type="search"
                      className="input-field"
                      placeholder={
                        isActive2026 ? 'Filter gear, NSN, or agency…' : 'Filter county equipment…'
                      }
                      value={ledgerQuery}
                      onChange={(e) => setLedgerQuery(e.target.value)}
                      aria-label="Filter items in county equipment ledger"
                    />
                    <select
                      id="select-ledger-sort"
                      className="select-field"
                      value={ledgerSort}
                      onChange={(e) => setLedgerSort(e.target.value as LedgerSort)}
                      aria-label="Sort county equipment items"
                    >
                      <option value="cost">Value ↓</option>
                      <option value="qty">Quantity ↓</option>
                      <option value="unitCost">Unit Cost ↓</option>
                      <option value="desc">Name A–Z</option>
                    </select>
                  </div>

                  {filteredItems.length === 0 ? (
                    <div className="empty-state" style={{ padding: '18px 12px' }}>
                      No items match your current filter.
                    </div>
                  ) : (
                    <div className="ledger-list">
                      {filteredItems.map((item) => {
                        const meta = CATEGORY_MAP[item.category];
                        const color = theme === 'dark' ? meta.darkColor : meta.color;
                        const pct =
                          maxItemCost > 0 ? Math.max((item.cost / maxItemCost) * 100, 1) : 0;

                        return (
                          <div key={`${item.id}-${item.agencyId ?? 0}`} className="ledger-item">
                            <div className="ledger-item-top">
                              <span className="ledger-desc">{item.desc}</span>
                              <span className="ledger-cost">{formatExactCurrency(item.cost)}</span>
                            </div>
                            <div className="ledger-item-meta">
                              <span>
                                Qty <strong className="mono">{formatNumber(item.qty)}</strong>
                                {item.qty > 0 && item.unitCost > 0
                                  ? ` · ${formatCurrency(item.unitCost)}/ea`
                                  : ''}
                                {item.agencyName ? ` · ${item.agencyName}` : ''}
                                {item.shipDate ? ` · ${item.shipDate}` : ''}
                                {!isActive2026 && item.transferCount > 1
                                  ? ` · ${item.transferCount} transfers`
                                  : ''}
                              </span>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                {item.demilCode && (
                                  <span className={`demil-badge demil-${item.demilCode}`}>
                                    {item.demilCode}
                                  </span>
                                )}
                                <span
                                  className="cat-dot"
                                  style={{ backgroundColor: color }}
                                  aria-hidden="true"
                                />
                                <span>{meta.shortLabel}</span>
                              </span>
                            </div>
                            {item.cost > 0 && (
                              <div className="ledger-bar-track" aria-hidden="true">
                                <div
                                  className="ledger-bar-fill"
                                  style={{ width: `${pct}%`, backgroundColor: color }}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
