import { DatabaseSync } from 'node:sqlite';
import { CATEGORIES, CATEGORY_MAP } from '../shared/categories.js';
import { DEMIL_CODES } from '../shared/fsc.js';
import { sanitizeFtsQuery } from '../shared/fts.js';
import type {
  ActivitySummary,
  AgencyDossier,
  AgencyMapPoint,
  AgencySummary,
  AgencyType,
  CatalogEquipmentItem,
  CategoryBreakdown,
  CompareResponse,
  CountyDossier,
  CountySummary,
  CrosswalkAudit,
  DatasetLens,
  DemilBreakdown,
  DemilCode,
  DemilFilter,
  EquipmentCategory,
  EquipmentItem,
  EquipmentMapMatch,
  EquipmentMapResponse,
  HardwareHighlights,
  HistogramBucket,
  NationalSummary,
  QuarterlyActivityItem,
  SearchActivityHit,
  SearchAgencyHit,
  SearchCountyHit,
  SearchEquipmentHit,
  SearchResponse,
  SearchStateHit,
  StateSummary,
  YearlyTimelinePoint,
} from '../shared/types.js';

interface CountyRow {
  fips: string;
  name: string;
  short_name: string;
  state_code: string;
  state_fips: string;
  state_name: string;
  population: number | null;
  households: number | null;
  population_source: string;
  agency_count: number;
  total_cost: number;
  total_qty: number;
  item_count: number;
  cost_per_household: number | null;
  cost_per_capita: number | null;
  top_category: EquipmentCategory | null;
  rank_cost: number | null;
  rank_cph: number | null;
  rank_cpc: number | null;
  state_rank_cost: number | null;
  state_rank_cph: number | null;
  mrap_count: number;
  aircraft_count: number;
  firearms_count: number;
  nvg_count: number;
  robot_count: number;
  hist_total_cost: number;
  hist_total_qty: number;
  hist_item_count: number;
  hist_cost_per_household: number | null;
  hist_cost_per_capita: number | null;
  hist_top_category: EquipmentCategory | null;
  hist_rank_cost: number | null;
  hist_rank_cph: number | null;
  hist_rank_cpc: number | null;
  hist_state_rank_cost: number | null;
  hist_state_rank_cph: number | null;
  hist_mrap_count: number;
  hist_aircraft_count: number;
  hist_firearms_count: number;
  hist_nvg_count: number;
  hist_robot_count: number;
  centroid_lng: number | null;
  centroid_lat: number | null;
  bbox_json: string | null;
  c_armored_vehicles: number;
  c_aircraft: number;
  c_weapons: number;
  c_optics_nvg: number;
  c_tactical_gear: number;
  c_vehicles_machinery: number;
  c_comms_electronics: number;
  c_other: number;
  q_armored_vehicles: number;
  q_aircraft: number;
  q_weapons: number;
  q_optics_nvg: number;
  q_tactical_gear: number;
  q_vehicles_machinery: number;
  q_comms_electronics: number;
  q_other: number;
  hc_armored_vehicles: number;
  hc_aircraft: number;
  hc_weapons: number;
  hc_optics_nvg: number;
  hc_tactical_gear: number;
  hc_vehicles_machinery: number;
  hc_comms_electronics: number;
  hc_other: number;
  hq_armored_vehicles: number;
  hq_aircraft: number;
  hq_weapons: number;
  hq_optics_nvg: number;
  hq_tactical_gear: number;
  hq_vehicles_machinery: number;
  hq_comms_electronics: number;
  hq_other: number;
}

interface StateRow {
  state_fips: string;
  state_code: string;
  state_name: string;
  has_county_polygons: number;
  total_counties: number;
  participating_counties: number;
  hist_participating_counties: number;
  population: number | null;
  households: number | null;
  total_cost: number;
  local_county_cost: number;
  statewide_cost: number;
  federal_cost: number;
  agency_count: number;
  total_qty: number;
  item_rows: number;
  avg_cph: number | null;
  avg_cpc: number | null;
  top_category: EquipmentCategory | null;
  top_county_fips: string | null;
  top_county_name: string | null;
  top_county_cost: number | null;
  hist_total_cost: number;
  hist_total_qty: number;
  hist_item_rows: number;
  hist_avg_cph: number | null;
  hist_avg_cpc: number | null;
  hist_top_category: EquipmentCategory | null;
  hist_top_county_fips: string | null;
  hist_top_county_name: string | null;
  hist_top_county_cost: number | null;
  bbox_json: string;
}

interface AgencyRow {
  id: number;
  state_code: string;
  agency_name: string;
  agency_type: AgencyType;
  fips: string | null;
  county_name: string | null;
  lat: number | null;
  lng: number | null;
  match_method: string;
  total_cost: number;
  total_qty: number;
  item_count: number;
  combat_cost: number;
  top_category: EquipmentCategory | null;
  latest_ship_date: string | null;
  mrap_count: number;
  aircraft_count: number;
  firearms_count: number;
  nvg_count: number;
  robot_count: number;
}

interface HistItemRow {
  id: number;
  fips: string;
  desc: string;
  category: EquipmentCategory;
  qty: number;
  cost: number;
  unit_cost: number;
  transfer_count: number;
}

interface ActiveCatalogRow {
  desc: string;
  category: EquipmentCategory;
  fsc: string;
  demil_code: DemilCode;
  total_cost: number;
  total_qty: number;
  county_count: number;
  agency_count: number;
  unit_cost: number;
}

interface HistCatalogRow {
  desc: string;
  category: EquipmentCategory;
  total_cost: number;
  total_qty: number;
  county_count: number;
  unit_cost: number;
}

interface ActivityRow {
  id: number;
  kind: 'shipment' | 'cancellation';
  state_code: string;
  station_name: string;
  agency_id: number | null;
  fips: string | null;
  county_name: string | null;
  requisition_id: string;
  fsc: string;
  niin: string;
  nsn: string;
  item_name: string;
  category: EquipmentCategory;
  ui: string;
  qty: number;
  unit_cost: number;
  total_cost: number;
  event_date: string | null;
  cancelled_by: string | null;
  reason_cancelled: string | null;
  justification: string;
}

const CAT_COST_COLS: Record<EquipmentCategory, string> = {
  armored_vehicles: 'c_armored_vehicles',
  aircraft: 'c_aircraft',
  weapons: 'c_weapons',
  optics_nvg: 'c_optics_nvg',
  tactical_gear: 'c_tactical_gear',
  vehicles_machinery: 'c_vehicles_machinery',
  comms_electronics: 'c_comms_electronics',
  other: 'c_other',
};

const CAT_QTY_COLS: Record<EquipmentCategory, string> = {
  armored_vehicles: 'q_armored_vehicles',
  aircraft: 'q_aircraft',
  weapons: 'q_weapons',
  optics_nvg: 'q_optics_nvg',
  tactical_gear: 'q_tactical_gear',
  vehicles_machinery: 'q_vehicles_machinery',
  comms_electronics: 'q_comms_electronics',
  other: 'q_other',
};

const HIST_CAT_COST_COLS: Record<EquipmentCategory, string> = {
  armored_vehicles: 'hc_armored_vehicles',
  aircraft: 'hc_aircraft',
  weapons: 'hc_weapons',
  optics_nvg: 'hc_optics_nvg',
  tactical_gear: 'hc_tactical_gear',
  vehicles_machinery: 'hc_vehicles_machinery',
  comms_electronics: 'hc_comms_electronics',
  other: 'hc_other',
};

const HIST_CAT_QTY_COLS: Record<EquipmentCategory, string> = {
  armored_vehicles: 'hq_armored_vehicles',
  aircraft: 'hq_aircraft',
  weapons: 'hq_weapons',
  optics_nvg: 'hq_optics_nvg',
  tactical_gear: 'hq_tactical_gear',
  vehicles_machinery: 'hq_vehicles_machinery',
  comms_electronics: 'hq_comms_electronics',
  other: 'hq_other',
};

function mapCountyRow(row: CountyRow, lens: DatasetLens = 'active_2026'): CountySummary {
  const isHist = lens === 'historical_2014';
  const costMap = isHist ? HIST_CAT_COST_COLS : CAT_COST_COLS;
  const qtyMap = isHist ? HIST_CAT_QTY_COLS : CAT_QTY_COLS;

  const categoryCosts: Partial<Record<EquipmentCategory, number>> = {};
  const categoryQtys: Partial<Record<EquipmentCategory, number>> = {};

  for (const cat of CATEGORIES) {
    const costVal = row[costMap[cat.slug] as keyof CountyRow] as number;
    const qtyVal = row[qtyMap[cat.slug] as keyof CountyRow] as number;
    if (costVal > 0) categoryCosts[cat.slug] = costVal;
    if (qtyVal > 0) categoryQtys[cat.slug] = qtyVal;
  }

  return {
    fips: row.fips,
    name: row.name,
    shortName: row.short_name,
    stateCode: row.state_code,
    stateFips: row.state_fips,
    stateName: row.state_name,
    population: row.population,
    households: row.households,
    populationSource: row.population_source === 'census_2025' ? 'census_2025' : 'legacy_2010',
    totalCost: isHist ? row.hist_total_cost : row.total_cost,
    totalQty: isHist ? row.hist_total_qty : row.total_qty,
    itemCount: isHist ? row.hist_item_count : row.item_count,
    agencyCount: isHist ? 0 : row.agency_count,
    costPerHousehold: isHist ? row.hist_cost_per_household : row.cost_per_household,
    costPerCapita: isHist ? row.hist_cost_per_capita : row.cost_per_capita,
    topCategory: isHist ? row.hist_top_category : row.top_category,
    rankCost: isHist ? row.hist_rank_cost : row.rank_cost,
    rankCph: isHist ? row.hist_rank_cph : row.rank_cph,
    rankCpc: isHist ? row.hist_rank_cpc : row.rank_cpc,
    stateRankCost: isHist ? row.hist_state_rank_cost : row.state_rank_cost,
    stateRankCph: isHist ? row.hist_state_rank_cph : row.state_rank_cph,
    centroid:
      row.centroid_lng !== null && row.centroid_lat !== null
        ? [row.centroid_lng, row.centroid_lat]
        : null,
    bbox: row.bbox_json ? (JSON.parse(row.bbox_json) as [number, number, number, number]) : null,
    hardware: {
      mraps: isHist ? row.hist_mrap_count : row.mrap_count,
      aircraft: isHist ? row.hist_aircraft_count : row.aircraft_count,
      firearms: isHist ? row.hist_firearms_count : row.firearms_count,
      nightVision: isHist ? row.hist_nvg_count : row.nvg_count,
      groundRobots: isHist ? row.hist_robot_count : row.robot_count,
    },
    categoryCosts,
    categoryQtys,
  };
}

function mapStateRow(row: StateRow, lens: DatasetLens = 'active_2026'): StateSummary {
  const isHist = lens === 'historical_2014';
  const participating = isHist ? row.hist_participating_counties : row.participating_counties;

  return {
    stateFips: row.state_fips,
    stateCode: row.state_code,
    stateName: row.state_name,
    totalCounties: row.total_counties,
    participatingCounties: participating,
    participationRate:
      row.total_counties > 0 ? Number(((participating / row.total_counties) * 100).toFixed(1)) : 0,
    population: row.population,
    households: row.households,
    totalCost: isHist ? row.hist_total_cost : row.total_cost,
    localCountyCost: isHist ? row.hist_total_cost : row.local_county_cost,
    statewideCost: isHist ? 0 : row.statewide_cost,
    federalCost: isHist ? 0 : row.federal_cost,
    agencyCount: isHist ? 0 : row.agency_count,
    totalQty: isHist ? row.hist_total_qty : row.total_qty,
    itemRows: isHist ? row.hist_item_rows : row.item_rows,
    avgCostPerHousehold: isHist ? row.hist_avg_cph : row.avg_cph,
    avgCostPerCapita: isHist ? row.hist_avg_cpc : row.avg_cpc,
    topCategory: isHist ? row.hist_top_category : row.top_category,
    topCountyFips: isHist ? row.hist_top_county_fips : row.top_county_fips,
    topCountyName: isHist ? row.hist_top_county_name : row.top_county_name,
    topCountyCost: isHist ? row.hist_top_county_cost : row.top_county_cost,
    bbox: JSON.parse(row.bbox_json) as [number, number, number, number],
    hasCountyPolygons: row.has_county_polygons === 1,
  };
}

function mapAgencyRow(row: AgencyRow): AgencySummary {
  return {
    id: row.id,
    stateCode: row.state_code,
    agencyName: row.agency_name,
    agencyType: row.agency_type,
    fips: row.fips,
    countyName: row.county_name,
    lat: row.lat,
    lng: row.lng,
    matchMethod: row.match_method,
    totalCost: row.total_cost,
    totalQty: row.total_qty,
    itemCount: row.item_count,
    combatCost: row.combat_cost,
    topCategory: row.top_category,
    latestShipDate: row.latest_ship_date,
    hardware: {
      mraps: row.mrap_count,
      aircraft: row.aircraft_count,
      firearms: row.firearms_count,
      nightVision: row.nvg_count,
      groundRobots: row.robot_count,
    },
  };
}

function mapActiveCatalogRow(row: ActiveCatalogRow): CatalogEquipmentItem {
  return {
    desc: row.desc,
    category: row.category,
    totalCost: row.total_cost,
    totalQty: row.total_qty,
    countyCount: row.county_count,
    agencyCount: row.agency_count,
    unitCost: row.unit_cost,
    demilCode: row.demil_code,
    fsc: row.fsc,
  };
}

function mapHistCatalogRow(row: HistCatalogRow): CatalogEquipmentItem {
  return {
    desc: row.desc,
    category: row.category,
    totalCost: row.total_cost,
    totalQty: row.total_qty,
    countyCount: row.county_count,
    agencyCount: 0,
    unitCost: row.unit_cost,
  };
}

function mapActivityRow(row: ActivityRow): QuarterlyActivityItem {
  return {
    id: row.id,
    kind: row.kind,
    stateCode: row.state_code,
    stationName: row.station_name,
    agencyId: row.agency_id,
    fips: row.fips,
    countyName: row.county_name,
    requisitionId: row.requisition_id,
    fsc: row.fsc,
    niin: row.niin,
    nsn: row.nsn,
    itemName: row.item_name,
    category: row.category,
    ui: row.ui,
    qty: row.qty,
    unitCost: row.unit_cost,
    totalCost: row.total_cost,
    eventDate: row.event_date,
    cancelledBy: row.cancelled_by,
    reasonCancelled: row.reason_cancelled,
    justification: row.justification,
  };
}

function buildDemilBreakdown(
  rows: Array<{ demil_code: string; totalCost: number; totalQty: number; itemRows: number }>,
  denomCost: number,
): DemilBreakdown[] {
  const byCode = new Map(rows.map((r) => [r.demil_code, r]));
  const result: DemilBreakdown[] = [];
  for (const meta of DEMIL_CODES) {
    const row = byCode.get(meta.code);
    if (!row) continue;
    result.push({
      code: meta.code,
      label: meta.label,
      shortLabel: meta.shortLabel,
      tier: meta.tier,
      totalCost: Number(row.totalCost.toFixed(2)),
      totalQty: row.totalQty,
      itemRows: row.itemRows,
      share: denomCost > 0 ? Number(((row.totalCost / denomCost) * 100).toFixed(2)) : 0,
    });
  }
  return result.sort((a, b) => b.totalCost - a.totalCost);
}

function appendActiveItemFilters(
  clauses: string[],
  binds: Array<string | number>,
  alias: string,
  params: {
    demil?: DemilFilter;
    yearMin?: number;
    yearMax?: number;
    category?: EquipmentCategory | 'all';
  },
): void {
  const demil = params.demil ?? 'all';
  if (demil === 'combat') {
    clauses.push(`${alias}.demil_code IN ('D', 'C')`);
  } else if (demil !== 'all') {
    clauses.push(`${alias}.demil_code = ?`);
    binds.push(demil);
  }
  if (params.yearMin !== undefined) {
    clauses.push(`${alias}.ship_year >= ?`);
    binds.push(params.yearMin);
  }
  if (params.yearMax !== undefined) {
    clauses.push(`${alias}.ship_year <= ?`);
    binds.push(params.yearMax);
  }
  if (params.category && params.category !== 'all') {
    clauses.push(`${alias}.category = ?`);
    binds.push(params.category);
  }
}

export interface ListCountiesParams {
  lens?: DatasetLens;
  state?: string;
  category?: EquipmentCategory | 'all';
  search?: string;
  sort?: 'totalCost' | 'costPerHousehold' | 'costPerCapita' | 'totalQty' | 'itemCount' | 'name' | 'population';
  order?: 'asc' | 'desc';
  participatingOnly?: boolean;
  limit?: number;
  offset?: number;
}

export interface ListStatesParams {
  lens?: DatasetLens;
  sort?: 'totalCost' | 'avgCostPerHousehold' | 'participatingCounties' | 'participationRate' | 'stateName' | 'totalQty';
  order?: 'asc' | 'desc';
}

export interface ListEquipmentParams {
  lens?: DatasetLens;
  category?: EquipmentCategory | 'all';
  demil?: DemilFilter;
  search?: string;
  sort?: 'totalCost' | 'totalQty' | 'countyCount' | 'agencyCount' | 'unitCost' | 'desc';
  order?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

export interface ListAgenciesParams {
  state?: string;
  agencyType?: AgencyType | 'all';
  search?: string;
  sort?: 'totalCost' | 'combatCost' | 'totalQty' | 'itemCount' | 'agencyName' | 'latestShipDate';
  order?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

export interface ListAgencyPointsParams {
  state?: string;
  agencyType?: AgencyType | 'all';
  category?: EquipmentCategory | 'all';
  demil?: DemilFilter;
  yearMin?: number;
  yearMax?: number;
  q?: string;
}

export interface ListActivityParams {
  kind?: 'all' | 'shipment' | 'cancellation';
  state?: string;
  category?: EquipmentCategory | 'all';
  search?: string;
  sort?: 'totalCost' | 'qty' | 'eventDate' | 'stationName' | 'itemName';
  order?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

export class ProgramRepository {
  private readonly db: DatabaseSync;
  private cachedSummary: Record<DatasetLens, NationalSummary | null> = {
    active_2026: null,
    historical_2014: null,
  };

  constructor(dbPath: string) {
    this.db = new DatabaseSync(dbPath, { readOnly: true });
  }

  close(): void {
    this.db.close();
  }

  getHealth(): { ok: boolean; counties: number; agencies: number; generatedAt: string | null } {
    const countyRow = this.db.prepare('SELECT COUNT(*) AS count FROM counties').get() as { count: number };
    const agencyRow = this.db.prepare('SELECT COUNT(*) AS count FROM agencies').get() as { count: number };
    const meta = this.db
      .prepare("SELECT value FROM metadata WHERE key = 'generatedAt'")
      .get() as { value: string } | undefined;
    return {
      ok: countyRow.count > 0 && agencyRow.count > 0,
      counties: countyRow.count,
      agencies: agencyRow.count,
      generatedAt: meta?.value ?? null,
    };
  }

  getSummary(lens: DatasetLens = 'active_2026'): NationalSummary {
    const cached = this.cachedSummary[lens];
    if (cached) {
      return cached;
    }

    const metaRows = this.db.prepare('SELECT key, value FROM metadata').all() as Array<{
      key: string;
      value: string;
    }>;
    const meta = Object.fromEntries(metaRows.map((r) => [r.key, r.value]));

    const isHist = lens === 'historical_2014';
    const asOfDate = isHist ? '2014-05-31' : meta.asOfDate ?? '2026-09-30';
    const totalUsCounties = Number(meta.totalUsCounties ?? 3143);
    const totalMappedGeometries = Number(meta.totalMappedGeometries ?? 3221);
    const totalPopulation = Number(meta.totalPopulation ?? 0);
    const totalHouseholds = Number(meta.totalHouseholds ?? 0);

    const crosswalkAudit = JSON.parse(meta.crosswalkAudit ?? '{}') as CrosswalkAudit;
    const activitySummary = JSON.parse(meta.activitySummary ?? '{}') as ActivitySummary;

    const totalCost = Number(isHist ? meta.histTotalCost ?? 0 : meta.activeTotalCost ?? 0);
    const localCountyCost = Number(isHist ? meta.histTotalCost ?? 0 : meta.activeLocalCost ?? 0);
    const statewideCost = isHist ? 0 : crosswalkAudit.statewideCost ?? 0;
    const federalCost = isHist ? 0 : crosswalkAudit.federalCost ?? 0;
    const totalQty = Number(isHist ? meta.histTotalQty ?? 0 : meta.activeTotalQty ?? 0);
    const totalItemRows = Number(isHist ? meta.histTotalRows ?? 0 : meta.activeTotalRows ?? 0);
    const uniqueEquipmentTypes = Number(
      isHist ? meta.histUniqueEquipment ?? 0 : meta.activeUniqueEquipment ?? 0,
    );
    const participatingCounties = Number(
      isHist ? meta.histParticipatingCounties ?? 0 : meta.activeParticipatingCounties ?? 0,
    );
    const totalAgencies = isHist ? 0 : Number(meta.activeTotalAgencies ?? 0);
    const medianCostPerHousehold = Number(
      isHist ? meta.histMedianCph ?? 0 : meta.activeMedianCph ?? 0,
    );
    const histogram = JSON.parse(
      (isHist ? meta.histHistogram : meta.activeHistogram) ?? '[]',
    ) as HistogramBucket[];

    const hardware: HardwareHighlights = isHist
      ? ((this.db
          .prepare(
            `SELECT
               COALESCE(SUM(hist_mrap_count), 0) AS mraps,
               COALESCE(SUM(hist_aircraft_count), 0) AS aircraft,
               COALESCE(SUM(hist_firearms_count), 0) AS firearms,
               COALESCE(SUM(hist_nvg_count), 0) AS nightVision,
               COALESCE(SUM(hist_robot_count), 0) AS groundRobots
             FROM counties`,
          )
          .get() as HardwareHighlights | undefined) ?? {
          mraps: 0,
          aircraft: 0,
          firearms: 0,
          nightVision: 0,
          groundRobots: 0,
        })
      : (JSON.parse(meta.activeHardware ?? '{}') as HardwareHighlights);

    const catAggRows = this.db
      .prepare(
        isHist
          ? `SELECT category, SUM(cost) AS totalCost, SUM(qty) AS totalQty, SUM(transfer_count) AS itemRows
             FROM items
             GROUP BY category
             ORDER BY totalCost DESC`
          : `SELECT category, SUM(cost) AS totalCost, SUM(qty) AS totalQty, COUNT(*) AS itemRows
             FROM active_items
             GROUP BY category
             ORDER BY totalCost DESC`,
      )
      .all() as Array<{
      category: EquipmentCategory;
      totalCost: number;
      totalQty: number;
      itemRows: number;
    }>;

    const categories: CategoryBreakdown[] = catAggRows.map((row) => {
      const catMeta = CATEGORY_MAP[row.category] ?? CATEGORY_MAP.other;
      return {
        category: row.category,
        label: catMeta.label,
        shortLabel: catMeta.shortLabel,
        totalCost: Number(row.totalCost.toFixed(2)),
        totalQty: row.totalQty,
        itemRows: row.itemRows,
        share: totalCost > 0 ? Number(((row.totalCost / totalCost) * 100).toFixed(2)) : 0,
      };
    });

    const demilBreakdown: DemilBreakdown[] = isHist
      ? []
      : buildDemilBreakdown(
          this.db
            .prepare(
              `SELECT demil_code, SUM(cost) AS totalCost, SUM(qty) AS totalQty, COUNT(*) AS itemRows
               FROM active_items
               GROUP BY demil_code`,
            )
            .all() as Array<{
            demil_code: string;
            totalCost: number;
            totalQty: number;
            itemRows: number;
          }>,
          totalCost,
        );

    const timeline: YearlyTimelinePoint[] = isHist
      ? []
      : (this.db
          .prepare(
            `SELECT year, total_cost AS totalCost, total_qty AS totalQty, item_rows AS itemRows,
                    combat_cost AS combatCost, combat_qty AS combatQty
             FROM timeline_yearly
             ORDER BY year ASC`,
          )
          .all() as unknown as YearlyTimelinePoint[]);

    const topCountyRows = this.db
      .prepare(
        `SELECT * FROM counties
         ORDER BY ${isHist ? 'hist_total_cost' : 'total_cost'} DESC
         LIMIT 12`,
      )
      .all() as unknown as CountyRow[];

    const topAgencyRows = isHist
      ? []
      : (this.db
          .prepare('SELECT * FROM agencies ORDER BY total_cost DESC LIMIT 12')
          .all() as unknown as AgencyRow[]);

    const topEquipment = isHist
      ? (this.db
          .prepare('SELECT * FROM equipment_catalog ORDER BY total_cost DESC LIMIT 12')
          .all() as unknown as HistCatalogRow[]).map(mapHistCatalogRow)
      : (this.db
          .prepare('SELECT * FROM active_equipment_catalog ORDER BY total_cost DESC LIMIT 12')
          .all() as unknown as ActiveCatalogRow[]).map(mapActiveCatalogRow);

    const denomCost = isHist ? totalCost : localCountyCost;

    const summary: NationalSummary = {
      lens,
      asOfDate,
      totalCost,
      localCountyCost,
      statewideCost,
      federalCost,
      totalQty,
      totalItemRows,
      uniqueEquipmentTypes,
      participatingCounties,
      totalUsCounties,
      totalMappedGeometries,
      totalAgencies,
      totalPopulation,
      totalHouseholds,
      avgCostPerHousehold: totalHouseholds > 0 ? Number((denomCost / totalHouseholds).toFixed(2)) : 0,
      medianCostPerHousehold,
      avgCostPerCapita: totalPopulation > 0 ? Number((denomCost / totalPopulation).toFixed(2)) : 0,
      hardware,
      categories,
      demilBreakdown,
      timeline,
      histogram,
      topCounties: topCountyRows.map((r) => mapCountyRow(r, lens)),
      topAgencies: topAgencyRows.map(mapAgencyRow),
      topEquipment,
      crosswalkAudit,
      activitySummary,
    };

    this.cachedSummary[lens] = summary;
    return summary;
  }

  listCounties(params: ListCountiesParams): {
    items: CountySummary[];
    total: number;
    limit: number;
    offset: number;
  } {
    const lens = params.lens ?? 'active_2026';
    const isHist = lens === 'historical_2014';
    const limit = Math.min(Math.max(params.limit ?? 50, 1), 250);
    const offset = Math.max(params.offset ?? 0, 0);
    const conditions: string[] = [];
    const bindValues: Array<string | number> = [];

    const costCol = isHist ? 'hist_total_cost' : 'total_cost';
    const qtyCol = isHist ? 'hist_total_qty' : 'total_qty';
    const itemCol = isHist ? 'hist_item_count' : 'item_count';
    const cphCol = isHist ? 'hist_cost_per_household' : 'cost_per_household';
    const cpcCol = isHist ? 'hist_cost_per_capita' : 'cost_per_capita';

    if (params.participatingOnly) {
      conditions.push(`c.${costCol} > 0`);
    }

    if (params.state && params.state !== 'ALL') {
      conditions.push('c.state_code = ?');
      bindValues.push(params.state.toUpperCase());
    }

    const categoryCol =
      params.category && params.category !== 'all'
        ? (isHist ? HIST_CAT_COST_COLS : CAT_COST_COLS)[params.category]
        : null;
    if (categoryCol) {
      conditions.push(`c.${categoryCol} > 0`);
    }

    let joinClause = '';
    const trimmedSearch = params.search?.trim();
    if (trimmedSearch) {
      const ftsQuery = sanitizeFtsQuery(trimmedSearch);
      if (ftsQuery) {
        joinClause = 'JOIN counties_fts cf ON cf.fips = c.fips';
        conditions.push('counties_fts MATCH ?');
        bindValues.push(ftsQuery);
      } else {
        conditions.push('(c.name LIKE ? OR c.state_name LIKE ? OR c.fips LIKE ?)');
        const likePattern = `%${trimmedSearch}%`;
        bindValues.push(likePattern, likePattern, likePattern);
      }
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const order = params.order === 'asc' ? 'ASC' : 'DESC';

    let sortExpr = `c.${costCol}`;
    switch (params.sort) {
      case 'costPerHousehold':
        sortExpr = `COALESCE(c.${cphCol}, -1)`;
        break;
      case 'costPerCapita':
        sortExpr = `COALESCE(c.${cpcCol}, -1)`;
        break;
      case 'totalQty':
        sortExpr = `c.${qtyCol}`;
        break;
      case 'itemCount':
        sortExpr = `c.${itemCol}`;
        break;
      case 'population':
        sortExpr = 'COALESCE(c.population, -1)';
        break;
      case 'name':
        sortExpr = 'c.name';
        break;
      case 'totalCost':
      default:
        sortExpr = categoryCol ? `c.${categoryCol}` : `c.${costCol}`;
        break;
    }

    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS total FROM counties c ${joinClause} ${whereSql}`)
      .get(...bindValues) as { total: number };

    const rows = this.db
      .prepare(
        `SELECT c.* FROM counties c ${joinClause} ${whereSql}
         ORDER BY ${sortExpr} ${order}, c.${costCol} DESC, c.fips ASC
         LIMIT ? OFFSET ?`,
      )
      .all(...bindValues, limit, offset) as unknown as CountyRow[];

    return {
      items: rows.map((r) => mapCountyRow(r, lens)),
      total: countRow.total,
      limit,
      offset,
    };
  }

  getCountyDossier(fips: string, lens: DatasetLens = 'active_2026'): CountyDossier | null {
    const countyRow = this.db
      .prepare('SELECT * FROM counties WHERE fips = ?')
      .get(fips) as unknown as CountyRow | undefined;

    if (!countyRow) {
      return null;
    }

    const county = mapCountyRow(countyRow, lens);
    const isHist = lens === 'historical_2014';

    const stateRow = this.db
      .prepare(
        `SELECT ${isHist ? 'hist_avg_cph' : 'avg_cph'} AS avg_cph
         FROM states WHERE state_fips = ?`,
      )
      .get(countyRow.state_fips) as { avg_cph: number | null } | undefined;

    const nationalSummary = this.getSummary(lens);

    const categories: CategoryBreakdown[] = CATEGORIES.map((cat) => {
      const catCost = county.categoryCosts[cat.slug] ?? 0;
      const catQty = county.categoryQtys[cat.slug] ?? 0;
      return {
        category: cat.slug,
        label: cat.label,
        shortLabel: cat.shortLabel,
        totalCost: catCost,
        totalQty: catQty,
        itemRows: 0,
        share: county.totalCost > 0 ? Number(((catCost / county.totalCost) * 100).toFixed(2)) : 0,
      };
    })
      .filter((c) => c.totalCost > 0 || c.totalQty > 0)
      .sort((a, b) => b.totalCost - a.totalCost);

    if (isHist) {
      const itemRows = this.db
        .prepare('SELECT * FROM items WHERE fips = ? ORDER BY cost DESC, qty DESC')
        .all(fips) as unknown as HistItemRow[];

      const countByCat = new Map<EquipmentCategory, number>();
      for (const item of itemRows) {
        countByCat.set(item.category, (countByCat.get(item.category) ?? 0) + item.transfer_count);
      }
      for (const c of categories) {
        c.itemRows = countByCat.get(c.category) ?? 0;
      }

      return {
        lens,
        county,
        categories,
        demilBreakdown: [],
        agencies: [],
        items: itemRows.map((row) => ({
          id: row.id,
          fips: row.fips,
          desc: row.desc,
          category: row.category,
          qty: row.qty,
          cost: row.cost,
          unitCost: row.unit_cost,
          transferCount: row.transfer_count,
        })),
        stateAvgCostPerHousehold: stateRow?.avg_cph ?? null,
        nationalAvgCostPerHousehold: nationalSummary.avgCostPerHousehold,
      };
    }

    const agencyRows = this.db
      .prepare('SELECT * FROM agencies WHERE fips = ? ORDER BY total_cost DESC, total_qty DESC')
      .all(fips) as unknown as AgencyRow[];

    const demilRows = this.db
      .prepare(
        `SELECT demil_code, SUM(cost) AS totalCost, SUM(qty) AS totalQty, COUNT(*) AS itemRows
         FROM active_items WHERE fips = ? GROUP BY demil_code`,
      )
      .all(fips) as Array<{
      demil_code: string;
      totalCost: number;
      totalQty: number;
      itemRows: number;
    }>;

    const itemCountRows = this.db
      .prepare(
        `SELECT category, COUNT(*) AS cnt
         FROM active_items WHERE fips = ? GROUP BY category`,
      )
      .all(fips) as Array<{ category: EquipmentCategory; cnt: number }>;
    const countMap = new Map(itemCountRows.map((r) => [r.category, r.cnt]));
    for (const c of categories) {
      c.itemRows = countMap.get(c.category) ?? 0;
    }

    const groupedItems = this.db
      .prepare(
        `SELECT
           MIN(ai.id) AS id,
           ai.fips AS fips,
           ai.desc AS desc,
           ai.category AS category,
           SUM(ai.qty) AS qty,
           SUM(ai.cost) AS cost,
           MAX(ai.unit_cost) AS unitCost,
           COUNT(*) AS transferCount,
           MAX(ai.nsn) AS nsn,
           MAX(ai.fsc) AS fsc,
           ai.demil_code AS demilCode,
           MAX(ai.demil_ic) AS demilIc,
           MAX(ai.ship_date) AS shipDate,
           ai.agency_id AS agencyId,
           MAX(a.agency_name) AS agencyName
         FROM active_items ai
         LEFT JOIN agencies a ON a.id = ai.agency_id
         WHERE ai.fips = ?
         GROUP BY ai.agency_id, ai.nsn, ai.desc, ai.demil_code, ai.unit_cost
         ORDER BY cost DESC, qty DESC`,
      )
      .all(fips) as Array<{
      id: number;
      fips: string;
      desc: string;
      category: EquipmentCategory;
      qty: number;
      cost: number;
      unitCost: number;
      transferCount: number;
      nsn: string;
      fsc: string;
      demilCode: DemilCode;
      demilIc: string;
      shipDate: string | null;
      agencyId: number;
      agencyName: string | null;
    }>;

    return {
      lens,
      county,
      categories,
      demilBreakdown: buildDemilBreakdown(demilRows, county.totalCost),
      agencies: agencyRows.map(mapAgencyRow),
      items: groupedItems.map((row) => ({
        id: row.id,
        fips: row.fips,
        desc: row.desc,
        category: row.category,
        qty: row.qty,
        cost: Number(row.cost.toFixed(2)),
        unitCost: row.unitCost,
        transferCount: row.transferCount,
        nsn: row.nsn,
        fsc: row.fsc,
        demilCode: row.demilCode,
        demilIc: row.demilIc,
        shipDate: row.shipDate,
        agencyId: row.agencyId,
        agencyName: row.agencyName ?? undefined,
      })),
      stateAvgCostPerHousehold: stateRow?.avg_cph ?? null,
      nationalAvgCostPerHousehold: nationalSummary.avgCostPerHousehold,
    };
  }

  getCountyItemsForCsv(
    fips: string,
    lens: DatasetLens = 'active_2026',
  ): { county: CountySummary; items: EquipmentItem[] } | null {
    const dossier = this.getCountyDossier(fips, lens);
    if (!dossier) return null;
    return { county: dossier.county, items: dossier.items };
  }

  listStates(params: ListStatesParams): StateSummary[] {
    const lens = params.lens ?? 'active_2026';
    const isHist = lens === 'historical_2014';
    const order = params.order === 'asc' ? 'ASC' : 'DESC';

    let sortExpr = isHist ? 'hist_total_cost' : 'total_cost';
    switch (params.sort) {
      case 'avgCostPerHousehold':
        sortExpr = `COALESCE(${isHist ? 'hist_avg_cph' : 'avg_cph'}, -1)`;
        break;
      case 'participatingCounties':
        sortExpr = isHist ? 'hist_participating_counties' : 'participating_counties';
        break;
      case 'participationRate':
        sortExpr = `CASE WHEN total_counties > 0 THEN CAST(${
          isHist ? 'hist_participating_counties' : 'participating_counties'
        } AS REAL) / total_counties ELSE 0 END`;
        break;
      case 'stateName':
        sortExpr = 'state_name';
        break;
      case 'totalQty':
        sortExpr = isHist ? 'hist_total_qty' : 'total_qty';
        break;
      case 'totalCost':
      default:
        sortExpr = isHist ? 'hist_total_cost' : 'total_cost';
        break;
    }

    const rows = this.db
      .prepare(`SELECT * FROM states ORDER BY ${sortExpr} ${order}, state_name ASC`)
      .all() as unknown as StateRow[];

    return rows.map((r) => mapStateRow(r, lens));
  }

  listAgencies(params: ListAgenciesParams): {
    items: AgencySummary[];
    total: number;
    limit: number;
    offset: number;
  } {
    const limit = Math.min(Math.max(params.limit ?? 50, 1), 250);
    const offset = Math.max(params.offset ?? 0, 0);
    const conditions: string[] = [];
    const bindValues: Array<string | number> = [];

    if (params.state && params.state !== 'ALL') {
      conditions.push('a.state_code = ?');
      bindValues.push(params.state.toUpperCase());
    }

    if (params.agencyType && params.agencyType !== 'all') {
      conditions.push('a.agency_type = ?');
      bindValues.push(params.agencyType);
    }

    let joinClause = '';
    const trimmedSearch = params.search?.trim();
    if (trimmedSearch) {
      const ftsQuery = sanitizeFtsQuery(trimmedSearch);
      if (ftsQuery) {
        joinClause = 'JOIN agencies_fts af ON af.rowid = a.id';
        conditions.push('agencies_fts MATCH ?');
        bindValues.push(ftsQuery);
      } else {
        conditions.push('(a.agency_name LIKE ? OR a.county_name LIKE ? OR a.state_code LIKE ?)');
        const likePattern = `%${trimmedSearch}%`;
        bindValues.push(likePattern, likePattern, likePattern);
      }
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const order = params.order === 'asc' ? 'ASC' : 'DESC';

    let sortExpr = 'a.total_cost';
    switch (params.sort) {
      case 'combatCost':
        sortExpr = 'a.combat_cost';
        break;
      case 'totalQty':
        sortExpr = 'a.total_qty';
        break;
      case 'itemCount':
        sortExpr = 'a.item_count';
        break;
      case 'agencyName':
        sortExpr = 'a.agency_name';
        break;
      case 'latestShipDate':
        sortExpr = "COALESCE(a.latest_ship_date, '')";
        break;
      case 'totalCost':
      default:
        sortExpr = 'a.total_cost';
        break;
    }

    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS total FROM agencies a ${joinClause} ${whereSql}`)
      .get(...bindValues) as { total: number };

    const rows = this.db
      .prepare(
        `SELECT a.* FROM agencies a ${joinClause} ${whereSql}
         ORDER BY ${sortExpr} ${order}, a.total_cost DESC, a.id ASC
         LIMIT ? OFFSET ?`,
      )
      .all(...bindValues, limit, offset) as unknown as AgencyRow[];

    return {
      items: rows.map(mapAgencyRow),
      total: countRow.total,
      limit,
      offset,
    };
  }

  getAgencyMapPoints(params: ListAgencyPointsParams): {
    totalAgencies: number;
    points: AgencyMapPoint[];
  } {
    const demil = params.demil ?? 'all';
    const category = params.category ?? 'all';
    const query = params.q?.trim() ?? '';
    const hasItemFilter =
      demil !== 'all' ||
      category !== 'all' ||
      Boolean(query) ||
      params.yearMin !== undefined ||
      params.yearMax !== undefined;

    const agencyClauses = ['a.lat IS NOT NULL', 'a.lng IS NOT NULL'];
    const agencyBinds: Array<string | number> = [];

    if (params.state && params.state !== 'ALL') {
      agencyClauses.push('a.state_code = ?');
      agencyBinds.push(params.state.toUpperCase());
    }
    if (params.agencyType && params.agencyType !== 'all') {
      agencyClauses.push('a.agency_type = ?');
      agencyBinds.push(params.agencyType);
    }

    if (!hasItemFilter) {
      const rows = this.db
        .prepare(
          `SELECT id, agency_name AS name, state_code AS state, agency_type AS type,
                  fips, lat, lng, total_cost AS cost, total_qty AS qty,
                  item_count AS items, combat_cost AS combatCost
           FROM agencies a
           WHERE ${agencyClauses.join(' AND ')} AND a.total_cost > 0
           ORDER BY a.total_cost DESC`,
        )
        .all(...agencyBinds) as unknown as AgencyMapPoint[];

      return {
        totalAgencies: rows.length,
        points: rows,
      };
    }

    const itemClauses: string[] = [];
    const itemBinds: Array<string | number> = [];
    if (query) {
      const ftsQuery = sanitizeFtsQuery(query);
      if (!ftsQuery) {
        return { totalAgencies: 0, points: [] };
      }
      itemClauses.push(
        `ai.desc IN (
           SELECT ec.desc FROM active_equipment_fts ef
           JOIN active_equipment_catalog ec ON ec.rowid = ef.rowid
           WHERE active_equipment_fts MATCH ?
         )`,
      );
      itemBinds.push(ftsQuery);
    }
    appendActiveItemFilters(itemClauses, itemBinds, 'ai', {
      category,
      demil,
      yearMin: params.yearMin,
      yearMax: params.yearMax,
    });

    const rows = this.db
      .prepare(
        `SELECT a.id AS id, a.agency_name AS name, a.state_code AS state,
                a.agency_type AS type, a.fips AS fips, a.lat AS lat, a.lng AS lng,
                ROUND(SUM(ai.cost), 2) AS cost,
                SUM(ai.qty) AS qty,
                COUNT(*) AS items,
                ROUND(SUM(CASE WHEN ai.demil_code IN ('D','C') THEN ai.cost ELSE 0 END), 2) AS combatCost
         FROM agencies a
         JOIN active_items ai ON ai.agency_id = a.id
         WHERE ${agencyClauses.join(' AND ')} AND ${itemClauses.join(' AND ')}
         GROUP BY a.id
         HAVING SUM(ai.cost) > 0
         ORDER BY cost DESC`,
      )
      .all(...agencyBinds, ...itemBinds) as unknown as AgencyMapPoint[];

    return {
      totalAgencies: rows.length,
      points: rows,
    };
  }

  getAgencyDossier(id: number): AgencyDossier | null {
    const row = this.db
      .prepare('SELECT * FROM agencies WHERE id = ?')
      .get(id) as unknown as AgencyRow | undefined;

    if (!row) {
      return null;
    }

    const agency = mapAgencyRow(row);

    const catRows = this.db
      .prepare(
        `SELECT category, SUM(cost) AS totalCost, SUM(qty) AS totalQty, COUNT(*) AS itemRows
         FROM active_items WHERE agency_id = ?
         GROUP BY category ORDER BY totalCost DESC`,
      )
      .all(id) as Array<{
      category: EquipmentCategory;
      totalCost: number;
      totalQty: number;
      itemRows: number;
    }>;

    const categories: CategoryBreakdown[] = catRows.map((c) => {
      const catMeta = CATEGORY_MAP[c.category] ?? CATEGORY_MAP.other;
      return {
        category: c.category,
        label: catMeta.label,
        shortLabel: catMeta.shortLabel,
        totalCost: Number(c.totalCost.toFixed(2)),
        totalQty: c.totalQty,
        itemRows: c.itemRows,
        share: agency.totalCost > 0 ? Number(((c.totalCost / agency.totalCost) * 100).toFixed(2)) : 0,
      };
    });

    const demilRows = this.db
      .prepare(
        `SELECT demil_code, SUM(cost) AS totalCost, SUM(qty) AS totalQty, COUNT(*) AS itemRows
         FROM active_items WHERE agency_id = ?
         GROUP BY demil_code`,
      )
      .all(id) as Array<{
      demil_code: string;
      totalCost: number;
      totalQty: number;
      itemRows: number;
    }>;

    const timeline = this.db
      .prepare(
        `SELECT
           ship_year AS year,
           ROUND(SUM(cost), 2) AS totalCost,
           SUM(qty) AS totalQty,
           COUNT(*) AS itemRows,
           ROUND(SUM(CASE WHEN demil_code IN ('D','C') THEN cost ELSE 0 END), 2) AS combatCost,
           SUM(CASE WHEN demil_code IN ('D','C') THEN qty ELSE 0 END) AS combatQty
         FROM active_items
         WHERE agency_id = ? AND ship_year IS NOT NULL
         GROUP BY ship_year
         ORDER BY ship_year ASC`,
      )
      .all(id) as unknown as YearlyTimelinePoint[];

    const groupedItems = this.db
      .prepare(
        `SELECT
           MIN(id) AS id,
           COALESCE(fips, '') AS fips,
           desc,
           category,
           SUM(qty) AS qty,
           ROUND(SUM(cost), 2) AS cost,
           MAX(unit_cost) AS unitCost,
           COUNT(*) AS transferCount,
           MAX(nsn) AS nsn,
           MAX(fsc) AS fsc,
           demil_code AS demilCode,
           MAX(demil_ic) AS demilIc,
           MAX(ship_date) AS shipDate,
           agency_id AS agencyId
         FROM active_items
         WHERE agency_id = ?
         GROUP BY nsn, desc, category, fsc, demil_code, unit_cost
         ORDER BY cost DESC, qty DESC`,
      )
      .all(id) as Array<{
      id: number;
      fips: string;
      desc: string;
      category: EquipmentCategory;
      qty: number;
      cost: number;
      unitCost: number;
      transferCount: number;
      nsn: string;
      fsc: string;
      demilCode: DemilCode;
      demilIc: string;
      shipDate: string | null;
      agencyId: number;
    }>;

    const activityRows = this.db
      .prepare(
        `SELECT * FROM quarterly_activity
         WHERE agency_id = ?
         ORDER BY total_cost DESC, event_date DESC
         LIMIT 50`,
      )
      .all(id) as unknown as ActivityRow[];

    return {
      agency,
      categories,
      demilBreakdown: buildDemilBreakdown(demilRows, agency.totalCost),
      timeline,
      items: groupedItems.map((item) => ({
        ...item,
        agencyName: agency.agencyName,
      })),
      recentActivity: activityRows.map(mapActivityRow),
    };
  }

  getAgencyItemsForCsv(id: number): { agency: AgencySummary; items: EquipmentItem[] } | null {
    const dossier = this.getAgencyDossier(id);
    if (!dossier) return null;
    return { agency: dossier.agency, items: dossier.items };
  }

  listEquipment(params: ListEquipmentParams): {
    items: CatalogEquipmentItem[];
    total: number;
    limit: number;
    offset: number;
  } {
    const lens = params.lens ?? 'active_2026';
    const isHist = lens === 'historical_2014';
    const limit = Math.min(Math.max(params.limit ?? 50, 1), 250);
    const offset = Math.max(params.offset ?? 0, 0);
    const conditions: string[] = [];
    const bindValues: Array<string | number> = [];

    if (params.category && params.category !== 'all') {
      conditions.push('ec.category = ?');
      bindValues.push(params.category);
    }

    if (!isHist && params.demil && params.demil !== 'all') {
      if (params.demil === 'combat') {
        conditions.push("ec.demil_code IN ('D', 'C')");
      } else {
        conditions.push('ec.demil_code = ?');
        bindValues.push(params.demil);
      }
    }

    const catalogTable = isHist ? 'equipment_catalog' : 'active_equipment_catalog';
    const ftsTable = isHist ? 'equipment_fts' : 'active_equipment_fts';

    let joinFts = '';
    const trimmedSearch = params.search?.trim();
    if (trimmedSearch) {
      const ftsQuery = sanitizeFtsQuery(trimmedSearch);
      if (ftsQuery) {
        joinFts = `JOIN ${ftsTable} ef ON ef.rowid = ec.rowid`;
        conditions.push(`${ftsTable} MATCH ?`);
        bindValues.push(ftsQuery);
      } else {
        conditions.push('ec.desc LIKE ?');
        bindValues.push(`%${trimmedSearch}%`);
      }
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const order = params.order === 'asc' ? 'ASC' : 'DESC';

    let sortCol = 'ec.total_cost';
    switch (params.sort) {
      case 'totalQty':
        sortCol = 'ec.total_qty';
        break;
      case 'countyCount':
        sortCol = 'ec.county_count';
        break;
      case 'agencyCount':
        sortCol = isHist ? 'ec.county_count' : 'ec.agency_count';
        break;
      case 'unitCost':
        sortCol = 'ec.unit_cost';
        break;
      case 'desc':
        sortCol = 'ec.desc';
        break;
      case 'totalCost':
      default:
        sortCol = 'ec.total_cost';
        break;
    }

    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS total FROM ${catalogTable} ec ${joinFts} ${whereSql}`)
      .get(...bindValues) as { total: number };

    if (isHist) {
      const rows = this.db
        .prepare(
          `SELECT ec.* FROM equipment_catalog ec ${joinFts} ${whereSql}
           ORDER BY ${sortCol} ${order}, ec.total_cost DESC, ec.desc ASC
           LIMIT ? OFFSET ?`,
        )
        .all(...bindValues, limit, offset) as unknown as HistCatalogRow[];
      return {
        items: rows.map(mapHistCatalogRow),
        total: countRow.total,
        limit,
        offset,
      };
    }

    const rows = this.db
      .prepare(
        `SELECT ec.* FROM active_equipment_catalog ec ${joinFts} ${whereSql}
         ORDER BY ${sortCol} ${order}, ec.total_cost DESC, ec.desc ASC
         LIMIT ? OFFSET ?`,
      )
      .all(...bindValues, limit, offset) as unknown as ActiveCatalogRow[];

    return {
      items: rows.map(mapActiveCatalogRow),
      total: countRow.total,
      limit,
      offset,
    };
  }

  getEquipmentMap(params: {
    lens?: DatasetLens;
    q?: string;
    category?: EquipmentCategory | 'all';
    demil?: DemilFilter;
    yearMin?: number;
    yearMax?: number;
  }): EquipmentMapResponse {
    const lens = params.lens ?? 'active_2026';
    const isHist = lens === 'historical_2014';
    const query = (params.q ?? '').trim();
    const category = params.category ?? 'all';
    const demil: DemilFilter = isHist ? 'all' : params.demil ?? 'all';
    const yearMin = isHist ? undefined : params.yearMin;
    const yearMax = isHist ? undefined : params.yearMax;

    if (isHist) {
      if (query) {
        const ftsQuery = sanitizeFtsQuery(query);
        if (!ftsQuery) {
          return {
            lens,
            query,
            category,
            demil: 'all',
            yearMin: null,
            yearMax: null,
            totalCost: 0,
            totalQty: 0,
            countyCount: 0,
            topMatchedDescs: [],
            matches: {},
          };
        }

        const catFilter = category !== 'all' ? 'AND ec.category = ?' : '';
        const catBind = category !== 'all' ? [category] : [];

        const topMatchedRows = this.db
          .prepare(
            `SELECT ec.* FROM equipment_fts ef
             JOIN equipment_catalog ec ON ec.rowid = ef.rowid
             WHERE equipment_fts MATCH ? ${catFilter}
             ORDER BY ec.total_cost DESC, ec.county_count DESC
             LIMIT 12`,
          )
          .all(ftsQuery, ...catBind) as unknown as HistCatalogRow[];

        const countyRows = this.db
          .prepare(
            `SELECT i.fips AS fips, SUM(i.cost) AS cost, SUM(i.qty) AS qty, COUNT(*) AS items
             FROM items i
             WHERE i.desc IN (
               SELECT ec.desc FROM equipment_fts ef
               JOIN equipment_catalog ec ON ec.rowid = ef.rowid
               WHERE equipment_fts MATCH ? ${catFilter}
             )
             GROUP BY i.fips`,
          )
          .all(ftsQuery, ...catBind) as Array<{
          fips: string;
          cost: number;
          qty: number;
          items: number;
        }>;

        const matches: Record<string, EquipmentMapMatch> = {};
        let totalCost = 0;
        let totalQty = 0;
        for (const r of countyRows) {
          const roundedCost = Number(r.cost.toFixed(2));
          matches[r.fips] = { cost: roundedCost, qty: r.qty, items: r.items };
          totalCost += roundedCost;
          totalQty += r.qty;
        }

        return {
          lens,
          query,
          category,
          demil: 'all',
          yearMin: null,
          yearMax: null,
          totalCost: Number(totalCost.toFixed(2)),
          totalQty,
          countyCount: countyRows.length,
          topMatchedDescs: topMatchedRows.map((e) => ({
            desc: e.desc,
            category: e.category,
            totalCost: e.total_cost,
            totalQty: e.total_qty,
            countyCount: e.county_count,
          })),
          matches,
        };
      }

      const catFilter = category !== 'all' ? 'WHERE category = ?' : '';
      const catBind = category !== 'all' ? [category] : [];
      const topRows = this.db
        .prepare(
          `SELECT * FROM equipment_catalog ${catFilter}
           ORDER BY total_cost DESC LIMIT 12`,
        )
        .all(...catBind) as unknown as HistCatalogRow[];
      const aggCostCol = category !== 'all' ? HIST_CAT_COST_COLS[category] : 'hist_total_cost';
      const aggQtyCol = category !== 'all' ? HIST_CAT_QTY_COLS[category] : 'hist_total_qty';
      const rows = this.db
        .prepare(
          `SELECT fips, ${aggCostCol} AS cost, ${aggQtyCol} AS qty, hist_item_count AS items
           FROM counties WHERE ${aggCostCol} > 0`,
        )
        .all() as Array<{ fips: string; cost: number; qty: number; items: number }>;

      const matches: Record<string, EquipmentMapMatch> = {};
      let totalCost = 0;
      let totalQty = 0;
      for (const r of rows) {
        matches[r.fips] = { cost: r.cost, qty: r.qty, items: r.items };
        totalCost += r.cost;
        totalQty += r.qty;
      }

      return {
        lens,
        query: '',
        category,
        demil: 'all',
        yearMin: null,
        yearMax: null,
        totalCost: Number(totalCost.toFixed(2)),
        totalQty,
        countyCount: rows.length,
        topMatchedDescs: topRows.map((e) => ({
          desc: e.desc,
          category: e.category,
          totalCost: e.total_cost,
          totalQty: e.total_qty,
          countyCount: e.county_count,
        })),
        matches,
      };
    }

    // Active 2026 dynamic filtering across FTS query + category + DEMIL + Ship Year range
    const clauses: string[] = ['ai.fips IS NOT NULL'];
    const binds: Array<string | number> = [];

    if (query) {
      const ftsQuery = sanitizeFtsQuery(query);
      if (!ftsQuery) {
        return {
          lens,
          query,
          category,
          demil,
          yearMin: yearMin ?? null,
          yearMax: yearMax ?? null,
          totalCost: 0,
          totalQty: 0,
          countyCount: 0,
          topMatchedDescs: [],
          matches: {},
        };
      }
      clauses.push(
        `ai.desc IN (
           SELECT ec.desc FROM active_equipment_fts ef
           JOIN active_equipment_catalog ec ON ec.rowid = ef.rowid
           WHERE active_equipment_fts MATCH ?
         )`,
      );
      binds.push(ftsQuery);
    }

    appendActiveItemFilters(clauses, binds, 'ai', { category, demil, yearMin, yearMax });

    const whereSql = `WHERE ${clauses.join(' AND ')}`;

    const countyRows = this.db
      .prepare(
        `SELECT ai.fips AS fips, SUM(ai.cost) AS cost, SUM(ai.qty) AS qty, COUNT(*) AS items
         FROM active_items ai
         ${whereSql}
         GROUP BY ai.fips
         HAVING SUM(ai.cost) > 0`,
      )
      .all(...binds) as Array<{
      fips: string;
      cost: number;
      qty: number;
      items: number;
    }>;

    const topMatchedRows = this.db
      .prepare(
        `SELECT
           ai.desc AS desc,
           ai.category AS category,
           ROUND(SUM(ai.cost), 2) AS total_cost,
           SUM(ai.qty) AS total_qty,
           COUNT(DISTINCT ai.fips) AS county_count,
           COUNT(DISTINCT ai.agency_id) AS agency_count
         FROM active_items ai
         ${whereSql}
         GROUP BY ai.desc, ai.category
         ORDER BY total_cost DESC, total_qty DESC
         LIMIT 12`,
      )
      .all(...binds) as Array<{
      desc: string;
      category: EquipmentCategory;
      total_cost: number;
      total_qty: number;
      county_count: number;
      agency_count: number;
    }>;

    const matches: Record<string, EquipmentMapMatch> = {};
    let totalCost = 0;
    let totalQty = 0;
    for (const r of countyRows) {
      const roundedCost = Number(r.cost.toFixed(2));
      matches[r.fips] = { cost: roundedCost, qty: r.qty, items: r.items };
      totalCost += roundedCost;
      totalQty += r.qty;
    }

    return {
      lens,
      query,
      category,
      demil,
      yearMin: yearMin ?? null,
      yearMax: yearMax ?? null,
      totalCost: Number(totalCost.toFixed(2)),
      totalQty,
      countyCount: countyRows.length,
      topMatchedDescs: topMatchedRows.map((e) => ({
        desc: e.desc,
        category: e.category,
        totalCost: e.total_cost,
        totalQty: e.total_qty,
        countyCount: e.county_count,
        agencyCount: e.agency_count,
      })),
      matches,
    };
  }

  listActivity(params: ListActivityParams): {
    items: QuarterlyActivityItem[];
    total: number;
    limit: number;
    offset: number;
  } {
    const limit = Math.min(Math.max(params.limit ?? 50, 1), 250);
    const offset = Math.max(params.offset ?? 0, 0);
    const conditions: string[] = [];
    const bindValues: Array<string | number> = [];

    if (params.kind && params.kind !== 'all') {
      conditions.push('qa.kind = ?');
      bindValues.push(params.kind);
    }

    if (params.state && params.state !== 'ALL') {
      conditions.push('qa.state_code = ?');
      bindValues.push(params.state.toUpperCase());
    }

    if (params.category && params.category !== 'all') {
      conditions.push('qa.category = ?');
      bindValues.push(params.category);
    }

    let joinClause = '';
    const trimmedSearch = params.search?.trim();
    if (trimmedSearch) {
      const ftsQuery = sanitizeFtsQuery(trimmedSearch);
      if (ftsQuery) {
        joinClause = 'JOIN activity_fts af ON af.rowid = qa.id';
        conditions.push('activity_fts MATCH ?');
        bindValues.push(ftsQuery);
      } else {
        const likePattern = `%${trimmedSearch}%`;
        conditions.push(
          '(qa.item_name LIKE ? OR qa.station_name LIKE ? OR qa.justification LIKE ? OR qa.reason_cancelled LIKE ?)',
        );
        bindValues.push(likePattern, likePattern, likePattern, likePattern);
      }
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const order = params.order === 'asc' ? 'ASC' : 'DESC';

    let sortExpr = 'qa.total_cost';
    switch (params.sort) {
      case 'qty':
        sortExpr = 'qa.qty';
        break;
      case 'eventDate':
        sortExpr = "COALESCE(qa.event_date, '')";
        break;
      case 'stationName':
        sortExpr = 'qa.station_name';
        break;
      case 'itemName':
        sortExpr = 'qa.item_name';
        break;
      case 'totalCost':
      default:
        sortExpr = 'qa.total_cost';
        break;
    }

    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS total FROM quarterly_activity qa ${joinClause} ${whereSql}`)
      .get(...bindValues) as { total: number };

    const rows = this.db
      .prepare(
        `SELECT qa.* FROM quarterly_activity qa ${joinClause} ${whereSql}
         ORDER BY ${sortExpr} ${order}, qa.total_cost DESC, qa.id ASC
         LIMIT ? OFFSET ?`,
      )
      .all(...bindValues, limit, offset) as unknown as ActivityRow[];

    return {
      items: rows.map(mapActivityRow),
      total: countRow.total,
      limit,
      offset,
    };
  }

  unifiedSearch(rawQuery: string, lens: DatasetLens = 'active_2026'): SearchResponse {
    const query = rawQuery.trim();
    if (!query) {
      return { query: '', lens, agencies: [], counties: [], states: [], equipment: [], activity: [] };
    }

    const ftsQuery = sanitizeFtsQuery(query);
    if (!ftsQuery) {
      return { query, lens, agencies: [], counties: [], states: [], equipment: [], activity: [] };
    }

    const isHist = lens === 'historical_2014';

    const countyRows = this.db
      .prepare(
        `SELECT c.fips, c.name, c.state_code AS stateCode,
                c.${isHist ? 'hist_total_cost' : 'total_cost'} AS totalCost,
                c.${isHist ? 'hist_cost_per_household' : 'cost_per_household'} AS costPerHousehold,
                c.${isHist ? 'hist_total_qty' : 'total_qty'} AS totalQty
         FROM counties_fts cf
         JOIN counties c ON c.fips = cf.fips
         WHERE counties_fts MATCH ?
         ORDER BY totalCost DESC
         LIMIT 8`,
      )
      .all(ftsQuery) as unknown as SearchCountyHit[];

    const likePattern = `%${query}%`;
    const stateRows = this.db
      .prepare(
        `SELECT state_fips, state_code, state_name,
                ${isHist ? 'hist_total_cost' : 'total_cost'} AS totalCost,
                ${isHist ? 'hist_participating_counties' : 'participating_counties'} AS participatingCounties,
                total_counties AS totalCounties
         FROM states
         WHERE state_name LIKE ? OR state_code = ?
         ORDER BY totalCost DESC
         LIMIT 5`,
      )
      .all(likePattern, query.toUpperCase()) as Array<{
      state_fips: string;
      state_code: string;
      state_name: string;
      totalCost: number;
      participatingCounties: number;
      totalCounties: number;
    }>;

    const states: SearchStateHit[] = stateRows.map((s) => ({
      stateFips: s.state_fips,
      stateCode: s.state_code,
      stateName: s.state_name,
      totalCost: s.totalCost,
      participatingCounties: s.participatingCounties,
      totalCounties: s.totalCounties,
    }));

    const agencies: SearchAgencyHit[] = isHist
      ? []
      : (this.db
          .prepare(
            `SELECT a.id, a.agency_name AS agencyName, a.state_code AS stateCode,
                    a.agency_type AS agencyType, a.fips, a.county_name AS countyName,
                    a.total_cost AS totalCost, a.total_qty AS totalQty
             FROM agencies_fts af
             JOIN agencies a ON a.id = af.rowid
             WHERE agencies_fts MATCH ?
             ORDER BY a.total_cost DESC
             LIMIT 10`,
          )
          .all(ftsQuery) as unknown as SearchAgencyHit[]);

    const equipment: SearchEquipmentHit[] = isHist
      ? (this.db
          .prepare(
            `SELECT ec.desc, ec.category, ec.total_cost AS totalCost,
                    ec.total_qty AS totalQty, ec.county_count AS countyCount
             FROM equipment_fts ef
             JOIN equipment_catalog ec ON ec.rowid = ef.rowid
             WHERE equipment_fts MATCH ?
             ORDER BY ec.total_cost DESC, ec.county_count DESC
             LIMIT 10`,
          )
          .all(ftsQuery) as unknown as SearchEquipmentHit[])
      : (this.db
          .prepare(
            `SELECT ec.desc, ec.category, ec.total_cost AS totalCost,
                    ec.total_qty AS totalQty, ec.county_count AS countyCount,
                    ec.agency_count AS agencyCount
             FROM active_equipment_fts ef
             JOIN active_equipment_catalog ec ON ec.rowid = ef.rowid
             WHERE active_equipment_fts MATCH ?
             ORDER BY ec.total_cost DESC, ec.county_count DESC
             LIMIT 10`,
          )
          .all(ftsQuery) as unknown as SearchEquipmentHit[]);

    const activity: SearchActivityHit[] = isHist
      ? []
      : (this.db
          .prepare(
            `SELECT qa.id, qa.kind, qa.state_code AS stateCode, qa.station_name AS stationName,
                    qa.item_name AS itemName, qa.total_cost AS totalCost,
                    qa.event_date AS eventDate, qa.justification
             FROM activity_fts af
             JOIN quarterly_activity qa ON qa.id = af.rowid
             WHERE activity_fts MATCH ?
             ORDER BY qa.total_cost DESC
             LIMIT 8`,
          )
          .all(ftsQuery) as unknown as SearchActivityHit[]);

    return {
      query,
      lens,
      agencies,
      counties: countyRows,
      states,
      equipment,
      activity,
    };
  }

  compareCounties(fipsList: string[], lens: DatasetLens = 'active_2026'): CompareResponse {
    const uniqueFips = Array.from(new Set(fipsList)).slice(0, 3);
    const dossiers: CountyDossier[] = [];
    for (const fips of uniqueFips) {
      const dossier = this.getCountyDossier(fips, lens);
      if (dossier) {
        dossiers.push(dossier);
      }
    }

    const byDesc = new Map<
      string,
      {
        desc: string;
        category: EquipmentCategory;
        totalCost: number;
        counties: Record<string, { qty: number; cost: number }>;
      }
    >();

    for (const dossier of dossiers) {
      for (const item of dossier.items) {
        let entry = byDesc.get(item.desc);
        if (!entry) {
          entry = {
            desc: item.desc,
            category: item.category,
            totalCost: 0,
            counties: {},
          };
          byDesc.set(item.desc, entry);
        }
        entry.totalCost += item.cost;
        const prev = entry.counties[dossier.county.fips] ?? { qty: 0, cost: 0 };
        entry.counties[dossier.county.fips] = {
          qty: prev.qty + item.qty,
          cost: Number((prev.cost + item.cost).toFixed(2)),
        };
      }
    }

    const sharedEquipment = Array.from(byDesc.values())
      .filter((entry) => Object.keys(entry.counties).length >= 2)
      .map((entry) => ({
        ...entry,
        totalCost: Number(entry.totalCost.toFixed(2)),
      }))
      .sort((a, b) => b.totalCost - a.totalCost)
      .slice(0, 25);

    return {
      lens,
      counties: dossiers,
      sharedEquipment,
    };
  }
}

export function createRepository(dbPath: string): ProgramRepository {
  return new ProgramRepository(dbPath);
}
