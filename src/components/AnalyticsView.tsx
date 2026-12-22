import { useEffect, useState } from 'react';
import {
  ArrowUpDown,
  Building2,
  Crosshair,
  GitCompareArrows,
  MapPin,
} from 'lucide-react';
import { CATEGORIES, CATEGORY_MAP } from '../../shared/categories.js';
import { AGENCY_TYPES, AGENCY_TYPE_MAP, DEMIL_MAP, POLICY_MILESTONES } from '../../shared/fsc.js';
import { US_STATES } from '../../shared/states.js';
import type {
  AgencySummary,
  AgencyType,
  CatalogEquipmentItem,
  CountySummary,
  DatasetLens,
  DemilFilter,
  EquipmentCategory,
  NationalSummary,
  StateSummary,
} from '../../shared/types.js';
import {
  fetchAgenciesList,
  fetchCountiesList,
  fetchEquipmentCatalog,
  fetchStatesList,
} from '../lib/api.js';
import type { ThemeMode } from '../lib/colorScales.js';
import {
  formatCompactCurrency,
  formatCurrency,
  formatNumber,
  formatPercent,
} from '../lib/format.js';

interface AnalyticsViewProps {
  lens: DatasetLens;
  summary: NationalSummary | null;
  theme: ThemeMode;
  compareList: string[];
  onToggleCompare: (fips: string) => void;
  onInspectCountyOnMap: (fips: string) => void;
  onSelectAgency: (agencyId: number) => void;
  onFlyToStateOnMap: (stateFips: string) => void;
  onFilterCategoryOnMap: (cat: EquipmentCategory) => void;
  onFilterGearOnMap: (query: string) => void;
}

type AnalyticsTab = 'counties' | 'agencies' | 'states' | 'equipment';

export function AnalyticsView({
  lens,
  summary,
  theme,
  compareList,
  onToggleCompare,
  onInspectCountyOnMap,
  onSelectAgency,
  onFlyToStateOnMap,
  onFilterCategoryOnMap,
  onFilterGearOnMap,
}: AnalyticsViewProps) {
  const isActive2026 = lens === 'active_2026';
  const [tab, setTab] = useState<AnalyticsTab>('counties');

  // Counties state
  const [stateFilter, setStateFilter] = useState<string>('ALL');
  const [catFilter, setCatFilter] = useState<EquipmentCategory | 'all'>('all');
  const [countySearch, setCountySearch] = useState('');
  const [countySort, setCountySort] = useState<string>('totalCost');
  const [countyOrder, setCountyOrder] = useState<'asc' | 'desc'>('desc');
  const [countyPage, setCountyPage] = useState(0);
  const [countiesData, setCountiesData] = useState<{
    items: CountySummary[];
    total: number;
  }>({ items: [], total: 0 });
  const [countiesLoading, setCountiesLoading] = useState(false);

  // Agencies state (Active 2026 only)
  const [agencyStateFilter, setAgencyStateFilter] = useState<string>('ALL');
  const [agencyTypeFilter, setAgencyTypeFilter] = useState<AgencyType | 'all'>('all');
  const [agencySearch, setAgencySearch] = useState('');
  const [agencySort, setAgencySort] = useState<string>('totalCost');
  const [agencyOrder, setAgencyOrder] = useState<'asc' | 'desc'>('desc');
  const [agencyPage, setAgencyPage] = useState(0);
  const [agenciesData, setAgenciesData] = useState<{
    items: AgencySummary[];
    total: number;
  }>({ items: [], total: 0 });
  const [agenciesLoading, setAgenciesLoading] = useState(false);

  // States state
  const [stateSort, setStateSort] = useState<string>('totalCost');
  const [stateOrder, setStateOrder] = useState<'asc' | 'desc'>('desc');
  const [statesList, setStatesList] = useState<StateSummary[]>([]);

  // Equipment state
  const [equipCat, setEquipCat] = useState<EquipmentCategory | 'all'>('all');
  const [equipDemil, setEquipDemil] = useState<DemilFilter>('all');
  const [equipSearch, setEquipSearch] = useState('');
  const [equipSort, setEquipSort] = useState<string>('totalCost');
  const [equipOrder, setEquipOrder] = useState<'asc' | 'desc'>('desc');
  const [equipPage, setEquipPage] = useState(0);
  const [equipData, setEquipData] = useState<{
    items: CatalogEquipmentItem[];
    total: number;
  }>({ items: [], total: 0 });

  const PAGE_SIZE = 25;

  useEffect(() => {
    if (!isActive2026 && tab === 'agencies') {
      setTab('counties');
    }
    setCountyPage(0);
    setEquipPage(0);
  }, [isActive2026, tab]);

  useEffect(() => {
    const controller = new AbortController();
    setCountiesLoading(true);
    fetchCountiesList(
      {
        lens,
        state: stateFilter,
        category: catFilter,
        search: countySearch,
        sort: countySort,
        order: countyOrder,
        participatingOnly: true,
        limit: PAGE_SIZE,
        offset: countyPage * PAGE_SIZE,
      },
      controller.signal,
    )
      .then((res) => {
        setCountiesData({ items: res.items, total: res.total });
        setCountiesLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') setCountiesLoading(false);
      });
    return () => controller.abort();
  }, [lens, stateFilter, catFilter, countySearch, countySort, countyOrder, countyPage]);

  useEffect(() => {
    if (!isActive2026 || tab !== 'agencies') return;
    const controller = new AbortController();
    setAgenciesLoading(true);
    fetchAgenciesList(
      {
        state: agencyStateFilter,
        agencyType: agencyTypeFilter,
        search: agencySearch,
        sort: agencySort,
        order: agencyOrder,
        limit: PAGE_SIZE,
        offset: agencyPage * PAGE_SIZE,
      },
      controller.signal,
    )
      .then((res) => {
        setAgenciesData({ items: res.items, total: res.total });
        setAgenciesLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') setAgenciesLoading(false);
      });
    return () => controller.abort();
  }, [
    isActive2026,
    tab,
    agencyStateFilter,
    agencyTypeFilter,
    agencySearch,
    agencySort,
    agencyOrder,
    agencyPage,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    fetchStatesList({ lens, sort: stateSort, order: stateOrder }, controller.signal)
      .then((res) => setStatesList(res.items))
      .catch(() => {});
    return () => controller.abort();
  }, [lens, tab, stateSort, stateOrder]);

  useEffect(() => {
    const controller = new AbortController();
    fetchEquipmentCatalog(
      {
        lens,
        category: equipCat,
        demil: isActive2026 ? equipDemil : 'all',
        search: equipSearch,
        sort: equipSort,
        order: equipOrder,
        limit: PAGE_SIZE,
        offset: equipPage * PAGE_SIZE,
      },
      controller.signal,
    )
      .then((res) => setEquipData({ items: res.items, total: res.total }))
      .catch(() => {});
    return () => controller.abort();
  }, [lens, isActive2026, tab, equipCat, equipDemil, equipSearch, equipSort, equipOrder, equipPage]);

  const toggleCountySort = (field: string) => {
    setCountyPage(0);
    if (countySort === field) {
      setCountyOrder((o) => (o === 'desc' ? 'asc' : 'desc'));
    } else {
      setCountySort(field);
      setCountyOrder('desc');
    }
  };

  const toggleAgencySort = (field: string) => {
    setAgencyPage(0);
    if (agencySort === field) {
      setAgencyOrder((o) => (o === 'desc' ? 'asc' : 'desc'));
    } else {
      setAgencySort(field);
      setAgencyOrder('desc');
    }
  };

  const toggleStateSort = (field: string) => {
    if (stateSort === field) {
      setStateOrder((o) => (o === 'desc' ? 'asc' : 'desc'));
    } else {
      setStateSort(field);
      setStateOrder('desc');
    }
  };

  const toggleEquipSort = (field: string) => {
    setEquipPage(0);
    if (equipSort === field) {
      setEquipOrder((o) => (o === 'desc' ? 'asc' : 'desc'));
    } else {
      setEquipSort(field);
      setEquipOrder('desc');
    }
  };

  const maxHistCount = summary
    ? Math.max(...summary.histogram.map((h) => h.count), 1)
    : 1;

  return (
    <main className="page-container">
      <div className="page-intro">
        <div>
          <h2>National Rankings &amp; Equipment Ledger</h2>
          <p>
            {isActive2026
              ? 'Active Controlled Inventory as of September 30, 2026 ($1.584B across 4,567 agencies), separating local county holdings from statewide patrols and federal agencies.'
              : 'Historical 2006–2014 New York Times Upshot archive ($1.41B across 2,471 participating U.S. counties).'}
          </p>
        </div>

        <div className="segmented-control" role="tablist" aria-label="Data table sections">
          <button
            id="analytics-tab-counties"
            type="button"
            role="tab"
            aria-selected={tab === 'counties'}
            className={`seg-btn ${tab === 'counties' ? 'active' : ''}`}
            onClick={() => setTab('counties')}
          >
            Counties Leaderboard
          </button>
          {isActive2026 && (
            <button
              id="analytics-tab-agencies"
              type="button"
              role="tab"
              aria-selected={tab === 'agencies'}
              className={`seg-btn ${tab === 'agencies' ? 'active' : ''}`}
              onClick={() => setTab('agencies')}
            >
              Agencies ({formatNumber(summary?.totalAgencies ?? 4567)})
            </button>
          )}
          <button
            id="analytics-tab-states"
            type="button"
            role="tab"
            aria-selected={tab === 'states'}
            className={`seg-btn ${tab === 'states' ? 'active' : ''}`}
            onClick={() => setTab('states')}
          >
            States &amp; Territories ({statesList.length || 54})
          </button>
          <button
            id="analytics-tab-equipment"
            type="button"
            role="tab"
            aria-selected={tab === 'equipment'}
            className={`seg-btn ${tab === 'equipment' ? 'active' : ''}`}
            onClick={() => setTab('equipment')}
          >
            Equipment Catalog
          </button>
        </div>
      </div>

      {summary && (
        <>
          <section className="charts-grid" aria-label="National distribution charts">
            <div className="editorial-panel">
              <div className="panel-header">
                <div>
                  <div className="panel-title">Acquisition Value by Equipment Category</div>
                  <div className="panel-subtitle">
                    Click any category bar to visualize that hardware class on the national map
                  </div>
                </div>
                <span className="mono" style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                  {formatCompactCurrency(summary.totalCost)}
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {summary.categories.map((cat) => {
                  const meta = CATEGORY_MAP[cat.category];
                  const barColor = theme === 'dark' ? meta.darkColor : meta.color;
                  const widthPct = Math.max(cat.share, 1.5);
                  return (
                    <button
                      key={cat.category}
                      type="button"
                      onClick={() => onFilterCategoryOnMap(cat.category)}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        textAlign: 'left',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '0.81rem',
                        }}
                      >
                        <span style={{ fontWeight: 500, color: 'var(--ink-primary)' }}>
                          {cat.label}
                        </span>
                        <span className="mono" style={{ color: 'var(--ink-secondary)' }}>
                          {formatCompactCurrency(cat.totalCost)} ({formatPercent(cat.share)})
                        </span>
                      </div>
                      <div
                        style={{
                          height: 8,
                          borderRadius: 999,
                          background: 'var(--bg-surface-muted)',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${widthPct}%`,
                            height: '100%',
                            borderRadius: 999,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="editorial-panel">
              <div className="panel-header">
                <div>
                  <div className="panel-title">Cost-per-Housing-Unit Distribution</div>
                  <div className="panel-subtitle">
                    Counties grouped by original equipment value per Census housing unit (median{' '}
                    {formatCurrency(summary.medianCostPerHousehold)})
                  </div>
                </div>
                <span className="mono" style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                  {formatNumber(summary.totalUsCounties)} counties
                </span>
              </div>

              <svg
                viewBox="0 0 540 230"
                style={{ width: '100%', height: 'auto', display: 'block' }}
                role="img"
                aria-label="Histogram of counties by acquisition cost per housing unit"
              >
                {summary.histogram.map((bucket, idx) => {
                  const colW = 540 / Math.max(summary.histogram.length, 1);
                  const barW = colW - 18;
                  const x = idx * colW + 9;
                  const maxH = 148;
                  const barH = Math.max((bucket.count / maxHistCount) * maxH, 4);
                  const y = 180 - barH;
                  const fill =
                    idx === 0
                      ? 'var(--map-zero)'
                      : theme === 'dark'
                        ? '#df4b2c'
                        : '#9e2a2b';

                  return (
                    <g key={bucket.label}>
                      <text
                        x={x + barW / 2}
                        y={y - 7}
                        textAnchor="middle"
                        fontSize="11"
                        fontFamily="var(--font-mono)"
                        fill="var(--ink-secondary)"
                      >
                        {bucket.count}
                      </text>
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={barH}
                        rx={4}
                        fill={fill}
                        fillOpacity={idx === 0 ? 1 : 0.88}
                      />
                      <text
                        x={x + barW / 2}
                        y={205}
                        textAnchor="middle"
                        fontSize="10.5"
                        fontFamily="var(--font-sans)"
                        fill="var(--ink-muted)"
                      >
                        {bucket.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>

          {isActive2026 && summary.demilBreakdown.length > 0 && (
            <section className="charts-grid" aria-label="DEMIL and timeline breakdown charts">
              <div className="editorial-panel">
                <div className="panel-header">
                  <div>
                    <div className="panel-title">DEMIL Control Classification</div>
                    <div className="panel-subtitle">
                      DoD Demilitarization tier separating DEMIL D/C controlled property from dual-use and commercial items
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {summary.demilBreakdown.map((d) => {
                    const meta = DEMIL_MAP[d.code];
                    const color = theme === 'dark' ? meta.darkColor : meta.color;
                    return (
                      <div key={d.code} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '0.8rem',
                          }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span className={`demil-badge demil-${d.code}`}>{d.code}</span>
                            <span style={{ fontWeight: 500 }}>{meta.label}</span>
                          </span>
                          <span className="mono" style={{ color: 'var(--ink-secondary)' }}>
                            {formatCompactCurrency(d.totalCost)} ({formatPercent(d.share)})
                          </span>
                        </div>
                        <div
                          style={{
                            height: 7,
                            borderRadius: 999,
                            background: 'var(--bg-surface-muted)',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${Math.max(d.share, 1.5)}%`,
                              height: '100%',
                              borderRadius: 999,
                              backgroundColor: color,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="editorial-panel">
                <div className="panel-header">
                  <div>
                    <div className="panel-title">1990–2026 Ship-Date Policy Timeline</div>
                    <div className="panel-subtitle">
                      Shows surviving inventory by ship date; returned or expired items are not included (red = DEMIL D/C).
                    </div>
                  </div>
                </div>
                {(() => {
                  const tl = summary.timeline;
                  const maxYearCost = Math.max(...tl.map((t) => t.totalCost), 1);
                  const w = 540;
                  const h = 155;
                  const step = (w - 24) / Math.max(tl.length, 1);
                  const bw = Math.max(step - 2, 3);
                  return (
                    <svg
                      viewBox={`0 0 ${w} ${h + 36}`}
                      style={{ width: '100%', height: 'auto', display: 'block' }}
                      role="img"
                      aria-label="Annual active inventory value by ship year"
                    >
                      {POLICY_MILESTONES.map((ms, idxMs) => {
                        const idx = tl.findIndex((p) => p.year >= ms.year);
                        if (idx < 0) return null;
                        const x = 12 + idx * step;
                        const labelY = idxMs % 2 === 0 ? 10 : 20;
                        const shortTag = `'${String(ms.year).slice(-2)}`;
                        return (
                          <g key={ms.code} className="timeline-ms-marker">
                            <line
                              x1={x}
                              y1={labelY + 2}
                              x2={x}
                              y2={h}
                              stroke="var(--border-strong)"
                              strokeDasharray="3 3"
                            />
                            <text
                              x={x}
                              y={labelY}
                              textAnchor="middle"
                              fontSize="8.5"
                              fontFamily="var(--font-mono)"
                              fill="var(--ink-muted)"
                            >
                              {shortTag}
                            </text>
                          </g>
                        );
                      })}
                      {tl.map((pt, idx) => {
                        const x = 12 + idx * step;
                        const th = Math.max((pt.totalCost / maxYearCost) * (h - 26), 2);
                        const ch = Math.max((pt.combatCost / maxYearCost) * (h - 26), pt.combatCost > 0 ? 1 : 0);
                        const showLabel =
                          pt.year === 1990 ||
                          (pt.year % 5 === 0 && pt.year <= 2020) ||
                          pt.year === 2026;
                        return (
                          <g key={pt.year}>
                            <title>{`${pt.year}: ${formatCompactCurrency(pt.totalCost)} (Combat ${formatCompactCurrency(pt.combatCost)})`}</title>
                            <rect
                              x={x}
                              y={h - th}
                              width={bw}
                              height={th}
                              rx={1.5}
                              fill={theme === 'dark' ? '#495264' : '#c7c1b5'}
                            />
                            <rect
                              x={x}
                              y={h - ch}
                              width={bw}
                              height={ch}
                              rx={1.5}
                              fill={theme === 'dark' ? '#df4b2c' : '#9e2a2b'}
                            />
                            {showLabel && (
                              <text
                                x={x + bw / 2}
                                y={h + 15}
                                textAnchor="middle"
                                fontSize="9.5"
                                fontFamily="var(--font-mono)"
                                fill="var(--ink-muted)"
                              >
                                {pt.year}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}
                <div
                  style={{
                    marginTop: 6,
                    fontSize: '0.72rem',
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--ink-muted)',
                    lineHeight: 1.45,
                  }}
                >
                  &apos;14 Pre-Ferguson &middot; &apos;15 EO 13688 &middot; &apos;17 EO 13809 &middot;
                  &apos;21 FY21 NDAA / EO 14074 &middot; &apos;25 EO 14148/14288
                </div>
              </div>
            </section>
          )}
        </>
      )}

      {tab === 'counties' && (
        <section className="editorial-panel" aria-label="Counties ranking table">
          <div className="toolbar-row">
            <div className="toolbar-filters">
              <select
                id="filter-counties-state"
                className="select-field"
                value={stateFilter}
                onChange={(e) => {
                  setCountyPage(0);
                  setStateFilter(e.target.value);
                }}
                aria-label="Filter by state"
              >
                <option value="ALL">All States &amp; Territories</option>
                {US_STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>

              <select
                id="filter-counties-category"
                className="select-field"
                value={catFilter}
                onChange={(e) => {
                  setCountyPage(0);
                  setCatFilter(e.target.value as EquipmentCategory | 'all');
                }}
                aria-label="Filter by equipment category"
              >
                <option value="all">All Categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.label}
                  </option>
                ))}
              </select>

              <input
                id="filter-counties-search"
                type="search"
                className="input-field"
                style={{ width: 220 }}
                placeholder="Filter county or state…"
                value={countySearch}
                onChange={(e) => {
                  setCountyPage(0);
                  setCountySearch(e.target.value);
                }}
                aria-label="Search county name"
              />
            </div>

            <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
              {countiesLoading ? 'Updating…' : `${formatNumber(countiesData.total)} counties`}
            </div>
          </div>

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>
                    <button type="button" className="btn-compact" onClick={() => toggleCountySort('name')}>
                      County <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th>
                    <button type="button" className="btn-compact" onClick={() => toggleCountySort('population')}>
                      Population <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th className="align-right">
                    <button type="button" className="btn-compact" onClick={() => toggleCountySort('totalCost')}>
                      Total Value <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th className="align-right">
                    <button type="button" className="btn-compact" onClick={() => toggleCountySort('costPerHousehold')}>
                      Cost / Housing Unit <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th className="align-right">
                    <button type="button" className="btn-compact" onClick={() => toggleCountySort('totalQty')}>
                      Units <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th>Top Category</th>
                  <th className="align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {countiesData.items.map((county, idx) => {
                  const isPinned = compareList.includes(county.fips);
                  const topCatMeta = county.topCategory ? CATEGORY_MAP[county.topCategory] : null;
                  return (
                    <tr key={county.fips}>
                      <td className="mono" style={{ color: 'var(--ink-muted)' }}>
                        {countyPage * PAGE_SIZE + idx + 1}
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => onInspectCountyOnMap(county.fips)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            textAlign: 'left',
                            fontWeight: 600,
                            color: 'var(--ink-primary)',
                          }}
                        >
                          {county.name}
                        </button>
                        <div className="mono" style={{ fontSize: '0.71rem', color: 'var(--ink-muted)' }}>
                          FIPS {county.fips}
                          {isActive2026 ? ` · ${county.agencyCount} local agencies` : ''}
                        </div>
                      </td>
                      <td className="mono">{formatNumber(county.population)}</td>
                      <td className="align-right mono" style={{ fontWeight: 600 }}>
                        {formatCurrency(county.totalCost)}
                      </td>
                      <td className="align-right mono">{formatCurrency(county.costPerHousehold)}</td>
                      <td className="align-right mono">{formatNumber(county.totalQty)}</td>
                      <td>
                        {topCatMeta ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8rem' }}>
                            <span
                              className="cat-dot"
                              style={{
                                backgroundColor:
                                  theme === 'dark' ? topCatMeta.darkColor : topCatMeta.color,
                              }}
                            />
                            {topCatMeta.shortLabel}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="align-right">
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn-compact"
                            onClick={() => onInspectCountyOnMap(county.fips)}
                            title="Inspect county on map"
                          >
                            <MapPin size={12} />
                            <span>Inspect</span>
                          </button>
                          <button
                            type="button"
                            className={`btn-compact ${isPinned ? 'primary' : ''}`}
                            onClick={() => onToggleCompare(county.fips)}
                            disabled={!isPinned && compareList.length >= 3}
                            title="Pin to Compare view"
                          >
                            <GitCompareArrows size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="pagination-row">
            <span>
              Showing {countiesData.total === 0 ? 0 : countyPage * PAGE_SIZE + 1}–
              {Math.min((countyPage + 1) * PAGE_SIZE, countiesData.total)} of{' '}
              {formatNumber(countiesData.total)}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn-compact"
                disabled={countyPage === 0}
                onClick={() => setCountyPage((p) => Math.max(0, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn-compact"
                disabled={(countyPage + 1) * PAGE_SIZE >= countiesData.total}
                onClick={() => setCountyPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}

      {isActive2026 && tab === 'agencies' && (
        <section className="editorial-panel" aria-label="Participating law enforcement agencies directory">
          <div className="toolbar-row">
            <div className="toolbar-filters">
              <select
                id="filter-agencies-state"
                className="select-field"
                value={agencyStateFilter}
                onChange={(e) => {
                  setAgencyPage(0);
                  setAgencyStateFilter(e.target.value);
                }}
                aria-label="Filter agencies by state"
              >
                <option value="ALL">All States &amp; Territories</option>
                {US_STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>

              <select
                id="filter-agencies-type"
                className="select-field"
                value={agencyTypeFilter}
                onChange={(e) => {
                  setAgencyPage(0);
                  setAgencyTypeFilter(e.target.value as AgencyType | 'all');
                }}
                aria-label="Filter agencies by jurisdiction type"
              >
                <option value="all">All Jurisdiction Types</option>
                {AGENCY_TYPES.map((t) => (
                  <option key={t.type} value={t.type}>
                    {t.label}
                  </option>
                ))}
              </select>

              <input
                id="filter-agencies-search"
                type="search"
                className="input-field"
                style={{ width: 240 }}
                placeholder="Search agency or county…"
                value={agencySearch}
                onChange={(e) => {
                  setAgencyPage(0);
                  setAgencySearch(e.target.value);
                }}
                aria-label="Search participating law enforcement agencies"
              />
            </div>

            <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
              {agenciesLoading ? 'Updating…' : `${formatNumber(agenciesData.total)} agencies`}
            </div>
          </div>

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>
                    <button type="button" className="btn-compact" onClick={() => toggleAgencySort('agencyName')}>
                      Law Enforcement Agency <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th>Jurisdiction Type</th>
                  <th>County / Scope</th>
                  <th className="align-right">
                    <button type="button" className="btn-compact" onClick={() => toggleAgencySort('totalCost')}>
                      Active OAV <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th className="align-right">
                    <button type="button" className="btn-compact" onClick={() => toggleAgencySort('combatCost')}>
                      DEMIL D/C <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th className="align-right">
                    <button type="button" className="btn-compact" onClick={() => toggleAgencySort('latestShipDate')}>
                      Latest Ship <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th className="align-right">Dossier</th>
                </tr>
              </thead>
              <tbody>
                {agenciesData.items.map((ag, idx) => {
                  const typeMeta = AGENCY_TYPE_MAP[ag.agencyType];
                  return (
                    <tr key={ag.id}>
                      <td className="mono" style={{ color: 'var(--ink-muted)' }}>
                        {agencyPage * PAGE_SIZE + idx + 1}
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => onSelectAgency(ag.id)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            textAlign: 'left',
                            fontWeight: 600,
                            color: 'var(--ink-primary)',
                          }}
                        >
                          {ag.agencyName} ({ag.stateCode})
                        </button>
                        <div className="mono" style={{ fontSize: '0.71rem', color: 'var(--ink-muted)' }}>
                          {formatNumber(ag.totalQty)} units · {formatNumber(ag.itemCount)} rows
                        </div>
                      </td>
                      <td>
                        <span
                          className="agency-type-badge"
                          style={{
                            color: theme === 'dark' ? typeMeta.darkColor : typeMeta.color,
                            borderColor: theme === 'dark' ? typeMeta.darkColor : typeMeta.color,
                          }}
                        >
                          {typeMeta.shortLabel}
                        </span>
                      </td>
                      <td>
                        {ag.fips && ag.countyName ? (
                          <button
                            type="button"
                            className="btn-compact"
                            onClick={() => onInspectCountyOnMap(ag.fips!)}
                          >
                            <MapPin size={11} />
                            <span>{ag.countyName}</span>
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                            {typeMeta.mapsToCounty ? 'Unmapped local' : `${typeMeta.shortLabel} (off county map)`}
                          </span>
                        )}
                      </td>
                      <td className="align-right mono" style={{ fontWeight: 600 }}>
                        {formatCurrency(ag.totalCost)}
                      </td>
                      <td className="align-right mono">{formatCurrency(ag.combatCost)}</td>
                      <td className="align-right mono">{ag.latestShipDate ?? '—'}</td>
                      <td className="align-right">
                        <button
                          type="button"
                          className="btn-compact"
                          onClick={() => onSelectAgency(ag.id)}
                        >
                          <Building2 size={12} />
                          <span>Inspect</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="pagination-row">
            <span>
              Showing {agenciesData.total === 0 ? 0 : agencyPage * PAGE_SIZE + 1}–
              {Math.min((agencyPage + 1) * PAGE_SIZE, agenciesData.total)} of{' '}
              {formatNumber(agenciesData.total)}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn-compact"
                disabled={agencyPage === 0}
                onClick={() => setAgencyPage((p) => Math.max(0, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn-compact"
                disabled={(agencyPage + 1) * PAGE_SIZE >= agenciesData.total}
                onClick={() => setAgencyPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}

      {tab === 'states' && (
        <section className="editorial-panel" aria-label="States breakdown table">
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>
                    <button type="button" className="btn-compact" onClick={() => toggleStateSort('stateName')}>
                      State / Territory <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th className="align-right">
                    <button type="button" className="btn-compact" onClick={() => toggleStateSort('participationRate')}>
                      County Participation <ArrowUpDown size={11} />
                    </button>
                  </th>
                  {isActive2026 && <th className="align-right">Local County Value</th>}
                  {isActive2026 && <th className="align-right">Statewide Value</th>}
                  <th className="align-right">
                    <button type="button" className="btn-compact" onClick={() => toggleStateSort('totalCost')}>
                      Total Value <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th className="align-right">
                    <button
                      type="button"
                      className="btn-compact"
                      onClick={() => toggleStateSort('avgCostPerHousehold')}
                    >
                      Avg / Unit <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th>Top Recipient County</th>
                  <th className="align-right">Map</th>
                </tr>
              </thead>
              <tbody>
                {statesList.map((st) => (
                  <tr key={st.stateFips}>
                    <td>
                      <strong>{st.stateName}</strong>{' '}
                      <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                        ({st.stateCode})
                      </span>
                      {isActive2026 && st.agencyCount > 0 && (
                        <div className="mono" style={{ fontSize: '0.71rem', color: 'var(--ink-muted)' }}>
                          {formatNumber(st.agencyCount)} agencies
                          {!st.hasCountyPolygons ? ' · Territory list only' : ''}
                        </div>
                      )}
                    </td>
                    <td className="align-right mono">
                      {st.totalCounties > 0
                        ? `${st.participatingCounties} / ${st.totalCounties} (${formatPercent(st.participationRate)})`
                        : '—'}
                    </td>
                    {isActive2026 && (
                      <td className="align-right mono">{formatCurrency(st.localCountyCost)}</td>
                    )}
                    {isActive2026 && (
                      <td className="align-right mono">
                        {st.statewideCost > 0 ? formatCurrency(st.statewideCost) : '—'}
                      </td>
                    )}
                    <td className="align-right mono" style={{ fontWeight: 600 }}>
                      {formatCurrency(st.totalCost)}
                    </td>
                    <td className="align-right mono">{formatCurrency(st.avgCostPerHousehold)}</td>
                    <td>
                      {st.topCountyFips && st.topCountyName ? (
                        <button
                          type="button"
                          className="btn-compact"
                          onClick={() => onInspectCountyOnMap(st.topCountyFips!)}
                        >
                          <span>{st.topCountyName}</span>
                          <span className="mono">({formatCompactCurrency(st.topCountyCost)})</span>
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="align-right">
                      {st.hasCountyPolygons ? (
                        <button
                          type="button"
                          className="btn-compact"
                          onClick={() => onFlyToStateOnMap(st.stateFips)}
                        >
                          <MapPin size={12} />
                          <span>Zoom</span>
                        </button>
                      ) : (
                        <span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>N/A</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'equipment' && (
        <section className="editorial-panel" aria-label="National military equipment catalog">
          <div className="toolbar-row">
            <div className="toolbar-filters">
              <select
                id="filter-equip-category"
                className="select-field"
                value={equipCat}
                onChange={(e) => {
                  setEquipPage(0);
                  setEquipCat(e.target.value as EquipmentCategory | 'all');
                }}
              >
                <option value="all">All Categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.label}
                  </option>
                ))}
              </select>

              {isActive2026 && (
                <select
                  id="filter-equip-demil"
                  className="select-field"
                  value={equipDemil}
                  onChange={(e) => {
                    setEquipPage(0);
                    setEquipDemil(e.target.value as DemilFilter);
                  }}
                >
                  <option value="all">All DEMIL Tiers</option>
                  <option value="combat">DEMIL D + C Controlled</option>
                  <option value="D">DEMIL D</option>
                  <option value="C">DEMIL C</option>
                  <option value="F">DEMIL F</option>
                  <option value="Q">DEMIL Q</option>
                  <option value="E">DEMIL E</option>
                  <option value="A">DEMIL A</option>
                </select>
              )}

              <input
                id="filter-equip-search"
                type="search"
                className="input-field"
                style={{ width: 250 }}
                placeholder="Search item description (e.g. MRAP)…"
                value={equipSearch}
                onChange={(e) => {
                  setEquipPage(0);
                  setEquipSearch(e.target.value);
                }}
              />
            </div>
            <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
              {formatNumber(equipData.total)} unique line items
            </div>
          </div>

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>
                    <button type="button" className="btn-compact" onClick={() => toggleEquipSort('desc')}>
                      Equipment Description <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th>Category</th>
                  {isActive2026 && <th>DEMIL</th>}
                  <th className="align-right">
                    <button type="button" className="btn-compact" onClick={() => toggleEquipSort('countyCount')}>
                      Counties <ArrowUpDown size={11} />
                    </button>
                  </th>
                  {isActive2026 && (
                    <th className="align-right">
                      <button type="button" className="btn-compact" onClick={() => toggleEquipSort('agencyCount')}>
                        Agencies <ArrowUpDown size={11} />
                      </button>
                    </th>
                  )}
                  <th className="align-right">
                    <button type="button" className="btn-compact" onClick={() => toggleEquipSort('totalQty')}>
                      Total Units <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th className="align-right">
                    <button type="button" className="btn-compact" onClick={() => toggleEquipSort('totalCost')}>
                      Total Value <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th className="align-right">Visualize</th>
                </tr>
              </thead>
              <tbody>
                {equipData.items.map((item) => {
                  const meta = CATEGORY_MAP[item.category];
                  return (
                    <tr key={item.desc}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{item.desc}</div>
                        {item.fsc && (
                          <div className="mono" style={{ fontSize: '0.71rem', color: 'var(--ink-muted)' }}>
                            FSC {item.fsc}
                          </div>
                        )}
                      </td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8rem' }}>
                          <span
                            className="cat-dot"
                            style={{
                              backgroundColor: theme === 'dark' ? meta.darkColor : meta.color,
                            }}
                          />
                          {meta.shortLabel}
                        </span>
                      </td>
                      {isActive2026 && (
                        <td>
                          {item.demilCode ? (
                            <span className={`demil-badge demil-${item.demilCode}`}>
                              {item.demilCode}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      )}
                      <td className="align-right mono">{formatNumber(item.countyCount)}</td>
                      {isActive2026 && (
                        <td className="align-right mono">{formatNumber(item.agencyCount)}</td>
                      )}
                      <td className="align-right mono">{formatNumber(item.totalQty)}</td>
                      <td className="align-right mono" style={{ fontWeight: 600 }}>
                        {formatCurrency(item.totalCost)}
                      </td>
                      <td className="align-right">
                        <button
                          type="button"
                          className="btn-compact"
                          onClick={() => onFilterGearOnMap(item.desc)}
                        >
                          <Crosshair size={12} />
                          <span>Map Gear</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="pagination-row">
            <span>
              Showing {equipData.total === 0 ? 0 : equipPage * PAGE_SIZE + 1}–
              {Math.min((equipPage + 1) * PAGE_SIZE, equipData.total)} of{' '}
              {formatNumber(equipData.total)}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn-compact"
                disabled={equipPage === 0}
                onClick={() => setEquipPage((p) => Math.max(0, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn-compact"
                disabled={(equipPage + 1) * PAGE_SIZE >= equipData.total}
                onClick={() => setEquipPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
