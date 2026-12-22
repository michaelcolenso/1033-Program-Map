import { CATEGORY_MAP } from '../../shared/categories.js';
import type {
  DatasetLens,
  DemilFilter,
  EquipmentCategory,
  EquipmentMapResponse,
  NationalSummary,
} from '../../shared/types.js';
import { formatCompactCurrency, formatNumber } from '../lib/format.js';

interface KpiStripProps {
  lens: DatasetLens;
  summary: NationalSummary | null;
  category: EquipmentCategory | 'all';
  demil: DemilFilter;
  yearMin: number | null;
  yearMax: number | null;
  gearMap: EquipmentMapResponse | null;
  onSelectGearTerm?: (q: string) => void;
}

export function KpiStrip({
  lens,
  summary,
  category,
  demil,
  yearMin,
  yearMax,
  gearMap,
  onSelectGearTerm,
}: KpiStripProps) {
  if (!summary) {
    return (
      <div className="kpi-strip" aria-busy="true">
        <div className="kpi-top-row">
          <div className="kpi-items">
            <div className="kpi-block">
              <span className="kpi-label">Loading Program Atlas</span>
              <span className="kpi-value">—</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isHist = lens === 'historical_2014';
  const hasFilter =
    Boolean(gearMap && (gearMap.query || gearMap.demil !== 'all' || gearMap.yearMin !== null || gearMap.yearMax !== null)) ||
    category !== 'all';

  let totalCost = summary.totalCost;
  let totalQty = summary.totalQty;
  let countyDisplay = formatNumber(summary.participatingCounties);
  let countyTotal: string | null = formatNumber(summary.totalUsCounties);
  const scopeParts: string[] = [];

  if (gearMap && (gearMap.query || gearMap.demil !== 'all' || gearMap.yearMin !== null || gearMap.yearMax !== null)) {
    totalCost = gearMap.totalCost;
    totalQty = gearMap.totalQty;
    countyDisplay = formatNumber(gearMap.countyCount);
    countyTotal = null;
    if (gearMap.query) scopeParts.push(`“${gearMap.query}”`);
    if (category !== 'all') scopeParts.push(CATEGORY_MAP[category].shortLabel);
    if (demil === 'combat') scopeParts.push('DEMIL D/C Controlled');
    else if (demil !== 'all') scopeParts.push(`DEMIL ${demil}`);
    if (yearMin !== null || yearMax !== null) {
      scopeParts.push(`${yearMin ?? 1990}–${yearMax ?? 2026}`);
    }
  } else if (category !== 'all') {
    const cat = summary.categories.find((c) => c.category === category);
    if (cat) {
      totalCost = cat.totalCost;
      totalQty = cat.totalQty;
    }
    if (gearMap) {
      countyDisplay = formatNumber(gearMap.countyCount);
      countyTotal = null;
    }
    scopeParts.push(CATEGORY_MAP[category].label);
  } else if (isHist) {
    scopeParts.push('2006–2014 NYT Historical Archive');
  } else {
    scopeParts.push(
      `State & local: all listed holdings as of ${summary.asOfDate}`,
      'Federal: Q4 FY26 acquisitions only',
    );
  }

  const hw = summary.hardware;

  return (
    <div className="kpi-strip" role="region" aria-label="Active dataset summary">
      <div className="kpi-top-row">
        <div className="kpi-items">
          <div className="kpi-block">
            <span className="kpi-label">
              <span className="label-full">
                {hasFilter ? 'Filtered Local Value' : isHist ? 'Historical Transfer Value' : 'Active Inventory OAV'}
              </span>
              <span className="label-short">{hasFilter ? 'Filtered' : 'Value'}</span>
            </span>
            <span className="kpi-value" id="kpi-total-cost">
              {formatCompactCurrency(totalCost)}
            </span>
          </div>
          <div className="kpi-block">
            <span className="kpi-label">
              <span className="label-full">Counties Mapped</span>
              <span className="label-short">Counties</span>
            </span>
            <span className="kpi-value" id="kpi-county-count">
              {countyDisplay}
              {countyTotal && <span className="kpi-county-total"> / {countyTotal}</span>}
            </span>
          </div>
          {!isHist && (
            <div className="kpi-block" title="Enrolled LESO agencies with no listed controlled property are not included in this count.">
              <span className="kpi-label">
                <span className="label-full">Agencies w/ Listed Gear</span>
                <span className="label-short">Agencies</span>
              </span>
              <span className="kpi-value" id="kpi-agency-count">
                {formatNumber(summary.totalAgencies)}
              </span>
            </div>
          )}
          <div className="kpi-block">
            <span className="kpi-label">
              <span className="label-full">Total Units</span>
              <span className="label-short">Units</span>
            </span>
            <span className="kpi-value" id="kpi-total-qty">
              {formatNumber(totalQty)}
            </span>
          </div>
          <div className="kpi-block kpi-block-avg">
            <span className="kpi-label">
              {isHist ? '2010 Avg / Housing Unit' : '2025 Avg / Housing Unit'}
            </span>
            <span className="kpi-value" id="kpi-avg-cph">
              {formatCompactCurrency(summary.avgCostPerHousehold)}
            </span>
          </div>
        </div>
        <div className="kpi-scope-note">
          <span>{scopeParts.join(' · ')}</span>
        </div>
      </div>

      {!isHist && (
        <div className="kpi-hardware-row">
          <div className="kpi-hardware-pills" aria-label="Controlled hardware unit counts">
            <button
              type="button"
              className="kpi-hw-item"
              onClick={() => onSelectGearTerm?.('MINE RESISTANT')}
              title="Click to highlight MRAP vehicles on map"
            >
              <strong>{formatNumber(hw.mraps)}</strong> MRAPs
            </button>
            <button
              type="button"
              className="kpi-hw-item"
              onClick={() => onSelectGearTerm?.('HELICOPTER')}
              title="Click to highlight helicopters on map"
            >
              <strong>{formatNumber(hw.aircraft)}</strong> Aircraft
            </button>
            <button
              type="button"
              className="kpi-hw-item"
              onClick={() => onSelectGearTerm?.('RIFLE')}
              title="Click to highlight tactical firearms on map"
            >
              <strong>{formatNumber(hw.firearms)}</strong> Firearms
            </button>
            <button
              type="button"
              className="kpi-hw-item"
              onClick={() => onSelectGearTerm?.('NIGHT VISION')}
              title="Click to highlight night vision devices on map"
            >
              <strong>{formatNumber(hw.nightVision)}</strong> Night Vision
            </button>
            <button
              type="button"
              className="kpi-hw-item"
              onClick={() => onSelectGearTerm?.('ROBOT')}
              title="Click to highlight EOD & tactical robots on map"
            >
              <strong>{formatNumber(hw.groundRobots)}</strong> Robots
            </button>
          </div>
          <span
            className="kpi-disclosure"
            title="Statewide and federal agencies are reported separately and are not included in any county's total."
          >
            {formatCompactCurrency(summary.statewideCost)} statewide &amp;{' '}
            {formatCompactCurrency(summary.federalCost)} federal kept off county polygons
          </span>
        </div>
      )}
    </div>
  );
}
