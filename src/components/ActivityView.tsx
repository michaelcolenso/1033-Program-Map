import { useEffect, useState } from 'react';
import { Building2, MapPin } from 'lucide-react';
import { CATEGORIES, CATEGORY_MAP } from '../../shared/categories.js';
import { US_STATES } from '../../shared/states.js';
import type {
  EquipmentCategory,
  NationalSummary,
  QuarterlyActivityItem,
} from '../../shared/types.js';
import { fetchActivityList } from '../lib/api.js';
import type { ThemeMode } from '../lib/colorScales.js';
import {
  formatCompactCurrency,
  formatCurrency,
  formatExactCurrency,
  formatNumber,
} from '../lib/format.js';

interface ActivityViewProps {
  summary: NationalSummary | null;
  initialSearch?: string;
  onSelectAgency: (agencyId: number) => void;
  onInspectCounty: (fips: string) => void;
  theme: ThemeMode;
}

const EXAMPLE_JUSTIFICATIONS = ['flood', 'active shooter', 'SWAT', 'rescue', 'drone', 'MRAP'];

export function ActivityView({
  summary,
  initialSearch = '',
  onSelectAgency,
  onInspectCounty,
  theme,
}: ActivityViewProps) {
  const [kind, setKind] = useState<'all' | 'shipment' | 'cancellation'>('all');
  const [stateFilter, setStateFilter] = useState('ALL');
  const [catFilter, setCatFilter] = useState<EquipmentCategory | 'all'>('all');
  const [search, setSearch] = useState(initialSearch);
  const [sort, setSort] = useState<'totalCost' | 'qty' | 'eventDate'>('totalCost');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);

  const [data, setData] = useState<{ items: QuarterlyActivityItem[]; total: number }>({
    items: [],
    total: 0,
  });
  const [loading, setLoading] = useState(false);

  const PAGE_SIZE = 20;

  useEffect(() => {
    setSearch(initialSearch);
    setPage(0);
  }, [initialSearch]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetchActivityList(
      {
        kind,
        state: stateFilter,
        category: catFilter,
        search,
        sort,
        order,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      },
      controller.signal,
    )
      .then((res) => {
        setData({ items: res.items, total: res.total });
        setLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') setLoading(false);
      });

    return () => controller.abort();
  }, [kind, stateFilter, catFilter, search, sort, order, page]);

  const actSummary = summary?.activitySummary;

  return (
    <main className="page-container">
      <div className="page-intro">
        <div>
          <h2>Q4 FY26 Shipments, Cancellations &amp; Written Justifications</h2>
          <p>
            Quarterly DLA LESO accountability log ({actSummary?.period ?? '2026-07-01 to 2026-09-30'}).
            Search written police operational justifications across completed transfers and rejected
            or cancelled requisitions.
          </p>
        </div>

        <div className="segmented-control" role="tablist" aria-label="Activity record kind">
          <button
            id="activity-tab-all"
            type="button"
            role="tab"
            aria-selected={kind === 'all'}
            className={`seg-btn ${kind === 'all' ? 'active' : ''}`}
            onClick={() => {
              setPage(0);
              setKind('all');
            }}
          >
            All Activity ({formatNumber((actSummary?.shipmentCount ?? 0) + (actSummary?.cancellationCount ?? 0))})
          </button>
          <button
            id="activity-tab-shipments"
            type="button"
            role="tab"
            aria-selected={kind === 'shipment'}
            className={`seg-btn ${kind === 'shipment' ? 'active' : ''}`}
            onClick={() => {
              setPage(0);
              setKind('shipment');
            }}
          >
            Shipments ({formatNumber(actSummary?.shipmentCount)})
          </button>
          <button
            id="activity-tab-cancellations"
            type="button"
            role="tab"
            aria-selected={kind === 'cancellation'}
            className={`seg-btn ${kind === 'cancellation' ? 'active' : ''}`}
            onClick={() => {
              setPage(0);
              setKind('cancellation');
            }}
          >
            Cancellations ({formatNumber(actSummary?.cancellationCount)})
          </button>
        </div>
      </div>

      {actSummary && (
        <section className="stat-grid-2x2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
          <div className="stat-cell">
            <div className="stat-cell-label">Q4 FY26 Shipped Value</div>
            <div className="stat-cell-value">{formatCompactCurrency(actSummary.shipmentCost)}</div>
            <div className="stat-cell-sub">
              {formatNumber(actSummary.shipmentCount)} requisitions · {formatNumber(actSummary.shipmentQty)} units
            </div>
          </div>

          <div className="stat-cell">
            <div className="stat-cell-label">Q4 FY26 Cancelled / Rejected</div>
            <div className="stat-cell-value">{formatCompactCurrency(actSummary.cancellationCost)}</div>
            <div className="stat-cell-sub">
              {formatNumber(actSummary.cancellationCount)} requisitions · {formatNumber(actSummary.cancellationQty)} units
            </div>
          </div>

          <div className="stat-cell">
            <div className="stat-cell-label">Q4 Federal Agency Acquisitions</div>
            <div className="stat-cell-value">{formatCompactCurrency(actSummary.federalCost)}</div>
            <div className="stat-cell-sub">
              {formatNumber(actSummary.federalCount)} requisitions tracked in Federal roster
            </div>
          </div>

          <div className="stat-cell">
            <div className="stat-cell-label">Top Rejection / Cancel Reason</div>
            <div className="stat-cell-value" style={{ fontSize: '0.92rem' }}>
              {actSummary.topCancellationReasons[0]?.reason ?? '—'}
            </div>
            <div className="stat-cell-sub">
              {formatNumber(actSummary.topCancellationReasons[0]?.count)} occurrences
            </div>
          </div>
        </section>
      )}

      <section className="editorial-panel" aria-label="Q4 FY26 activity explorer">
        <div className="toolbar-row">
          <div className="toolbar-filters">
            <input
              id="input-activity-search"
              type="search"
              className="input-field"
              style={{ width: 310 }}
              placeholder="Search written justification, agency, or item…"
              value={search}
              onChange={(e) => {
                setPage(0);
                setSearch(e.target.value);
              }}
              aria-label="Search Q4 FY26 activity and police justifications"
            />

            <select
              id="filter-activity-state"
              className="select-field"
              value={stateFilter}
              onChange={(e) => {
                setPage(0);
                setStateFilter(e.target.value);
              }}
              aria-label="Filter activity by state"
            >
              <option value="ALL">All States &amp; Territories</option>
              {US_STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>

            <select
              id="filter-activity-category"
              className="select-field"
              value={catFilter}
              onChange={(e) => {
                setPage(0);
                setCatFilter(e.target.value as EquipmentCategory | 'all');
              }}
              aria-label="Filter activity by equipment category"
            >
              <option value="all">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.shortLabel}
                </option>
              ))}
            </select>

            <select
              id="select-activity-sort"
              className="select-field"
              value={`${sort}-${order}`}
              onChange={(e) => {
                const [nextSort, nextOrder] = e.target.value.split('-') as [
                  'totalCost' | 'qty' | 'eventDate',
                  'asc' | 'desc',
                ];
                setPage(0);
                setSort(nextSort);
                setOrder(nextOrder);
              }}
              aria-label="Sort Q4 activity"
            >
              <option value="totalCost-desc">Highest Value ↓</option>
              <option value="qty-desc">Highest Quantity ↓</option>
              <option value="eventDate-desc">Most Recent Date ↓</option>
            </select>
          </div>

          <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
            {loading ? 'Searching…' : `${formatNumber(data.total)} records`}
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
            Quick justification queries:
          </span>
          {EXAMPLE_JUSTIFICATIONS.map((term) => (
            <button
              key={term}
              type="button"
              className={`filter-chip ${search.toLowerCase() === term.toLowerCase() ? 'active' : ''}`}
              onClick={() => {
                setPage(0);
                setSearch(search.toLowerCase() === term.toLowerCase() ? '' : term);
              }}
            >
              {term}
            </button>
          ))}
        </div>

        {data.items.length === 0 && !loading ? (
          <div className="empty-state">No Q4 FY26 shipments or cancellations matched your filters.</div>
        ) : (
          <div className="activity-cards-grid">
            {data.items.map((item) => {
              const catMeta = CATEGORY_MAP[item.category];
              const color = theme === 'dark' ? catMeta.darkColor : catMeta.color;
              return (
                <article key={item.id} className="activity-card">
                  <div className="activity-card-head">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span className={`activity-kind-badge ${item.kind}`}>
                          {item.kind === 'shipment' ? 'Shipped' : 'Cancelled'}
                        </span>
                        <strong style={{ fontSize: '0.94rem' }}>{item.itemName}</strong>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            fontSize: '0.75rem',
                            color: 'var(--ink-secondary)',
                          }}
                        >
                          <span className="cat-dot" style={{ backgroundColor: color }} />
                          {catMeta.shortLabel}
                        </span>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          flexWrap: 'wrap',
                          fontSize: '0.78rem',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        {item.agencyId ? (
                          <button
                            type="button"
                            className="btn-compact"
                            onClick={() => onSelectAgency(item.agencyId!)}
                          >
                            <Building2 size={12} />
                            <span>
                              {item.stationName} ({item.stateCode})
                            </span>
                          </button>
                        ) : (
                          <span>
                            {item.stationName} ({item.stateCode})
                          </span>
                        )}

                        {item.fips && item.countyName && (
                          <button
                            type="button"
                            className="btn-compact"
                            onClick={() => onInspectCounty(item.fips!)}
                          >
                            <MapPin size={12} />
                            <span>{item.countyName}</span>
                          </button>
                        )}

                        <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
                          NSN {item.nsn} · Req {item.requisitionId}
                          {item.eventDate ? ` · ${item.eventDate}` : ''}
                        </span>
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div className="mono" style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                        {formatExactCurrency(item.totalCost)}
                      </div>
                      <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
                        {formatNumber(item.qty)} {item.ui} × {formatCurrency(item.unitCost)}
                      </div>
                    </div>
                  </div>

                  {item.justification && (
                    <blockquote className="activity-justification">
                      “{item.justification}”
                    </blockquote>
                  )}

                  {item.reasonCancelled && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <span className="activity-reason-pill">
                        <strong>Reason:</strong> {item.reasonCancelled}
                        {item.cancelledBy ? ` (by ${item.cancelledBy})` : ''}
                      </span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        <div className="pagination-row">
          <span>
            Showing {data.total === 0 ? 0 : page * PAGE_SIZE + 1}–
            {Math.min((page + 1) * PAGE_SIZE, data.total)} of {formatNumber(data.total)}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn-compact"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn-compact"
              disabled={(page + 1) * PAGE_SIZE >= data.total}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
