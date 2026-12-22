import { useEffect, useMemo, useState } from 'react';
import { Building2, Check, Copy, Download, MapPin, X } from 'lucide-react';
import { CATEGORY_MAP } from '../../shared/categories.js';
import { AGENCY_TYPE_MAP, DEMIL_MAP } from '../../shared/fsc.js';
import type { AgencyDossier, EquipmentCategory } from '../../shared/types.js';
import { fetchAgencyDossier, getAgencyCsvUrl } from '../lib/api.js';
import type { ThemeMode } from '../lib/colorScales.js';
import {
  formatCompactCurrency,
  formatCurrency,
  formatExactCurrency,
  formatNumber,
  formatPercent,
} from '../lib/format.js';

interface AgencyDrawerProps {
  agencyId: number | null;
  onClose: () => void;
  onLoaded: (dossier: AgencyDossier) => void;
  onInspectCounty: (fips: string) => void;
  theme: ThemeMode;
}

type AgencyLedgerSort = 'cost' | 'qty' | 'unitCost' | 'shipDate' | 'desc';

export function AgencyDrawer({
  agencyId,
  onClose,
  onLoaded,
  onInspectCounty,
  theme,
}: AgencyDrawerProps) {
  const [dossier, setDossier] = useState<AgencyDossier | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ledgerQuery, setLedgerQuery] = useState('');
  const [ledgerSort, setLedgerSort] = useState<AgencyLedgerSort>('cost');
  const [activeCategory, setActiveCategory] = useState<EquipmentCategory | 'all'>('all');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setActiveCategory('all');
    setLedgerQuery('');
  }, [agencyId]);

  useEffect(() => {
    if (!agencyId) {
      setDossier(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchAgencyDossier(agencyId, controller.signal)
      .then((res) => {
        setDossier(res);
        onLoaded(res);
        setLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') {
          setError((err as Error).message || 'Unable to load agency dossier.');
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [agencyId, onLoaded]);

  const filteredItems = useMemo(() => {
    if (!dossier) return [];
    const needle = ledgerQuery.trim().toLowerCase();
    const list = dossier.items.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) return false;
      if (
        needle &&
        !item.desc.toLowerCase().includes(needle) &&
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
        case 'shipDate':
          return (b.shipDate ?? '').localeCompare(a.shipDate ?? '') || b.cost - a.cost;
        case 'desc':
          return a.desc.localeCompare(b.desc);
        case 'cost':
        default:
          return b.cost - a.cost || b.qty - a.qty;
      }
    });
  }, [dossier, ledgerQuery, ledgerSort, activeCategory]);

  if (!agencyId) return null;

  const agency = dossier?.agency;
  const typeMeta = agency ? AGENCY_TYPE_MAP[agency.agencyType] : null;
  const maxItemCost = dossier?.items[0]?.cost ?? 0;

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
      id="agency-dossier-drawer"
      className="county-drawer"
      aria-label="Law Enforcement Agency 1033 Program Dossier"
    >
      <div className="drawer-header">
        <div className="drawer-title-row">
          <div>
            <div className="drawer-kicker">
              <Building2 size={12} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
              {agency ? `${agency.stateCode} · Agency #${agency.id}` : `Agency #${agencyId}`}
            </div>
            <h2 className="drawer-title" id="drawer-agency-name">
              {agency ? agency.agencyName : 'Loading agency…'}
            </h2>
          </div>
          <button
            id="btn-close-agency-drawer"
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close agency dossier"
          >
            <X size={16} />
          </button>
        </div>

        {agency && typeMeta && (
          <>
            <div className="drawer-ranks">
              <span
                className="agency-type-badge"
                style={{
                  borderColor: theme === 'dark' ? typeMeta.darkColor : typeMeta.color,
                  color: theme === 'dark' ? typeMeta.darkColor : typeMeta.color,
                }}
              >
                {typeMeta.label}
              </span>
              {agency.countyName && (
                <span className="rank-pill">{agency.countyName}</span>
              )}
              {agency.latestShipDate && (
                <span className="rank-pill">Latest Ship: {agency.latestShipDate}</span>
              )}
            </div>

            <div className="drawer-actions">
              {agency.fips && (
                <button
                  id="btn-agency-view-county"
                  type="button"
                  className="btn-compact primary"
                  onClick={() => onInspectCounty(agency.fips!)}
                >
                  <MapPin size={13} />
                  <span>{agency.countyName ?? 'View County'}</span>
                </button>
              )}

              <button
                id="btn-agency-copy-link"
                type="button"
                className="btn-compact"
                onClick={handleCopyLink}
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                <span>{copied ? 'Link Copied' : 'Share Link'}</span>
              </button>

              <a
                id="btn-agency-export-csv"
                className="btn-compact"
                href={getAgencyCsvUrl(agency.id)}
                download
              >
                <Download size={13} />
                <span>Export CSV</span>
              </a>
            </div>
          </>
        )}
      </div>

      <div className="drawer-body">
        {loading && <div className="empty-state">Loading agency inventory…</div>}
        {error && (
          <div className="empty-state" role="alert">
            {error}
          </div>
        )}

        {dossier && agency && !loading && (
          <>
            {!typeMeta?.mapsToCounty && (
              <div className="statewide-callout">
                <strong>Jurisdiction Separation:</strong> Because this is a{' '}
                <strong>{typeMeta?.label.toLowerCase()}</strong> operating across state/federal
                boundaries, its controlled inventory is excluded from county choropleths so capital
                counties are not skewed.
              </div>
            )}

            <div className="stat-grid-2x2">
              <div className="stat-cell">
                <div className="stat-cell-label">Active Inventory OAV</div>
                <div className="stat-cell-value" id="agency-drawer-total-cost">
                  {formatExactCurrency(agency.totalCost)}
                </div>
                <div className="stat-cell-sub">{formatNumber(agency.totalQty)} total units</div>
              </div>

              <div className="stat-cell">
                <div className="stat-cell-label">DEMIL D + C Controlled</div>
                <div className="stat-cell-value">{formatExactCurrency(agency.combatCost)}</div>
                <div className="stat-cell-sub">
                  {agency.totalCost > 0
                    ? `${formatPercent((agency.combatCost / agency.totalCost) * 100)} of agency value`
                    : '0%'}
                </div>
              </div>

              <div className="stat-cell">
                <div className="stat-cell-label">Active Property Rows</div>
                <div className="stat-cell-value">{formatNumber(agency.itemCount)}</div>
                <div className="stat-cell-sub">
                  {formatNumber(dossier.items.length)} grouped NSN types
                </div>
              </div>

              <div className="stat-cell">
                <div className="stat-cell-label">Controlled Hardware</div>
                <div className="stat-cell-value">
                  {formatNumber(
                    agency.hardware.mraps +
                      agency.hardware.aircraft +
                      agency.hardware.firearms +
                      agency.hardware.nightVision +
                      agency.hardware.groundRobots,
                  )}
                </div>
                <div className="stat-cell-sub">
                  {agency.hardware.mraps} MRAP · {agency.hardware.aircraft} Air ·{' '}
                  {agency.hardware.firearms} Firearms · {agency.hardware.nightVision} NVG ·{' '}
                  {agency.hardware.groundRobots} Robots
                </div>
              </div>
            </div>

            {dossier.demilBreakdown.length > 0 && (
              <div>
                <div className="section-heading">
                  <span>DEMIL Classification Breakdown</span>
                </div>
                <div className="stacked-bar" aria-label="Agency DEMIL proportions">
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
                      <div key={d.code} className="category-legend-row" style={{ cursor: 'default' }}>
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

            {dossier.categories.length > 0 && (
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
                          <span className="cat-dot" style={{ backgroundColor: color }} />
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
            )}

            {dossier.timeline.length > 1 && (
              <div>
                <div className="section-heading">
                  <span>Ship-Year Profile</span>
                  <span className="mono">
                    {dossier.timeline[0]?.year}–
                    {dossier.timeline[dossier.timeline.length - 1]?.year}
                  </span>
                </div>
                {(() => {
                  const maxYearCost = Math.max(...dossier.timeline.map((t) => t.totalCost), 1);
                  return (
                    <svg
                      viewBox={`0 0 ${Math.max(dossier.timeline.length * 14, 240)} 48`}
                      style={{ width: '100%', height: 52, display: 'block' }}
                      role="img"
                      aria-label="Agency acquisitions by ship year"
                    >
                      {dossier.timeline.map((t, idx) => {
                        const h = Math.max((t.totalCost / maxYearCost) * 38, 2);
                        const ch = Math.max((t.combatCost / maxYearCost) * 38, t.combatCost > 0 ? 1.5 : 0);
                        return (
                          <g key={t.year}>
                            <title>{`${t.year}: ${formatCompactCurrency(t.totalCost)}`}</title>
                            <rect
                              x={idx * 14 + 2}
                              y={40 - h}
                              width={10}
                              height={h}
                              rx={1.5}
                              fill={theme === 'dark' ? '#495264' : '#c7c1b5'}
                            />
                            <rect
                              x={idx * 14 + 2}
                              y={40 - ch}
                              width={10}
                              height={ch}
                              rx={1.5}
                              fill={theme === 'dark' ? '#df4b2c' : '#9e2a2b'}
                            />
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}
              </div>
            )}

            {dossier.recentActivity.length > 0 && (
              <div>
                <div className="section-heading">
                  <span>Q4 FY26 Shipments &amp; Requests</span>
                  <span className="mono">{dossier.recentActivity.length}</span>
                </div>
                <div className="agency-list">
                  {dossier.recentActivity.slice(0, 6).map((act) => (
                    <div key={act.id} className="ledger-item">
                      <div className="ledger-item-top">
                        <span className="ledger-desc">{act.itemName}</span>
                        <span className={`activity-kind-badge ${act.kind}`}>{act.kind}</span>
                      </div>
                      <div className="ledger-item-meta">
                        <span>
                          Qty <strong className="mono">{formatNumber(act.qty)}</strong> ·{' '}
                          {formatCurrency(act.totalCost)}
                        </span>
                        <span className="mono">{act.eventDate ?? ''}</span>
                      </div>
                      {act.justification && (
                        <blockquote className="activity-justification" style={{ fontSize: '0.76rem', marginTop: 4 }}>
                          {act.justification}
                        </blockquote>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="section-heading">
                <span>Active Property Ledger</span>
                <span className="mono">
                  {formatNumber(filteredItems.length)} / {formatNumber(dossier.items.length)}
                </span>
              </div>

              <div className="ledger-controls">
                <input
                  id="input-agency-ledger-filter"
                  type="search"
                  className="input-field"
                  placeholder="Filter by name or NSN…"
                  value={ledgerQuery}
                  onChange={(e) => setLedgerQuery(e.target.value)}
                />
                <select
                  id="select-agency-ledger-sort"
                  className="select-field"
                  value={ledgerSort}
                  onChange={(e) => setLedgerSort(e.target.value as AgencyLedgerSort)}
                >
                  <option value="cost">Value ↓</option>
                  <option value="qty">Quantity ↓</option>
                  <option value="shipDate">Ship Date ↓</option>
                  <option value="unitCost">Unit Cost ↓</option>
                  <option value="desc">Name A–Z</option>
                </select>
              </div>

              <div className="ledger-list">
                {filteredItems.map((item) => {
                  const meta = CATEGORY_MAP[item.category];
                  const color = theme === 'dark' ? meta.darkColor : meta.color;
                  const pct =
                    maxItemCost > 0 ? Math.max((item.cost / maxItemCost) * 100, 1) : 0;

                  return (
                    <div key={`${item.id}-${item.nsn}`} className="ledger-item">
                      <div className="ledger-item-top">
                        <span className="ledger-desc">{item.desc}</span>
                        <span className="ledger-cost">{formatExactCurrency(item.cost)}</span>
                      </div>
                      <div className="ledger-item-meta">
                        <span>
                          Qty <strong className="mono">{formatNumber(item.qty)}</strong>
                          {item.unitCost > 0 ? ` · ${formatCurrency(item.unitCost)}/ea` : ''}
                          {item.nsn ? ` · NSN ${item.nsn}` : ''}
                          {item.shipDate ? ` · ${item.shipDate}` : ''}
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          {item.demilCode && (
                            <span className={`demil-badge demil-${item.demilCode}`}>
                              {item.demilCode}
                            </span>
                          )}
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
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
