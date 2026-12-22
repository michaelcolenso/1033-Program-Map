import { useEffect, useRef, useState } from 'react';
import {
  Box,
  CalendarRange,
  CircleDot,
  Layers,
  Minus,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { CATEGORIES } from '../../shared/categories.js';
import type {
  DatasetLens,
  DemilFilter,
  EquipmentCategory,
  MetricKey,
} from '../../shared/types.js';
import { METRIC_DEFINITIONS, type ThemeMode } from '../lib/colorScales.js';
import { useIsMobile } from '../lib/useIsMobile.js';
import type { RegionPreset } from '../lib/geo.js';
import type { MapRenderMode } from '../lib/urlState.js';

interface MapControlsProps {
  lens: DatasetLens;
  metric: MetricKey;
  onChangeMetric: (metric: MetricKey) => void;
  category: EquipmentCategory | 'all';
  onChangeCategory: (category: EquipmentCategory | 'all') => void;
  demil: DemilFilter;
  onChangeDemil: (demil: DemilFilter) => void;
  bubbles: boolean;
  onToggleBubbles: () => void;
  timelineOpen: boolean;
  onToggleTimeline: () => void;
  yearMin: number | null;
  yearMax: number | null;
  onClearYearRange: () => void;
  gearQuery: string;
  onClearGearQuery: () => void;
  mode: MapRenderMode;
  onToggleMode: () => void;
  basemapEnabled: boolean;
  onToggleBasemap: () => void;
  theme: ThemeMode;
  onSelectRegion: (region: RegionPreset) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
  webglActive: boolean;
}

/** Off because CARTO stamps its tiles "API KEY REQUIRED" without a key. */
const ROADS_LAYER_ENABLED: boolean = false;

const METRIC_ORDER: MetricKey[] = [
  'costPerHousehold',
  'totalCost',
  'costPerCapita',
  'totalQty',
  'itemCount',
];

export function MapControls({
  lens,
  metric,
  onChangeMetric,
  category,
  onChangeCategory,
  demil,
  onChangeDemil,
  bubbles,
  onToggleBubbles,
  timelineOpen,
  onToggleTimeline,
  yearMin,
  yearMax,
  onClearYearRange,
  gearQuery,
  onClearGearQuery,
  mode,
  onToggleMode,
  basemapEnabled,
  onToggleBasemap,
  theme,
  onSelectRegion,
  onZoomIn,
  onZoomOut,
  onResetView,
  webglActive,
}: MapControlsProps) {
  const isActive2026 = lens === 'active_2026';
  const isMobile = useIsMobile();
  const sheetRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const hasYearRange = isActive2026 && (yearMin !== null || yearMax !== null);
  const activeFilterCount = [
    Boolean(gearQuery),
    category !== 'all',
    isActive2026 && demil !== 'all',
    hasYearRange,
  ].filter(Boolean).length;

  const openSheet = () => {
    sheetRef.current?.showModal();
    setSheetOpen(true);
  };
  const closeSheet = () => sheetRef.current?.close();
  const handleSheetClosed = () => {
    setSheetOpen(false);
    triggerRef.current?.focus();
  };

  // A dialog removed by a resize to desktop width never fires its close event.
  useEffect(() => {
    if (!isMobile) setSheetOpen(false);
  }, [isMobile]);

  const metricControl = (
    <div className="segmented-control" role="group" aria-label="Map metric selector">
      {METRIC_ORDER.map((m) => (
        <button
          key={m}
          id={`metric-btn-${m}`}
          type="button"
          className={`seg-btn ${metric === m ? 'active' : ''}`}
          onClick={() => onChangeMetric(m)}
          title={METRIC_DEFINITIONS[m].description}
        >
          {METRIC_DEFINITIONS[m].shortLabel}
        </button>
      ))}
    </div>
  );

  const demilControl = isActive2026 && (
    <select
      id="select-demil-filter"
      className="demil-select"
      value={demil}
      onChange={(e) => onChangeDemil(e.target.value as DemilFilter)}
      aria-label="Filter map by DEMIL code tier"
      title="Filter active controlled inventory by DoD Demilitarization (DEMIL) tier"
    >
      <option value="all">All DEMIL Tiers</option>
      <option value="combat">DEMIL D + C Controlled</option>
      <option value="D">DEMIL D · Destruction Req.</option>
      <option value="C">DEMIL C · Key Parts Demil</option>
      <option value="F">DEMIL F · Special Instructions</option>
      <option value="Q">DEMIL Q · Commerce Control</option>
      <option value="E">DEMIL E · Controlled Verif.</option>
      <option value="A">DEMIL A · Standard</option>
    </select>
  );

  const activePills = (
    <>
      {gearQuery && (
        <div className="active-gear-pill" id="active-gear-chip">
          <span>Gear: “{gearQuery}”</span>
          <button
            type="button"
            onClick={onClearGearQuery}
            aria-label="Clear active gear filter"
            title="Clear gear filter"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {hasYearRange && (
        <div className="active-gear-pill" id="active-year-chip">
          <span>
            Ship Years: {yearMin ?? 1990}–{yearMax ?? 2026}
          </span>
          <button
            type="button"
            onClick={onClearYearRange}
            aria-label="Clear ship year range filter"
            title="Clear ship year range"
          >
            <X size={12} />
          </button>
        </div>
      )}
    </>
  );

  const overlayControls = isActive2026 && (
    <div className="tool-group" role="group" aria-label="Agency bubbles and policy timeline">
      <button
        id="btn-toggle-bubbles"
        type="button"
        className={`tool-btn ${bubbles ? 'active' : ''}`}
        onClick={onToggleBubbles}
        title="Overlay geocoded local law enforcement agencies on the map"
      >
        <CircleDot size={14} />
        <span>Agencies</span>
      </button>
      <button
        id="btn-toggle-timeline"
        type="button"
        className={`tool-btn ${timelineOpen ? 'active' : ''}`}
        onClick={() => {
          onToggleTimeline();
          closeSheet();
        }}
        title="Toggle 1990–2026 Ship-Date Policy Timeline"
      >
        <CalendarRange size={14} />
        <span>Timeline</span>
      </button>
    </div>
  );

  const modeControls = (
    <div className="tool-group" role="group" aria-label="Map display mode">
      <button
        id="btn-toggle-3d"
        type="button"
        className={`tool-btn ${mode === '3d' ? 'active' : ''}`}
        onClick={onToggleMode}
        title="Toggle 3D extruded county columns"
      >
        <Box size={14} />
        <span>{mode === '3d' ? '3D' : '2D'}</span>
      </button>
      {ROADS_LAYER_ENABLED && (
        <button
          id="btn-toggle-basemap"
          type="button"
          className={`tool-btn ${basemapEnabled ? 'active' : ''}`}
          onClick={onToggleBasemap}
          title="Overlay street and terrain reference tiles"
        >
          <Layers size={14} />
          <span>Roads</span>
        </button>
      )}
    </div>
  );

  const regionControls = (
    <div className="tool-group" role="group" aria-label="Region quick jump">
      {(['CONUS', 'AK', 'HI', 'PR'] as RegionPreset[]).map((region) => (
        <button
          key={region}
          id={`btn-region-${region.toLowerCase()}`}
          type="button"
          className="tool-btn"
          onClick={() => {
            onSelectRegion(region);
            closeSheet();
          }}
          title={`Zoom to ${region}`}
        >
          {region === 'CONUS' ? 'US' : region}
        </button>
      ))}
    </div>
  );

  const zoomControls = (
    <div className="tool-group" role="group" aria-label="Zoom controls">
      <button
        id="btn-zoom-in"
        type="button"
        className="tool-btn"
        onClick={onZoomIn}
        aria-label="Zoom in"
        title="Zoom in"
      >
        <Plus size={14} />
      </button>
      <button
        id="btn-zoom-out"
        type="button"
        className="tool-btn"
        onClick={onZoomOut}
        aria-label="Zoom out"
        title="Zoom out"
      >
        <Minus size={14} />
      </button>
      <button
        id="btn-reset-map"
        type="button"
        className="tool-btn"
        onClick={onResetView}
        aria-label="Reset map view"
        title="Reset view"
      >
        <RotateCcw size={14} />
      </button>
    </div>
  );

  const categoryControl = (
    <div className="category-strip" role="group" aria-label="Equipment category filter">
      <button
        id="cat-chip-all"
        type="button"
        className={`filter-chip ${category === 'all' ? 'active' : ''}`}
        onClick={() => onChangeCategory('all')}
      >
        All Equipment
      </button>
      {CATEGORIES.map((cat) => (
        <button
          key={cat.slug}
          id={`cat-chip-${cat.slug}`}
          type="button"
          className={`filter-chip ${category === cat.slug ? 'active' : ''}`}
          onClick={() => onChangeCategory(category === cat.slug ? 'all' : cat.slug)}
          title={cat.description}
        >
          <span
            className="cat-dot"
            style={{ backgroundColor: theme === 'dark' ? cat.darkColor : cat.color }}
            aria-hidden="true"
          />
          <span>{cat.shortLabel}</span>
        </button>
      ))}
    </div>
  );

  if (isMobile) {
    return (
      <>
        <div className="mobile-map-bar">
          <button
            id="btn-open-filters"
            ref={triggerRef}
            type="button"
            className="mobile-filters-btn"
            onClick={openSheet}
            aria-haspopup="dialog"
            aria-expanded={sheetOpen}
            aria-controls="map-filter-sheet"
            aria-label={activeFilterCount > 0 ? `Filters, ${activeFilterCount} active` : 'Filters'}
          >
            <SlidersHorizontal size={16} />
            <span>Filters</span>
            {activeFilterCount > 0 && <span className="nav-badge">{activeFilterCount}</span>}
          </button>
          <span className="mobile-metric-note">{METRIC_DEFINITIONS[metric].shortLabel}</span>
          {webglActive && zoomControls}
        </div>

        <dialog
          id="map-filter-sheet"
          ref={sheetRef}
          className="filter-sheet"
          aria-labelledby="filter-sheet-title"
          onClose={handleSheetClosed}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeSheet();
          }}
        >
          <div className="filter-sheet-panel">
            <div className="filter-sheet-header">
              <h2 id="filter-sheet-title">Filters</h2>
              <button
                id="btn-close-filters"
                type="button"
                className="icon-btn"
                onClick={closeSheet}
                aria-label="Close filters"
              >
                <X size={18} />
              </button>
            </div>

            <div className="filter-sheet-body">
              {(gearQuery || hasYearRange) && (
                <section>
                  <h3>Active search and years</h3>
                  <div className="filter-sheet-row">{activePills}</div>
                </section>
              )}
              <section>
                <h3>Color counties by</h3>
                {metricControl}
              </section>
              {demilControl && (
                <section>
                  <h3>DEMIL tier</h3>
                  {demilControl}
                </section>
              )}
              <section>
                <h3>Equipment category</h3>
                {categoryControl}
              </section>
              {(overlayControls || webglActive) && (
                <section>
                  <h3>Layers</h3>
                  <div className="filter-sheet-row">
                    {overlayControls}
                    {webglActive && modeControls}
                  </div>
                </section>
              )}
              {webglActive && (
                <section>
                  <h3>Jump to region</h3>
                  {regionControls}
                </section>
              )}
            </div>

            <div className="filter-sheet-footer">
              <button
                id="btn-clear-filters"
                type="button"
                className="btn-compact"
                onClick={() => {
                  onClearGearQuery();
                  onChangeCategory('all');
                  onChangeDemil('all');
                  onClearYearRange();
                }}
              >
                Clear filters
              </button>
              <button
                id="btn-apply-filters"
                type="button"
                className="btn-compact primary"
                onClick={closeSheet}
              >
                Show map
              </button>
            </div>
          </div>
        </dialog>
      </>
    );
  }

  return (
    <>
      <div className="map-controls-bar">
        <div className="controls-left">
          {metricControl}
          {demilControl}
          {activePills}
        </div>

        <div className="controls-right">
          {overlayControls}
          {webglActive && (
            <>
              {modeControls}
              {regionControls}
              {zoomControls}
            </>
          )}
        </div>
      </div>

      {categoryControl}
    </>
  );
}
