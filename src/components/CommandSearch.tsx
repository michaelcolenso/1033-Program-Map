import { useEffect, useRef, useState } from 'react';
import { Activity, Building2, Crosshair, MapPin, Search, Shield, X } from 'lucide-react';
import { CATEGORY_MAP } from '../../shared/categories.js';
import { AGENCY_TYPE_MAP } from '../../shared/fsc.js';
import { STATE_BY_FIPS } from '../../shared/states.js';
import type { DatasetLens, SearchResponse } from '../../shared/types.js';
import { fetchUnifiedSearch } from '../lib/api.js';
import type { ThemeMode } from '../lib/colorScales.js';
import { formatCompactCurrency, formatNumber } from '../lib/format.js';

interface CommandSearchProps {
  open: boolean;
  lens: DatasetLens;
  onClose: () => void;
  onSelectAgency: (agencyId: number) => void;
  onSelectCounty: (fips: string) => void;
  onSelectState: (stateFips: string) => void;
  onSelectGearQuery: (query: string) => void;
  onSearchActivity: (query: string) => void;
  theme: ThemeMode;
}

const STARTER_GEAR = ['MINE RESISTANT', 'HELICOPTER', 'NIGHT VISION', 'RIFLE', 'ROBOT'];
const STARTER_COUNTIES = [
  { fips: '04013', label: 'Maricopa County, AZ' },
  { fips: '06037', label: 'Los Angeles County, CA' },
  { fips: '48201', label: 'Harris County, TX' },
  { fips: '12009', label: 'Brevard County, FL' },
];

export function CommandSearch({
  open,
  lens,
  onClose,
  onSelectAgency,
  onSelectCounty,
  onSelectState,
  onSelectGearQuery,
  onSearchActivity,
  theme,
}: CommandSearchProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
      setResults(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      fetchUnifiedSearch(trimmed, lens, controller.signal)
        .then((res) => {
          setResults(res);
          setLoading(false);
        })
        .catch((err) => {
          if ((err as Error).name !== 'AbortError') {
            setLoading(false);
          }
        });
    }, 130);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, lens]);

  if (!open) return null;

  const isActive2026 = lens === 'active_2026';
  const hasAnyResults =
    results &&
    (results.agencies.length > 0 ||
      results.counties.length > 0 ||
      results.states.length > 0 ||
      results.equipment.length > 0 ||
      results.activity.length > 0);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Search agencies, counties, states, and military equipment"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="command-modal">
        <div className="command-input-wrap">
          <Search size={18} style={{ color: 'var(--ink-muted)', flexShrink: 0 }} />
          <input
            ref={inputRef}
            id="command-search-input"
            type="text"
            className="command-input"
            placeholder={
              isActive2026
                ? 'Search police dept, county, state, equipment, or Q4 justification (e.g. flood, Maricopa, MRAP)…'
                : 'Search county, state, FIPS code, or 2006–2014 military equipment…'
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
              } else if (e.key === 'Enter' && query.trim()) {
                if (
                  results &&
                  results.agencies.length === 1 &&
                  results.counties.length === 0 &&
                  results.equipment.length === 0
                ) {
                  onSelectAgency(results.agencies[0].id);
                  onClose();
                } else if (
                  results &&
                  results.counties.length === 1 &&
                  results.equipment.length === 0 &&
                  results.agencies.length === 0
                ) {
                  onSelectCounty(results.counties[0].fips);
                  onClose();
                } else if (results && results.equipment.length > 0) {
                  onSelectGearQuery(query.trim());
                  onClose();
                }
              }
            }}
          />
          {query && (
            <button
              type="button"
              className="icon-btn"
              style={{ height: 28, padding: '0 8px' }}
              onClick={() => setQuery('')}
              aria-label="Clear search query"
            >
              <X size={14} />
            </button>
          )}
          <button
            id="btn-close-search"
            type="button"
            className="icon-btn"
            style={{ height: 28, padding: '0 8px' }}
            onClick={onClose}
            aria-label="Close search"
          >
            Esc
          </button>
        </div>

        <div className="command-results">
          {!query.trim() && (
            <>
              <div>
                <div className="command-group-title">Map Specific Military Equipment</div>
                <div className="starter-chips">
                  {STARTER_GEAR.map((term) => (
                    <button
                      key={term}
                      type="button"
                      className="filter-chip"
                      onClick={() => {
                        onSelectGearQuery(term);
                        onClose();
                      }}
                    >
                      <Crosshair size={12} />
                      <span>{term}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="command-group-title">Notable Jurisdictions</div>
                <div className="starter-chips">
                  {STARTER_COUNTIES.map((c) => (
                    <button
                      key={c.fips}
                      type="button"
                      className="filter-chip"
                      onClick={() => {
                        onSelectCounty(c.fips);
                        onClose();
                      }}
                    >
                      <MapPin size={12} />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {loading && (
            <div className="command-group-title">
              Searching {isActive2026 ? 'active inventory, agencies, & Q4 records' : '2006–2014 archive'}…
            </div>
          )}

          {query.trim() && !loading && results && !hasAnyResults && (
            <div className="empty-state" style={{ padding: '20px 14px' }}>
              No agencies, counties, states, or military equipment matched “{query.trim()}”.
            </div>
          )}

          {results && results.agencies.length > 0 && (
            <div>
              <div className="command-group-title">Law Enforcement Agencies</div>
              {results.agencies.map((ag) => (
                <button
                  key={ag.id}
                  type="button"
                  className="command-item"
                  onClick={() => {
                    onSelectAgency(ag.id);
                    onClose();
                  }}
                >
                  <div>
                    <div className="command-item-title">
                      <Building2 size={13} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                      {ag.agencyName} ({ag.stateCode})
                    </div>
                    <div className="command-item-sub">
                      {AGENCY_TYPE_MAP[ag.agencyType]?.shortLabel ?? ag.agencyType}
                      {ag.countyName ? ` · ${ag.countyName}` : ' · Statewide / Federal'} ·{' '}
                      {formatNumber(ag.totalQty)} units
                    </div>
                  </div>
                  <span className="mono" style={{ fontWeight: 600, fontSize: '0.84rem' }}>
                    {formatCompactCurrency(ag.totalCost)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {results && results.counties.length > 0 && (
            <div>
              <div className="command-group-title">Counties &amp; Equivalents</div>
              {results.counties.map((county) => (
                <button
                  key={county.fips}
                  type="button"
                  className="command-item"
                  onClick={() => {
                    onSelectCounty(county.fips);
                    onClose();
                  }}
                >
                  <div>
                    <div className="command-item-title">{county.name}</div>
                    <div className="command-item-sub">
                      FIPS {county.fips} · {formatNumber(county.totalQty)} units
                      {county.costPerHousehold !== null
                        ? ` · ${formatCompactCurrency(county.costPerHousehold)}/unit`
                        : ''}
                    </div>
                  </div>
                  <span className="mono" style={{ fontWeight: 600, fontSize: '0.84rem' }}>
                    {formatCompactCurrency(county.totalCost)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {results && results.equipment.length > 0 && (
            <div>
              <div className="command-group-title">Filter Map by Equipment Query</div>
              <button
                id="btn-map-all-gear-query"
                type="button"
                className="command-item"
                style={{
                  background: 'var(--accent-primary-soft)',
                  borderColor: 'var(--accent-primary)',
                  marginBottom: 8,
                }}
                onClick={() => {
                  onSelectGearQuery(query.trim());
                  onClose();
                }}
              >
                <div>
                  <div className="command-item-title" style={{ color: 'var(--accent-primary)' }}>
                    Map all equipment matching “{query.trim()}”
                  </div>
                  <div className="command-item-sub">
                    Aggregates every matching equipment line item across all U.S. counties
                  </div>
                </div>
                <Crosshair size={16} style={{ color: 'var(--accent-primary)' }} />
              </button>

              {results.equipment.map((eq) => {
                const meta = CATEGORY_MAP[eq.category];
                const dotColor = theme === 'dark' ? meta.darkColor : meta.color;
                return (
                  <button
                    key={eq.desc}
                    type="button"
                    className="command-item"
                    onClick={() => {
                      onSelectGearQuery(eq.desc);
                      onClose();
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div className="command-item-title">{eq.desc}</div>
                      <div
                        className="command-item-sub"
                        style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                      >
                        <span className="cat-dot" style={{ backgroundColor: dotColor }} />
                        <span>{meta.shortLabel}</span>
                        <span>· {formatNumber(eq.countyCount)} counties</span>
                        <span>· {formatNumber(eq.totalQty)} units</span>
                      </div>
                    </div>
                    <span className="mono" style={{ fontWeight: 600, fontSize: '0.84rem' }}>
                      {formatCompactCurrency(eq.totalCost)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {results && results.states.length > 0 && (
            <div>
              <div className="command-group-title">States &amp; Territories</div>
              {results.states.map((st) => (
                <button
                  key={st.stateFips}
                  type="button"
                  className="command-item"
                  onClick={() => {
                    if (STATE_BY_FIPS[st.stateFips]) {
                      onSelectState(st.stateFips);
                      onClose();
                    }
                  }}
                >
                  <div>
                    <div className="command-item-title">
                      <Shield size={13} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                      {st.stateName} ({st.stateCode})
                    </div>
                    <div className="command-item-sub">
                      {st.participatingCounties} of {st.totalCounties} counties participated
                    </div>
                  </div>
                  <span className="mono" style={{ fontWeight: 600, fontSize: '0.84rem' }}>
                    {formatCompactCurrency(st.totalCost)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {results && results.activity.length > 0 && (
            <div>
              <div className="command-group-title">Q4 FY26 Shipments &amp; Written Justifications</div>
              <button
                type="button"
                className="command-item"
                onClick={() => {
                  onSearchActivity(query.trim());
                  onClose();
                }}
              >
                <div>
                  <div className="command-item-title">
                    <Activity size={13} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                    Explore {results.activity.length}+ Q4 FY26 requests matching “{query.trim()}”
                  </div>
                  <div className="command-item-sub">
                    Includes written agency justifications and DLA cancellation decisions
                  </div>
                </div>
                <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--accent-primary)' }}>
                  Open Activity →
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
