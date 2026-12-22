import { CATEGORIES, CATEGORY_MAP } from '../shared/categories.js';
import { DEMIL_CODES } from '../shared/fsc.js';
import type {
  AgencyMapPoint,
  AgencySummary,
  AgencyType,
  CatalogEquipmentItem,
  CategoryBreakdown,
  CompareResponse,
  CountyDossier,
  CountySummary,
  DatasetLens,
  DemilBreakdown,
  DemilCode,
  DemilFilter,
  EquipmentCategory,
  EquipmentItem,
  EquipmentMapResponse,
  NationalSummary,
  QuarterlyActivityItem,
  SearchResponse,
  StateSummary,
} from '../shared/types.js';

export type MaybePromise<T> = T | Promise<T>;

export interface ListCountiesParams {
  lens?: DatasetLens;
  state?: string;
  category?: EquipmentCategory | 'all';
  search?: string;
  sort?:
    | 'totalCost'
    | 'costPerHousehold'
    | 'costPerCapita'
    | 'totalQty'
    | 'itemCount'
    | 'name'
    | 'population';
  order?: 'asc' | 'desc';
  participatingOnly?: boolean;
  limit?: number;
  offset?: number;
}

export interface ListStatesParams {
  lens?: DatasetLens;
  sort?:
    | 'totalCost'
    | 'avgCostPerHousehold'
    | 'participatingCounties'
    | 'participationRate'
    | 'stateName'
    | 'totalQty';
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

export interface ProgramRepositoryLike {
  getHealth(): MaybePromise<{
    ok: boolean;
    counties: number;
    agencies: number;
    generatedAt: string | null;
  }>;
  getSummary(lens?: DatasetLens): MaybePromise<NationalSummary>;
  listCounties(params: ListCountiesParams): MaybePromise<{
    items: CountySummary[];
    total: number;
    limit: number;
    offset: number;
  }>;
  getCountyDossier(fips: string, lens?: DatasetLens): MaybePromise<CountyDossier | null>;
  getCountyItemsForCsv(
    fips: string,
    lens?: DatasetLens,
  ): MaybePromise<{ county: CountySummary; items: EquipmentItem[] } | null>;
  listStates(params: ListStatesParams): MaybePromise<StateSummary[]>;
  listAgencies(params: ListAgenciesParams): MaybePromise<{
    items: AgencySummary[];
    total: number;
    limit: number;
    offset: number;
  }>;
  getAgencyMapPoints(params: ListAgencyPointsParams): MaybePromise<{
    totalAgencies: number;
    points: AgencyMapPoint[];
  }>;
  getAgencyDossier(id: number): MaybePromise<AgencyDossierResult | null>;
  getAgencyItemsForCsv(
    id: number,
  ): MaybePromise<{ agency: AgencySummary; items: EquipmentItem[] } | null>;
  listEquipment(params: ListEquipmentParams): MaybePromise<{
    items: CatalogEquipmentItem[];
    total: number;
    limit: number;
    offset: number;
  }>;
  getEquipmentMap(params: {
    lens?: DatasetLens;
    q?: string;
    category?: EquipmentCategory | 'all';
    demil?: DemilFilter;
    yearMin?: number;
    yearMax?: number;
  }): MaybePromise<EquipmentMapResponse>;
  listActivity(params: ListActivityParams): MaybePromise<{
    items: QuarterlyActivityItem[];
    total: number;
    limit: number;
    offset: number;
  }>;
  unifiedSearch(rawQuery: string, lens?: DatasetLens): MaybePromise<SearchResponse>;
  compareCounties(fipsList: string[], lens?: DatasetLens): MaybePromise<CompareResponse>;
}

import type { AgencyDossier } from '../shared/types.js';
export type AgencyDossierResult = AgencyDossier;

export interface CountyRow {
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

export interface StateRow {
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

export interface AgencyRow {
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

export interface HistItemRow {
  id: number;
  fips: string;
  desc: string;
  category: EquipmentCategory;
  qty: number;
  cost: number;
  unit_cost: number;
  transfer_count: number;
}

export interface ActiveCatalogRow {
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

export interface HistCatalogRow {
  desc: string;
  category: EquipmentCategory;
  total_cost: number;
  total_qty: number;
  county_count: number;
  unit_cost: number;
}

export interface ActivityRow {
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

export const CAT_COST_COLS: Record<EquipmentCategory, string> = {
  armored_vehicles: 'c_armored_vehicles',
  aircraft: 'c_aircraft',
  weapons: 'c_weapons',
  optics_nvg: 'c_optics_nvg',
  tactical_gear: 'c_tactical_gear',
  vehicles_machinery: 'c_vehicles_machinery',
  comms_electronics: 'c_comms_electronics',
  other: 'c_other',
};

export const CAT_QTY_COLS: Record<EquipmentCategory, string> = {
  armored_vehicles: 'q_armored_vehicles',
  aircraft: 'q_aircraft',
  weapons: 'q_weapons',
  optics_nvg: 'q_optics_nvg',
  tactical_gear: 'q_tactical_gear',
  vehicles_machinery: 'q_vehicles_machinery',
  comms_electronics: 'q_comms_electronics',
  other: 'q_other',
};

export const HIST_CAT_COST_COLS: Record<EquipmentCategory, string> = {
  armored_vehicles: 'hc_armored_vehicles',
  aircraft: 'hc_aircraft',
  weapons: 'hc_weapons',
  optics_nvg: 'hc_optics_nvg',
  tactical_gear: 'hc_tactical_gear',
  vehicles_machinery: 'hc_vehicles_machinery',
  comms_electronics: 'hc_comms_electronics',
  other: 'hc_other',
};

export const HIST_CAT_QTY_COLS: Record<EquipmentCategory, string> = {
  armored_vehicles: 'hq_armored_vehicles',
  aircraft: 'hq_aircraft',
  weapons: 'hq_weapons',
  optics_nvg: 'hq_optics_nvg',
  tactical_gear: 'hq_tactical_gear',
  vehicles_machinery: 'hq_vehicles_machinery',
  comms_electronics: 'hq_comms_electronics',
  other: 'hq_other',
};

export function mapCountyRow(row: CountyRow, lens: DatasetLens = 'active_2026'): CountySummary {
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

export function mapStateRow(row: StateRow, lens: DatasetLens = 'active_2026'): StateSummary {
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

export function mapAgencyRow(row: AgencyRow): AgencySummary {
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

export function mapActiveCatalogRow(row: ActiveCatalogRow): CatalogEquipmentItem {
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

export function mapHistCatalogRow(row: HistCatalogRow): CatalogEquipmentItem {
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

export function mapActivityRow(row: ActivityRow): QuarterlyActivityItem {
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

export function buildDemilBreakdown(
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

export function appendActiveItemFilters(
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

export function mapCategoryAggRows(
  rows: Array<{ category: EquipmentCategory; totalCost: number; totalQty: number; itemRows: number }>,
  denomCost: number,
): CategoryBreakdown[] {
  return rows.map((row) => {
    const catMeta = CATEGORY_MAP[row.category] ?? CATEGORY_MAP.other;
    return {
      category: row.category,
      label: catMeta.label,
      shortLabel: catMeta.shortLabel,
      totalCost: Number(row.totalCost.toFixed(2)),
      totalQty: row.totalQty,
      itemRows: row.itemRows,
      share: denomCost > 0 ? Number(((row.totalCost / denomCost) * 100).toFixed(2)) : 0,
    };
  });
}
