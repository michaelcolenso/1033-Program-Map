export type EquipmentCategory =
  | 'armored_vehicles'
  | 'aircraft'
  | 'weapons'
  | 'optics_nvg'
  | 'tactical_gear'
  | 'vehicles_machinery'
  | 'comms_electronics'
  | 'other';

export type DatasetLens = 'active_2026' | 'historical_2014';

export type DemilCode = 'D' | 'C' | 'F' | 'Q' | 'E' | 'A';

export type DemilFilter = 'all' | 'combat' | DemilCode;

export type AgencyType =
  | 'municipal_pd'
  | 'county_sheriff'
  | 'statewide'
  | 'campus_school'
  | 'tribal'
  | 'task_force'
  | 'federal'
  | 'territory';

export type MetricKey =
  | 'costPerHousehold'
  | 'totalCost'
  | 'costPerCapita'
  | 'totalQty'
  | 'itemCount';

export interface CategoryMeta {
  slug: EquipmentCategory;
  label: string;
  shortLabel: string;
  color: string;
  darkColor: string;
  description: string;
}

export interface CategoryBreakdown {
  category: EquipmentCategory;
  label: string;
  shortLabel: string;
  totalCost: number;
  totalQty: number;
  itemRows: number;
  share: number;
}

export interface DemilBreakdown {
  code: DemilCode;
  label: string;
  shortLabel: string;
  tier: 'combat' | 'sensitive' | 'standard';
  totalCost: number;
  totalQty: number;
  itemRows: number;
  share: number;
}

export interface HardwareHighlights {
  mraps: number;
  aircraft: number;
  firearms: number;
  nightVision: number;
  groundRobots: number;
}

export interface CrosswalkAudit {
  totalAgencies: number;
  localAgencies: number;
  localMatched: number;
  localMatchRate: number;
  statewideCount: number;
  statewideCost: number;
  federalCount: number;
  federalCost: number;
  unmatchedCount: number;
  unmatchedCost: number;
}

export interface YearlyTimelinePoint {
  year: number;
  totalCost: number;
  totalQty: number;
  itemRows: number;
  combatCost: number;
  combatQty: number;
}

export interface CountySummary {
  fips: string;
  name: string;
  shortName: string;
  stateCode: string;
  stateFips: string;
  stateName: string;
  population: number | null;
  households: number | null;
  populationSource: 'census_2025' | 'legacy_2010';
  totalCost: number;
  totalQty: number;
  itemCount: number;
  agencyCount: number;
  costPerHousehold: number | null;
  costPerCapita: number | null;
  topCategory: EquipmentCategory | null;
  rankCost: number | null;
  rankCph: number | null;
  rankCpc: number | null;
  stateRankCost: number | null;
  stateRankCph: number | null;
  centroid: [number, number] | null;
  bbox: [number, number, number, number] | null;
  hardware: HardwareHighlights;
  categoryCosts: Partial<Record<EquipmentCategory, number>>;
  categoryQtys: Partial<Record<EquipmentCategory, number>>;
}

export interface EquipmentItem {
  id: number;
  fips: string;
  desc: string;
  category: EquipmentCategory;
  qty: number;
  cost: number;
  unitCost: number;
  transferCount: number;
  nsn?: string;
  fsc?: string;
  demilCode?: DemilCode;
  demilIc?: string;
  shipDate?: string | null;
  agencyId?: number;
  agencyName?: string;
}

export interface AgencySummary {
  id: number;
  stateCode: string;
  agencyName: string;
  agencyType: AgencyType;
  fips: string | null;
  countyName: string | null;
  lat: number | null;
  lng: number | null;
  matchMethod: string;
  totalCost: number;
  totalQty: number;
  itemCount: number;
  combatCost: number;
  topCategory: EquipmentCategory | null;
  latestShipDate: string | null;
  hardware: HardwareHighlights;
}

export interface AgencyMapPoint {
  id: number;
  name: string;
  state: string;
  type: AgencyType;
  fips: string | null;
  lat: number;
  lng: number;
  cost: number;
  qty: number;
  items: number;
  combatCost: number;
}

export interface CountyDossier {
  lens: DatasetLens;
  county: CountySummary;
  categories: CategoryBreakdown[];
  demilBreakdown: DemilBreakdown[];
  agencies: AgencySummary[];
  items: EquipmentItem[];
  stateAvgCostPerHousehold: number | null;
  nationalAvgCostPerHousehold: number | null;
}

export interface AgencyDossier {
  agency: AgencySummary;
  categories: CategoryBreakdown[];
  demilBreakdown: DemilBreakdown[];
  timeline: YearlyTimelinePoint[];
  items: EquipmentItem[];
  recentActivity: QuarterlyActivityItem[];
}

export interface StateSummary {
  stateFips: string;
  stateCode: string;
  stateName: string;
  totalCounties: number;
  participatingCounties: number;
  participationRate: number;
  population: number | null;
  households: number | null;
  totalCost: number;
  localCountyCost: number;
  statewideCost: number;
  federalCost: number;
  agencyCount: number;
  totalQty: number;
  itemRows: number;
  avgCostPerHousehold: number | null;
  avgCostPerCapita: number | null;
  topCategory: EquipmentCategory | null;
  topCountyFips: string | null;
  topCountyName: string | null;
  topCountyCost: number | null;
  bbox: [number, number, number, number];
  hasCountyPolygons: boolean;
}

export interface CatalogEquipmentItem {
  desc: string;
  category: EquipmentCategory;
  totalCost: number;
  totalQty: number;
  countyCount: number;
  agencyCount: number;
  unitCost: number;
  demilCode?: DemilCode;
  fsc?: string;
}

export interface HistogramBucket {
  label: string;
  min: number;
  max: number | null;
  count: number;
  totalCost: number;
}

export interface QuarterlyActivityItem {
  id: number;
  kind: 'shipment' | 'cancellation';
  stateCode: string;
  stationName: string;
  agencyId: number | null;
  fips: string | null;
  countyName: string | null;
  requisitionId: string;
  fsc: string;
  niin: string;
  nsn: string;
  itemName: string;
  category: EquipmentCategory;
  ui: string;
  qty: number;
  unitCost: number;
  totalCost: number;
  eventDate: string | null;
  cancelledBy: string | null;
  reasonCancelled: string | null;
  justification: string;
}

export interface ActivitySummary {
  period: string;
  shipmentCount: number;
  shipmentCost: number;
  shipmentQty: number;
  cancellationCount: number;
  cancellationCost: number;
  cancellationQty: number;
  federalCount: number;
  federalCost: number;
  topCancellationReasons: Array<{ reason: string; count: number }>;
}

export interface NationalSummary {
  lens: DatasetLens;
  asOfDate: string;
  totalCost: number;
  localCountyCost: number;
  statewideCost: number;
  federalCost: number;
  totalQty: number;
  totalItemRows: number;
  uniqueEquipmentTypes: number;
  participatingCounties: number;
  totalUsCounties: number;
  totalMappedGeometries: number;
  totalAgencies: number;
  totalPopulation: number;
  totalHouseholds: number;
  avgCostPerHousehold: number;
  medianCostPerHousehold: number;
  avgCostPerCapita: number;
  hardware: HardwareHighlights;
  categories: CategoryBreakdown[];
  demilBreakdown: DemilBreakdown[];
  timeline: YearlyTimelinePoint[];
  histogram: HistogramBucket[];
  topCounties: CountySummary[];
  topAgencies: AgencySummary[];
  topEquipment: CatalogEquipmentItem[];
  crosswalkAudit: CrosswalkAudit;
  activitySummary: ActivitySummary;
}

export interface SearchCountyHit {
  fips: string;
  name: string;
  stateCode: string;
  totalCost: number;
  costPerHousehold: number | null;
  totalQty: number;
}

export interface SearchStateHit {
  stateFips: string;
  stateCode: string;
  stateName: string;
  totalCost: number;
  participatingCounties: number;
  totalCounties: number;
}

export interface SearchEquipmentHit {
  desc: string;
  category: EquipmentCategory;
  totalCost: number;
  totalQty: number;
  countyCount: number;
  agencyCount?: number;
}

export interface SearchAgencyHit {
  id: number;
  agencyName: string;
  stateCode: string;
  agencyType: AgencyType;
  fips: string | null;
  countyName: string | null;
  totalCost: number;
  totalQty: number;
}

export interface SearchActivityHit {
  id: number;
  kind: 'shipment' | 'cancellation';
  stateCode: string;
  stationName: string;
  itemName: string;
  totalCost: number;
  eventDate: string | null;
  justification: string;
}

export interface SearchResponse {
  query: string;
  lens: DatasetLens;
  agencies: SearchAgencyHit[];
  counties: SearchCountyHit[];
  states: SearchStateHit[];
  equipment: SearchEquipmentHit[];
  activity: SearchActivityHit[];
}

export interface EquipmentMapMatch {
  cost: number;
  qty: number;
  items: number;
}

export interface EquipmentMapResponse {
  lens: DatasetLens;
  query: string;
  category: EquipmentCategory | 'all';
  demil: DemilFilter;
  yearMin: number | null;
  yearMax: number | null;
  totalCost: number;
  totalQty: number;
  countyCount: number;
  topMatchedDescs: SearchEquipmentHit[];
  matches: Record<string, EquipmentMapMatch>;
}

export interface CompareResponse {
  lens: DatasetLens;
  counties: CountyDossier[];
  sharedEquipment: Array<{
    desc: string;
    category: EquipmentCategory;
    totalCost: number;
    counties: Record<string, { qty: number; cost: number }>;
  }>;
}

export interface CountyGeoProperties {
  fips: string;
  name: string;
  shortName: string;
  state: string;
  stateFips: string;
  stateName: string;
  pop: number | null;
  hh: number | null;
  // Active 2026 Controlled Inventory (local county & municipal/campus/tribal agencies)
  cost: number;
  cph: number | null;
  cpc: number | null;
  qty: number;
  items: number;
  agencies: number;
  rank: number | null;
  rankCph: number | null;
  topCat: EquipmentCategory | null;
  c_armored_vehicles?: number;
  c_aircraft?: number;
  c_weapons?: number;
  c_optics_nvg?: number;
  c_tactical_gear?: number;
  c_vehicles_machinery?: number;
  c_comms_electronics?: number;
  c_other?: number;
  q_armored_vehicles?: number;
  q_aircraft?: number;
  q_weapons?: number;
  q_optics_nvg?: number;
  q_tactical_gear?: number;
  q_vehicles_machinery?: number;
  q_comms_electronics?: number;
  q_other?: number;
  // Historical 2006-2014 NYT Archive
  h_cost: number;
  h_cph: number | null;
  h_cpc: number | null;
  h_qty: number;
  h_items: number;
  h_rank: number | null;
  h_rankCph: number | null;
  h_topCat: EquipmentCategory | null;
  hc_armored_vehicles?: number;
  hc_aircraft?: number;
  hc_weapons?: number;
  hc_optics_nvg?: number;
  hc_tactical_gear?: number;
  hc_vehicles_machinery?: number;
  hc_comms_electronics?: number;
  hc_other?: number;
  hq_armored_vehicles?: number;
  hq_aircraft?: number;
  hq_weapons?: number;
  hq_optics_nvg?: number;
  hq_tactical_gear?: number;
  hq_vehicles_machinery?: number;
  hq_comms_electronics?: number;
  hq_other?: number;
}
