import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { DatabaseSync } from 'node:sqlite';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry, Position } from 'geojson';
import { CATEGORIES, classifyEquipment } from '../shared/categories.js';
import { classifyByNsnOrDesc, extractFscFromNsn, normalizeDemilCode } from '../shared/fsc.js';
import { STATE_BY_CODE, STATE_BY_FIPS, US_STATES } from '../shared/states.js';
import { formatCountyDisplayName, padFips, unwrapNumber, unwrapString } from '../shared/fts.js';
import {
  classifyAndCrosswalkAgency,
  extractHardwareUnits,
  normalizeAgencyPlaceKey,
  type AgencyOverride,
  type CountyLookupEntry,
  type PlaceCrosswalkMap,
} from './lib/crosswalk.js';
import { computeDataVersion, writeDataVersionModule } from './lib/data-version.js';
import { parseDlaDateToIso, readXlsxSheets, sheetToRecords } from './lib/xlsx.js';
import type {
  ActivitySummary,
  AgencyType,
  CountyGeoProperties,
  CrosswalkAudit,
  DemilCode,
  EquipmentCategory,
  HardwareHighlights,
  HistogramBucket,
  YearlyTimelinePoint,
} from '../shared/types.js';

interface RawNdjsonRow {
  Areaname?: unknown;
  desc?: unknown;
  id?: unknown;
  count?: unknown;
  qty?: unknown;
  cost?: unknown;
}

interface ParsedHistoricalItem {
  fips: string;
  desc: string;
  category: EquipmentCategory;
  qty: number;
  cost: number;
  unitCost: number;
  transferCount: number;
}

interface ParsedActiveItem {
  agencyId: number;
  stateCode: string;
  fips: string | null;
  nsn: string;
  fsc: string;
  desc: string;
  category: EquipmentCategory;
  qty: number;
  ui: string;
  unitCost: number;
  cost: number;
  demilCode: DemilCode;
  demilIc: string;
  shipDate: string | null;
  shipYear: number | null;
}

interface AgencyAggregate {
  id: number;
  stateCode: string;
  agencyName: string;
  normKey: string;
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
  latestShipDate: string | null;
  hardware: HardwareHighlights;
  catCost: Record<EquipmentCategory, number>;
  catQty: Record<EquipmentCategory, number>;
}

interface ParsedActivityRow {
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

interface UsTopoProps {
  Areaname?: string;
  count?: string | number;
  qty?: string | number;
  cost?: string | number;
  households?: string | number;
}

interface UsPopProps {
  name?: string;
  population?: number | null;
}

interface UsNamedProps {
  id?: string;
  name?: string;
}

interface Census2025Record {
  fips: string;
  name: string;
  stateName: string;
  pop2025: number;
  housingUnits2025: number | null;
}

interface CountyAggregate {
  fips: string;
  name: string;
  shortName: string;
  stateCode: string;
  stateFips: string;
  stateName: string;
  population: number | null;
  households: number | null;
  populationSource: 'census_2025' | 'legacy_2010';
  centroidLng: number | null;
  centroidLat: number | null;
  bbox: [number, number, number, number] | null;
  // Active 2026
  activeCost: number;
  activeQty: number;
  activeItems: number;
  agencyCount: number;
  activeCph: number | null;
  activeCpc: number | null;
  activeTopCat: EquipmentCategory | null;
  activeRankCost: number | null;
  activeRankCph: number | null;
  activeRankCpc: number | null;
  activeStateRankCost: number | null;
  activeStateRankCph: number | null;
  activeHardware: HardwareHighlights;
  activeCatCost: Record<EquipmentCategory, number>;
  activeCatQty: Record<EquipmentCategory, number>;
  // Historical 2006-2014
  histCost: number;
  histQty: number;
  histItems: number;
  histCph: number | null;
  histCpc: number | null;
  histTopCat: EquipmentCategory | null;
  histRankCost: number | null;
  histRankCph: number | null;
  histRankCpc: number | null;
  histStateRankCost: number | null;
  histStateRankCph: number | null;
  histHardware: HardwareHighlights;
  histCatCost: Record<EquipmentCategory, number>;
  histCatQty: Record<EquipmentCategory, number>;
}

function emptyCatRecord(): Record<EquipmentCategory, number> {
  return {
    armored_vehicles: 0,
    aircraft: 0,
    weapons: 0,
    optics_nvg: 0,
    tactical_gear: 0,
    vehicles_machinery: 0,
    comms_electronics: 0,
    other: 0,
  };
}

function emptyHardware(): HardwareHighlights {
  return { mraps: 0, aircraft: 0, firearms: 0, nightVision: 0, groundRobots: 0 };
}

function addHardware(target: HardwareHighlights, delta: HardwareHighlights): void {
  target.mraps += delta.mraps;
  target.aircraft += delta.aircraft;
  target.firearms += delta.firearms;
  target.nightVision += delta.nightVision;
  target.groundRobots += delta.groundRobots;
}

function normalizeLng(lng: number): number {
  return lng > 0 ? lng - 360 : lng;
}

function collectRings(geometry: Geometry | null | undefined): Position[][] {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return geometry.coordinates;
  if (geometry.type === 'MultiPolygon') return geometry.coordinates.flat();
  return [];
}

function computeCentroidAndBbox(
  feat: Feature<Geometry> | undefined,
): { centroid: [number, number] | null; bbox: [number, number, number, number] | null } {
  const rings = collectRings(feat?.geometry);
  if (rings.length === 0) return { centroid: null, bbox: null };

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let bestArea = -1;
  let bestCx = 0;
  let bestCy = 0;

  for (const ring of rings) {
    if (ring.length === 0) continue;
    let rMinX = Infinity;
    let rMinY = Infinity;
    let rMaxX = -Infinity;
    let rMaxY = -Infinity;
    let signedArea = 0;
    let cx = 0;
    let cy = 0;

    for (let i = 0; i < ring.length; i++) {
      const [rawX, y] = ring[i];
      const x = normalizeLng(rawX);
      if (x < rMinX) rMinX = x;
      if (x > rMaxX) rMaxX = x;
      if (y < rMinY) rMinY = y;
      if (y > rMaxY) rMaxY = y;
      if (i + 1 < ring.length) {
        const [rawX2, y2] = ring[i + 1];
        const x2 = normalizeLng(rawX2);
        const cross = x * y2 - x2 * y;
        signedArea += cross;
        cx += (x + x2) * cross;
        cy += (y + y2) * cross;
      }
    }

    if (rMinX < minX) minX = rMinX;
    if (rMinY < minY) minY = rMinY;
    if (rMaxX > maxX) maxX = rMaxX;
    if (rMaxY > maxY) maxY = rMaxY;

    const absArea = Math.abs(signedArea) * 0.5;
    if (absArea > bestArea) {
      bestArea = absArea;
      if (Math.abs(signedArea) > 1e-9) {
        bestCx = cx / (3 * signedArea);
        bestCy = cy / (3 * signedArea);
      } else {
        bestCx = (rMinX + rMaxX) / 2;
        bestCy = (rMinY + rMaxY) / 2;
      }
    }
  }

  if (!Number.isFinite(minX)) return { centroid: null, bbox: null };

  const wrapLng = (lng: number): number => {
    if (lng < -180) return lng + 360;
    if (lng > 180) return lng - 360;
    return lng;
  };

  return {
    centroid: [Number(wrapLng(bestCx).toFixed(4)), Number(bestCy.toFixed(4))],
    bbox: [
      Number(Math.max(-179.99, minX).toFixed(4)),
      Number(minY.toFixed(4)),
      Number(Math.min(-64, maxX).toFixed(4)),
      Number(maxY.toFixed(4)),
    ],
  };
}

async function readNdjsonItems(filePath: string): Promise<ParsedHistoricalItem[]> {
  const items: ParsedHistoricalItem[] = [];
  const rl = createInterface({
    input: createReadStream(filePath, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const raw = JSON.parse(trimmed) as RawNdjsonRow;
    const rawId = raw.id ?? '';
    const fips = padFips(
      typeof rawId === 'number' || typeof rawId === 'string' ? rawId : unwrapString(rawId),
    );
    const rawDesc = unwrapString(raw.desc);
    const desc = rawDesc || '(Unspecified Equipment)';
    const cost = Number(unwrapNumber(raw.cost).toFixed(2));
    const qty = Math.max(0, Math.round(unwrapNumber(raw.qty)));
    const transferCount = Math.max(1, Math.round(unwrapNumber(raw.count)));
    const category = classifyEquipment(desc);
    const unitCost = qty > 0 ? Number((cost / qty).toFixed(2)) : 0;
    items.push({ fips, desc, category, qty, cost, unitCost, transferCount });
  }

  return items;
}

function buildHistogram(
  counties: CountyAggregate[],
  pickCph: (c: CountyAggregate) => number | null,
  pickItems: (c: CountyAggregate) => number,
  pickCost: (c: CountyAggregate) => number,
): HistogramBucket[] {
  const bucketDefs: Array<{ label: string; min: number; max: number | null }> = [
    { label: 'No Gear', min: -1, max: 0 },
    { label: '$0.01–$1', min: 0.0001, max: 1 },
    { label: '$1–$10', min: 1, max: 10 },
    { label: '$10–$50', min: 10, max: 50 },
    { label: '$50–$100', min: 50, max: 100 },
    { label: '$100–$1,000', min: 100, max: 1000 },
    { label: '$1,000+', min: 1000, max: null },
  ];

  const histogram: HistogramBucket[] = bucketDefs.map((b) => ({
    label: b.label,
    min: b.min < 0 ? 0 : b.min,
    max: b.max,
    count: 0,
    totalCost: 0,
  }));

  for (const c of counties) {
    if (c.stateFips === '72') continue;
    const cost = pickCost(c);
    const items = pickItems(c);
    if (items === 0 && cost === 0) {
      histogram[0].count += 1;
      continue;
    }
    const cph = pickCph(c) ?? 0;
    if (cph < 1) {
      histogram[1].count += 1;
      histogram[1].totalCost += cost;
    } else if (cph < 10) {
      histogram[2].count += 1;
      histogram[2].totalCost += cost;
    } else if (cph < 50) {
      histogram[3].count += 1;
      histogram[3].totalCost += cost;
    } else if (cph < 100) {
      histogram[4].count += 1;
      histogram[4].totalCost += cost;
    } else if (cph < 1000) {
      histogram[5].count += 1;
      histogram[5].totalCost += cost;
    } else {
      histogram[6].count += 1;
      histogram[6].totalCost += cost;
    }
  }

  for (const b of histogram) {
    b.totalCost = Number(b.totalCost.toFixed(2));
  }
  return histogram;
}

function pickTopCategory(
  catCost: Record<EquipmentCategory, number>,
  catQty: Record<EquipmentCategory, number>,
  itemCount: number,
): EquipmentCategory | null {
  if (itemCount === 0) return null;
  let bestCat: EquipmentCategory | null = null;
  let bestCost = -1;
  let bestQty = -1;
  for (const cat of CATEGORIES) {
    const c = catCost[cat.slug];
    const q = catQty[cat.slug];
    if (c > bestCost || (c === bestCost && q > bestQty)) {
      bestCost = c;
      bestQty = q;
      bestCat = cat.slug;
    }
  }
  return bestCat;
}

export interface BuildDataOptions {
  rootDir?: string;
  inventoryPath?: string;
  activityPath?: string;
  federalPath?: string;
  asOfDate?: string;
}

export async function buildDataArtifacts(opts: BuildDataOptions | string = {}): Promise<CrosswalkAudit> {
  const options: BuildDataOptions =
    typeof opts === 'string' ? { rootDir: opts } : opts;
  const rootDir = options.rootDir ?? process.cwd();
  const asOfDate = options.asOfDate ?? '2026-09-30';
  const start = Date.now();

  const rawDir = resolve(rootDir, 'data/raw');
  const dlaDir = resolve(rawDir, 'dla');
  const refDir = resolve(rawDir, 'reference');

  const ndjsonPath = resolve(rawDir, 'id_county_item.ndjson');
  const usTopoPath = resolve(rawDir, 'us.topo.json');
  const usPopPath = resolve(rawDir, 'uspop.topo.json');
  const usNamedPath = resolve(rawDir, 'us-named.topo.json');

  const inventoryPath =
    options.inventoryPath ?? resolve(dlaDir, 'DISP_AllStatesAndTerritories_09302026.xlsx');
  const activityPath =
    options.activityPath ?? resolve(dlaDir, 'DISP_Shipments_Cancellations_07012026_09302026.xlsx');
  const federalPath =
    options.federalPath ?? resolve(dlaDir, 'DISP_Federal_Agency_Acquisitions_Q4_FY26.xlsx');

  const censusPath = resolve(refDir, 'census-2025-counties.json');
  const crosswalkPath = resolve(refDir, 'place-fips-crosswalk.json');
  const overridesPath = resolve(rootDir, 'data/overrides/agency-fips.json');

  const outSqlitePath = resolve(rootDir, 'data/1033.sqlite');
  const outTopoPath = resolve(rootDir, 'public/data/us-counties.topo.json');

  mkdirSync(dirname(outSqlitePath), { recursive: true });
  mkdirSync(dirname(outTopoPath), { recursive: true });

  // 1. Load reference geometry, demographics, and crosswalks
  const usTopo = JSON.parse(readFileSync(usTopoPath, 'utf8')) as Topology<{
    counties: GeometryCollection<UsTopoProps>;
    states: GeometryCollection;
    nation: GeometryCollection;
  }>;
  const usPop = JSON.parse(readFileSync(usPopPath, 'utf8')) as Topology<{
    counties: GeometryCollection<UsPopProps>;
  }>;
  const usNamed = JSON.parse(readFileSync(usNamedPath, 'utf8')) as Topology<{
    counties: GeometryCollection<UsNamedProps>;
  }>;

  const census2025: Record<string, Census2025Record> = existsSync(censusPath)
    ? (JSON.parse(readFileSync(censusPath, 'utf8')) as Record<string, Census2025Record>)
    : {};
  const placeCrosswalk: PlaceCrosswalkMap = existsSync(crosswalkPath)
    ? (JSON.parse(readFileSync(crosswalkPath, 'utf8')) as PlaceCrosswalkMap)
    : {};
  const overrides: Record<string, AgencyOverride> = existsSync(overridesPath)
    ? (JSON.parse(readFileSync(overridesPath, 'utf8')) as Record<string, AgencyOverride>)
    : {};

  const popByFips = new Map<string, UsPopProps>();
  for (const geom of usPop.objects.counties.geometries) {
    if (geom.id !== undefined) {
      popByFips.set(padFips(geom.id), geom.properties ?? {});
    }
  }

  const namedByFips = new Map<string, string>();
  for (const geom of usNamed.objects.counties.geometries) {
    const namedProps = geom.properties as UsNamedProps | undefined;
    const id = geom.id ?? namedProps?.id;
    const name = namedProps?.name;
    if (id !== undefined && name) {
      namedByFips.set(padFips(id), name);
    }
  }

  const countyGeoJson = feature(
    usTopo,
    usTopo.objects.counties,
  ) as unknown as FeatureCollection<Geometry, UsTopoProps>;

  // 2. Build base county shells + county lookup index
  const counties: CountyAggregate[] = [];
  const countyByFips = new Map<string, CountyAggregate>();
  const countyLookup = new Map<string, CountyLookupEntry>();

  for (let i = 0; i < usTopo.objects.counties.geometries.length; i++) {
    const geom = usTopo.objects.counties.geometries[i];
    const fips = padFips(geom.id ?? '');
    const stateFips = fips.slice(0, 2);
    const stateRef = STATE_BY_FIPS[stateFips];
    if (!stateRef) {
      throw new Error(`Unknown state FIPS "${stateFips}" for county "${fips}"`);
    }

    const popProps = popByFips.get(fips);
    const namedFallback = namedByFips.get(fips);
    const { name, shortName } = formatCountyDisplayName(
      popProps?.name,
      namedFallback,
      stateRef.code,
      fips,
    );

    const legacyPop =
      typeof popProps?.population === 'number' && Number.isFinite(popProps.population) && popProps.population > 0
        ? Math.round(popProps.population)
        : null;
    const rawProps = (geom.properties ?? {}) as UsTopoProps;
    const rawHh = unwrapNumber(rawProps.households);
    const legacyHh = rawHh > 0 ? Math.round(rawHh) : null;

    const c2025 = census2025[fips];
    const population = c2025?.pop2025 ?? legacyPop;
    const households = c2025?.housingUnits2025 ?? legacyHh;
    const populationSource: 'census_2025' | 'legacy_2010' = c2025 ? 'census_2025' : 'legacy_2010';

    const { centroid, bbox } = computeCentroidAndBbox(countyGeoJson.features[i]);

    const agg: CountyAggregate = {
      fips,
      name,
      shortName,
      stateCode: stateRef.code,
      stateFips,
      stateName: stateRef.name,
      population,
      households,
      populationSource,
      centroidLng: centroid ? centroid[0] : null,
      centroidLat: centroid ? centroid[1] : null,
      bbox,
      activeCost: 0,
      activeQty: 0,
      activeItems: 0,
      agencyCount: 0,
      activeCph: null,
      activeCpc: null,
      activeTopCat: null,
      activeRankCost: null,
      activeRankCph: null,
      activeRankCpc: null,
      activeStateRankCost: null,
      activeStateRankCph: null,
      activeHardware: emptyHardware(),
      activeCatCost: emptyCatRecord(),
      activeCatQty: emptyCatRecord(),
      histCost: 0,
      histQty: 0,
      histItems: 0,
      histCph: null,
      histCpc: null,
      histTopCat: null,
      histRankCost: null,
      histRankCph: null,
      histRankCpc: null,
      histStateRankCost: null,
      histStateRankCph: null,
      histHardware: emptyHardware(),
      histCatCost: emptyCatRecord(),
      histCatQty: emptyCatRecord(),
    };

    counties.push(agg);
    countyByFips.set(fips, agg);

    const lookupEntry: CountyLookupEntry = {
      fips,
      name,
      lat: agg.centroidLat,
      lng: agg.centroidLng,
    };
    countyLookup.set(`FIPS|${fips}`, lookupEntry);

    const baseName = name.split(',')[0].trim();
    const normBase = normalizeAgencyPlaceKey(baseName);
    const normShort = normalizeAgencyPlaceKey(shortName);
    const isCity = /\bCity$/i.test(baseName);

    if (normBase) {
      countyLookup.set(`${stateRef.code}|${normBase}`, lookupEntry);
      countyLookup.set(`${stateRef.code}|${normBase.replace(/\s+/g, '')}`, lookupEntry);
    }
    if (normShort && (!isCity || !countyLookup.has(`${stateRef.code}|${normShort}`))) {
      countyLookup.set(`${stateRef.code}|${normShort}`, lookupEntry);
      countyLookup.set(`${stateRef.code}|${normShort.replace(/\s+/g, '')}`, lookupEntry);
    }
  }

  // 3. Ingest Historical 2006-2014 NDJSON
  console.log('[build:data] Reading 2006–2014 historical NDJSON...');
  const histItems = await readNdjsonItems(ndjsonPath);
  const histCatalogAgg = new Map<
    string,
    { category: EquipmentCategory; totalCost: number; totalQty: number; countyCount: number }
  >();

  for (const item of histItems) {
    const county = countyByFips.get(item.fips);
    if (county) {
      county.histCost += item.cost;
      county.histQty += item.qty;
      county.histItems += 1;
      county.histCatCost[item.category] += item.cost;
      county.histCatQty[item.category] += item.qty;
      addHardware(county.histHardware, extractHardwareUnits(item.desc, item.qty));
    }

    const catPrev = histCatalogAgg.get(item.desc);
    if (catPrev) {
      catPrev.totalCost += item.cost;
      catPrev.totalQty += item.qty;
      catPrev.countyCount += 1;
    } else {
      histCatalogAgg.set(item.desc, {
        category: item.category,
        totalCost: item.cost,
        totalQty: item.qty,
        countyCount: 1,
      });
    }
  }

  for (const county of counties) {
    county.histCost = Number(county.histCost.toFixed(2));
    county.histTopCat = pickTopCategory(county.histCatCost, county.histCatQty, county.histItems);
    county.histCph =
      county.households && county.households > 0
        ? Number((county.histCost / county.households).toFixed(2))
        : null;
    county.histCpc =
      county.population && county.population > 0
        ? Number((county.histCost / county.population).toFixed(2))
        : null;
  }

  // 4. Ingest Sep 30, 2026 Active Controlled Inventory XLSX
  console.log('[build:data] Reading Sep 2026 DLA LESO active controlled inventory...');
  const invSheets = readXlsxSheets(readFileSync(inventoryPath));
  const agenciesByKey = new Map<string, AgencyAggregate>();
  const activeItems: ParsedActiveItem[] = [];
  const activeCatalogAgg = new Map<
    string,
    {
      category: EquipmentCategory;
      fsc: string;
      demilCode: DemilCode;
      totalCost: number;
      totalQty: number;
      counties: Set<string>;
      agencies: Set<number>;
    }
  >();
  const coordCollisionCounter = new Map<string, number>();

  const ensureAgency = (
    stateCode: string,
    rawAgencyName: string,
    isFederalSource = false,
  ): AgencyAggregate => {
    const st = stateCode.trim().toUpperCase();
    const agencyName = rawAgencyName.trim();
    const normKey = normalizeAgencyPlaceKey(agencyName);
    const mapKey = `${st}|${normKey}`;
    const existing = agenciesByKey.get(mapKey);
    if (existing) return existing;

    const cw = classifyAndCrosswalkAgency(st, agencyName, {
      placeCrosswalk,
      countyLookup,
      overrides,
      isFederalSource,
    });

    let lat = cw.lat;
    let lng = cw.lng;
    if (lat !== null && lng !== null) {
      const coordKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
      const idx = coordCollisionCounter.get(coordKey) ?? 0;
      coordCollisionCounter.set(coordKey, idx + 1);
      if (idx > 0) {
        // Gentle golden-angle spiral offset (~1–3 km) so co-located agency bubbles are distinct
        const angle = idx * 2.39996;
        const radius = 0.012 * Math.sqrt(idx);
        lat = Number((lat + Math.sin(angle) * radius * 0.72).toFixed(4));
        lng = Number((lng + Math.cos(angle) * radius).toFixed(4));
      }
    }

    const countyName = cw.fips ? (countyByFips.get(cw.fips)?.name ?? null) : null;
    const id = agenciesByKey.size + 1;
    const agg: AgencyAggregate = {
      id,
      stateCode: st,
      agencyName,
      normKey,
      agencyType: cw.agencyType,
      fips: cw.fips,
      countyName,
      lat,
      lng,
      matchMethod: cw.matchMethod,
      totalCost: 0,
      totalQty: 0,
      itemCount: 0,
      combatCost: 0,
      latestShipDate: null,
      hardware: emptyHardware(),
      catCost: emptyCatRecord(),
      catQty: emptyCatRecord(),
    };
    agenciesByKey.set(mapKey, agg);
    return agg;
  };

  for (const sheet of invSheets) {
    const { records } = sheetToRecords(sheet, 0);
    for (const r of records) {
      const st = (r['State'] ?? '').trim().toUpperCase();
      const agName = (r['Agency Name'] ?? '').trim();
      if (!st || !agName) continue;

      const nsn = (r['NSN'] ?? '').trim();
      const fsc = extractFscFromNsn(nsn);
      const desc = (r['Item Name'] ?? '').trim() || '(Unspecified Equipment)';
      const qty = Math.max(0, Math.round(Number(r['Quantity'] || 0)));
      const ui = (r['UI'] ?? 'Each').trim() || 'Each';
      const unitCost = Number(Number(r['Acquisition Value'] || 0).toFixed(2));
      const cost = Number((qty * unitCost).toFixed(2));
      const demilCode = normalizeDemilCode(r['DEMIL Code'] ?? 'A');
      const demilIc = (r['DEMIL IC'] ?? '').trim();
      const shipDate = parseDlaDateToIso(r['Ship Date'] ?? '');
      const shipYear = shipDate ? Number.parseInt(shipDate.slice(0, 4), 10) : null;
      const category = classifyByNsnOrDesc(nsn, desc);

      const agency = ensureAgency(st, agName, false);
      agency.totalCost += cost;
      agency.totalQty += qty;
      agency.itemCount += 1;
      if (demilCode === 'D' || demilCode === 'C') {
        agency.combatCost += cost;
      }
      if (shipDate && (!agency.latestShipDate || shipDate > agency.latestShipDate)) {
        agency.latestShipDate = shipDate;
      }
      agency.catCost[category] += cost;
      agency.catQty[category] += qty;
      const hw = extractHardwareUnits(desc, qty);
      addHardware(agency.hardware, hw);

      activeItems.push({
        agencyId: agency.id,
        stateCode: st,
        fips: agency.fips,
        nsn,
        fsc,
        desc,
        category,
        qty,
        ui,
        unitCost,
        cost,
        demilCode,
        demilIc,
        shipDate,
        shipYear,
      });

      if (agency.fips) {
        const county = countyByFips.get(agency.fips);
        if (county) {
          county.activeCost += cost;
          county.activeQty += qty;
          county.activeItems += 1;
          county.activeCatCost[category] += cost;
          county.activeCatQty[category] += qty;
          addHardware(county.activeHardware, hw);
        }
      }

      const catEntry = activeCatalogAgg.get(desc);
      if (catEntry) {
        catEntry.totalCost += cost;
        catEntry.totalQty += qty;
        if (agency.fips) catEntry.counties.add(agency.fips);
        catEntry.agencies.add(agency.id);
      } else {
        const countiesSet = new Set<string>();
        if (agency.fips) countiesSet.add(agency.fips);
        activeCatalogAgg.set(desc, {
          category,
          fsc,
          demilCode,
          totalCost: cost,
          totalQty: qty,
          counties: countiesSet,
          agencies: new Set([agency.id]),
        });
      }
    }
  }

  // Track Federal Q4 FY26 acquisitions
  let federalCount = 0;
  let federalCost = 0;
  if (existsSync(federalPath)) {
    const fedSheets = readXlsxSheets(readFileSync(federalPath));
    for (const sh of fedSheets) {
      const { records } = sheetToRecords(sh, 0);
      for (const r of records) {
        const st = (r['State'] ?? '').trim().toUpperCase();
        const agName = (r['Agency Name'] ?? '').trim();
        if (!st || !agName) continue;

        const nsn = (r['NSN'] ?? '').trim();
        const fsc = extractFscFromNsn(nsn);
        const desc = (r['Item Name'] ?? '').trim() || '(Unspecified Equipment)';
        const qty = Math.max(0, Math.round(Number(r['Quantity'] || 0)));
        const ui = (r['UI'] ?? 'Each').trim() || 'Each';
        const unitCost = Number(Number(r['Acquisition Value'] || 0).toFixed(2));
        const cost = Number((qty * unitCost).toFixed(2));
        const demilCode = normalizeDemilCode(r['DEMIL Code'] ?? 'A');
        const demilIc = (r['DEMIL IC'] ?? '').trim();
        const shipDate = parseDlaDateToIso(r['Ship Date'] ?? '');
        const shipYear = shipDate ? Number.parseInt(shipDate.slice(0, 4), 10) : null;
        const category = classifyByNsnOrDesc(nsn, desc);

        federalCount += 1;
        federalCost += cost;

        const agency = ensureAgency(st, agName, true);
        agency.totalCost += cost;
        agency.totalQty += qty;
        agency.itemCount += 1;
        if (demilCode === 'D' || demilCode === 'C') {
          agency.combatCost += cost;
        }
        if (shipDate && (!agency.latestShipDate || shipDate > agency.latestShipDate)) {
          agency.latestShipDate = shipDate;
        }
        agency.catCost[category] += cost;
        agency.catQty[category] += qty;
        addHardware(agency.hardware, extractHardwareUnits(desc, qty));

        activeItems.push({
          agencyId: agency.id,
          stateCode: st,
          fips: null,
          nsn,
          fsc,
          desc,
          category,
          qty,
          ui,
          unitCost,
          cost,
          demilCode,
          demilIc,
          shipDate,
          shipYear,
        });
      }
    }
  }

  // Finalize agency counts on counties
  for (const ag of agenciesByKey.values()) {
    ag.totalCost = Number(ag.totalCost.toFixed(2));
    ag.combatCost = Number(ag.combatCost.toFixed(2));
    if (ag.fips) {
      const c = countyByFips.get(ag.fips);
      if (c) c.agencyCount += 1;
    }
  }

  for (const county of counties) {
    county.activeCost = Number(county.activeCost.toFixed(2));
    county.activeTopCat = pickTopCategory(
      county.activeCatCost,
      county.activeCatQty,
      county.activeItems,
    );
    county.activeCph =
      county.households && county.households > 0
        ? Number((county.activeCost / county.households).toFixed(2))
        : null;
    county.activeCpc =
      county.population && county.population > 0
        ? Number((county.activeCost / county.population).toFixed(2))
        : null;
  }

  // 5. Compute national and state ranks for BOTH lenses
  const assignRanks = (
    list: CountyAggregate[],
    pickItems: (c: CountyAggregate) => number,
    pickCost: (c: CountyAggregate) => number,
    pickQty: (c: CountyAggregate) => number,
    pickCph: (c: CountyAggregate) => number | null,
    pickCpc: (c: CountyAggregate) => number | null,
    setRankCost: (c: CountyAggregate, r: number) => void,
    setRankCph: (c: CountyAggregate, r: number) => void,
    setRankCpc: (c: CountyAggregate, r: number) => void,
    setStateRankCost: (c: CountyAggregate, r: number) => void,
    setStateRankCph: (c: CountyAggregate, r: number) => void,
  ) => {
    const part = list.filter((c) => pickItems(c) > 0 || pickCost(c) > 0);
    [...part]
      .sort((a, b) => pickCost(b) - pickCost(a) || pickQty(b) - pickQty(a) || a.fips.localeCompare(b.fips))
      .forEach((c, i) => setRankCost(c, i + 1));

    [...part]
      .filter((c) => pickCph(c) !== null)
      .sort((a, b) => (pickCph(b) ?? 0) - (pickCph(a) ?? 0) || pickCost(b) - pickCost(a))
      .forEach((c, i) => setRankCph(c, i + 1));

    [...part]
      .filter((c) => pickCpc(c) !== null)
      .sort((a, b) => (pickCpc(b) ?? 0) - (pickCpc(a) ?? 0) || pickCost(b) - pickCost(a))
      .forEach((c, i) => setRankCpc(c, i + 1));

    const bySt = new Map<string, CountyAggregate[]>();
    for (const c of part) {
      const arr = bySt.get(c.stateFips) ?? [];
      arr.push(c);
      bySt.set(c.stateFips, arr);
    }
    for (const arr of bySt.values()) {
      [...arr]
        .sort((a, b) => pickCost(b) - pickCost(a) || pickQty(b) - pickQty(a))
        .forEach((c, i) => setStateRankCost(c, i + 1));
      [...arr]
        .filter((c) => pickCph(c) !== null)
        .sort((a, b) => (pickCph(b) ?? 0) - (pickCph(a) ?? 0))
        .forEach((c, i) => setStateRankCph(c, i + 1));
    }
  };

  assignRanks(
    counties,
    (c) => c.activeItems,
    (c) => c.activeCost,
    (c) => c.activeQty,
    (c) => c.activeCph,
    (c) => c.activeCpc,
    (c, r) => { c.activeRankCost = r; },
    (c, r) => { c.activeRankCph = r; },
    (c, r) => { c.activeRankCpc = r; },
    (c, r) => { c.activeStateRankCost = r; },
    (c, r) => { c.activeStateRankCph = r; },
  );

  assignRanks(
    counties,
    (c) => c.histItems,
    (c) => c.histCost,
    (c) => c.histQty,
    (c) => c.histCph,
    (c) => c.histCpc,
    (c, r) => { c.histRankCost = r; },
    (c, r) => { c.histRankCph = r; },
    (c, r) => { c.histRankCpc = r; },
    (c, r) => { c.histStateRankCost = r; },
    (c, r) => { c.histStateRankCph = r; },
  );

  // 6. Ingest Q4 FY26 Shipments & Cancellations XLSX
  console.log('[build:data] Reading Q4 FY26 Shipments & Cancellations...');
  const actSheets = readXlsxSheets(readFileSync(activityPath));
  const activityRows: ParsedActivityRow[] = [];
  const cancelReasons = new Map<string, number>();

  for (const sh of actSheets) {
    const isCancel = /CANCEL/i.test(sh.name);
    const kind: 'shipment' | 'cancellation' = isCancel ? 'cancellation' : 'shipment';
    const { records } = sheetToRecords(sh, 0);

    for (const r of records) {
      const st = (r['STATE'] ?? '').trim().toUpperCase();
      const rawStation = (r['STATION_NAME'] ?? '').trim();
      if (!st || !rawStation) continue;

      const cleanStation = rawStation.replace(/\s*\([A-Z0-9]{4,8}\)\s*$/, '').trim();
      const normStation = normalizeAgencyPlaceKey(cleanStation);
      const matchedAgency = agenciesByKey.get(`${st}|${normStation}`) ?? null;
      let fips: string | null = matchedAgency?.fips ?? null;
      if (!matchedAgency) {
        const cw = classifyAndCrosswalkAgency(st, cleanStation, {
          placeCrosswalk,
          countyLookup,
          overrides,
        });
        fips = cw.fips;
      }

      const fsc = (r['FSC'] ?? '').trim();
      const niinRaw = (r['NIIN'] ?? '').trim();
      const niinDigits = niinRaw.replace(/\D/g, '');
      const niin =
        niinDigits.length === 9
          ? `${niinDigits.slice(0, 2)}-${niinDigits.slice(2, 5)}-${niinDigits.slice(5)}`
          : niinRaw;
      const nsn = fsc && niin ? `${fsc}-${niin}` : fsc;
      const itemName = (r['ITEM_NAME'] ?? '').trim() || '(Unspecified Equipment)';
      const category = classifyByNsnOrDesc(nsn, itemName);
      const ui = (r['UI'] ?? 'EA').trim() || 'EA';
      const qty = Math.max(0, Math.round(Number(r['QUANTITY'] || 0)));
      const unitCost = Number(Number(r['ACQUISITION_VALUE'] || 0).toFixed(2));
      const totalCost = Number((qty * unitCost).toFixed(2));
      const eventDate = parseDlaDateToIso(
        (isCancel ? r['DATE_LAST_UPDATED'] : r['DATE_SHIPPED']) ?? '',
      );
      const cancelledBy = isCancel ? ((r['CANCELLED_BY'] ?? '').trim() || null) : null;
      const reasonRaw = isCancel ? (r['REASON_CANCELLED'] ?? '').trim() : '';
      const reasonCancelled = reasonRaw ? reasonRaw.replace(/\s+/g, ' ').trim() : null;
      const justification = (r['JUSTIFICATION'] ?? '').replace(/\s+/g, ' ').trim();

      if (reasonCancelled) {
        const shortReason = reasonCancelled.includes('Reason for Rejection:')
          ? reasonCancelled.replace(/^.*Reason for Rejection:\s*/i, 'Rejection: ')
          : reasonCancelled;
        cancelReasons.set(shortReason, (cancelReasons.get(shortReason) ?? 0) + 1);
      }

      activityRows.push({
        kind,
        stateCode: st,
        stationName: cleanStation,
        agencyId: matchedAgency?.id ?? null,
        fips,
        countyName: fips ? (countyByFips.get(fips)?.name ?? null) : null,
        requisitionId: (r['REQUISITION_ID'] ?? '').trim(),
        fsc,
        niin,
        nsn,
        itemName,
        category,
        ui,
        qty,
        unitCost,
        totalCost,
        eventDate,
        cancelledBy,
        reasonCancelled,
        justification,
      });
    }
  }

  // 7. Write enriched dual-lens TopoJSON
  for (let i = 0; i < usTopo.objects.counties.geometries.length; i++) {
    const geom = usTopo.objects.counties.geometries[i];
    const fips = padFips(geom.id ?? '');
    const c = countyByFips.get(fips)!;

    const props: CountyGeoProperties = {
      fips: c.fips,
      name: c.name,
      shortName: c.shortName,
      state: c.stateCode,
      stateFips: c.stateFips,
      stateName: c.stateName,
      pop: c.population,
      hh: c.households,
      cost: c.activeCost,
      cph: c.activeCph,
      cpc: c.activeCpc,
      qty: c.activeQty,
      items: c.activeItems,
      agencies: c.agencyCount,
      rank: c.activeRankCost,
      rankCph: c.activeRankCph,
      topCat: c.activeTopCat,
      h_cost: c.histCost,
      h_cph: c.histCph,
      h_cpc: c.histCpc,
      h_qty: c.histQty,
      h_items: c.histItems,
      h_rank: c.histRankCost,
      h_rankCph: c.histRankCph,
      h_topCat: c.histTopCat,
    };

    for (const cat of CATEGORIES) {
      const ac = Number(c.activeCatCost[cat.slug].toFixed(2));
      const aq = c.activeCatQty[cat.slug];
      if (ac > 0) props[`c_${cat.slug}` as keyof CountyGeoProperties] = ac as never;
      if (aq > 0) props[`q_${cat.slug}` as keyof CountyGeoProperties] = aq as never;

      const hc = Number(c.histCatCost[cat.slug].toFixed(2));
      const hq = c.histCatQty[cat.slug];
      if (hc > 0) props[`hc_${cat.slug}` as keyof CountyGeoProperties] = hc as never;
      if (hq > 0) props[`hq_${cat.slug}` as keyof CountyGeoProperties] = hq as never;
    }

    (geom as unknown as { id: string; properties: CountyGeoProperties }).id = c.fips;
    (geom as unknown as { properties: CountyGeoProperties }).properties = props;
  }

  writeFileSync(outTopoPath, JSON.stringify(usTopo));
  console.log(`[build:data] Wrote dual-lens enriched TopoJSON -> ${outTopoPath}`);

  // 8. Compute crosswalk audit & national summaries
  const agencies = Array.from(agenciesByKey.values());
  let localAgencies = 0;
  let localMatched = 0;
  let statewideCount = 0;
  let statewideCost = 0;
  let unmatchedCount = 0;
  let unmatchedCost = 0;
  let fedAgencyCount = 0;
  let fedAgencyCost = 0;

  for (const ag of agencies) {
    if (ag.agencyType === 'statewide') {
      statewideCount += 1;
      statewideCost += ag.totalCost;
    } else if (ag.agencyType === 'federal') {
      fedAgencyCount += 1;
      fedAgencyCost += ag.totalCost;
    } else if (ag.agencyType !== 'territory') {
      localAgencies += 1;
      if (ag.fips) {
        localMatched += 1;
      } else {
        unmatchedCount += 1;
        unmatchedCost += ag.totalCost;
      }
    }
  }

  const crosswalkAudit: CrosswalkAudit = {
    totalAgencies: agencies.length,
    localAgencies,
    localMatched,
    localMatchRate: localAgencies > 0 ? Number(((localMatched / localAgencies) * 100).toFixed(2)) : 0,
    statewideCount,
    statewideCost: Number(statewideCost.toFixed(2)),
    federalCount: fedAgencyCount,
    federalCost: Number(fedAgencyCost.toFixed(2)),
    unmatchedCount,
    unmatchedCost: Number(unmatchedCost.toFixed(2)),
  };

  // Automated county-consistency check: fail the build if an agency explicitly mentions a county
  // in its state (County/Co/Cty/CSO/Parish/Sheriff) but maps to a different county FIPS.
  const COUNTY_CHECK_ALLOWLIST = new Set<string>([
    'MD|BALTIMORE CITY SHERIFFS OFFICE',
    'VA|FAIRFAX CITY SHERIFFS OFFICE',
    'VA|ROANOKE CITY SHERIFFS OFFICE',
    'VA|FRANKLIN CITY SHERIFFS OFFICE',
  ]);
  const countyMismatchErrors: string[] = [];
  for (const ag of agencies) {
    if (!ag.fips) continue;
    const normName = ag.agencyName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/\s*['’`]\s*/g, '')
      .replace(/\./g, '')
      .replace(/[-/_]/g, ' ')
      .replace(/\bCTY\b/g, 'COUNTY')
      .replace(/\bCNTY\b/g, 'COUNTY')
      .replace(/\bCO\b/g, 'COUNTY')
      .replace(/\bPAR\b/g, 'PARISH')
      .replace(/\s+/g, ' ')
      .trim();
    if (COUNTY_CHECK_ALLOWLIST.has(`${ag.stateCode}|${normName}`)) continue;
    if (!/\b(COUNTY|PARISH|CSO|SHERIFF|SHERIFFS)\b/.test(normName)) continue;

    let namedCounty: CountyLookupEntry | undefined;
    const m = /\b([A-Z]+(?:\s+[A-Z]+)?)\s+(?:COUNTY|PARISH)\b/.exec(normName);
    if (m) {
      const candidate = m[1].replace(/^(CITY|TOWN|VILLAGE|THE)\s+/, '').trim();
      namedCounty = countyLookup.get(`${ag.stateCode}|${candidate}`);
    } else {
      const csoMatch = /^([A-Z]+(?:\s+[A-Z]+)?)\s+(?:CSO|SHERIFF|SHERIFFS)\b/.exec(normName);
      if (csoMatch) {
        namedCounty = countyLookup.get(`${ag.stateCode}|${csoMatch[1].trim()}`);
      }
    }
    if (namedCounty && namedCounty.fips !== ag.fips) {
      const actualName = countyLookup.get(`FIPS|${ag.fips}`)?.name ?? ag.fips;
      countyMismatchErrors.push(
        `  - ${ag.stateCode}|${ag.agencyName}: mapped to ${actualName} (${ag.fips}), expected ${namedCounty.name} (${namedCounty.fips})`,
      );
    }
  }
  if (countyMismatchErrors.length > 0) {
    throw new Error(
      `[build:data] County consistency check failed for ${countyMismatchErrors.length} agencies:\n${countyMismatchErrors.join('\n')}`,
    );
  }

  // Compute yearly ship-date timeline (1990-2026)
  const timelineMap = new Map<number, YearlyTimelinePoint>();
  const activeHardwareTotal = emptyHardware();
  for (const item of activeItems) {
    addHardware(activeHardwareTotal, extractHardwareUnits(item.desc, item.qty));
    if (item.shipYear && item.shipYear >= 1990 && item.shipYear <= 2030) {
      let tp = timelineMap.get(item.shipYear);
      if (!tp) {
        tp = {
          year: item.shipYear,
          totalCost: 0,
          totalQty: 0,
          itemRows: 0,
          combatCost: 0,
          combatQty: 0,
        };
        timelineMap.set(item.shipYear, tp);
      }
      tp.totalCost += item.cost;
      tp.totalQty += item.qty;
      tp.itemRows += 1;
      if (item.demilCode === 'D' || item.demilCode === 'C') {
        tp.combatCost += item.cost;
        tp.combatQty += item.qty;
      }
    }
  }
  const timeline = Array.from(timelineMap.values())
    .map((t) => ({
      ...t,
      totalCost: Number(t.totalCost.toFixed(2)),
      combatCost: Number(t.combatCost.toFixed(2)),
    }))
    .sort((a, b) => a.year - b.year);

  // Activity summary
  const shipRows = activityRows.filter((r) => r.kind === 'shipment');
  const cancelRows = activityRows.filter((r) => r.kind === 'cancellation');
  const activitySummary: ActivitySummary = {
    period: '2026-07-01 to 2026-09-30',
    shipmentCount: shipRows.length,
    shipmentCost: Number(shipRows.reduce((s, r) => s + r.totalCost, 0).toFixed(2)),
    shipmentQty: shipRows.reduce((s, r) => s + r.qty, 0),
    cancellationCount: cancelRows.length,
    cancellationCost: Number(cancelRows.reduce((s, r) => s + r.totalCost, 0).toFixed(2)),
    cancellationQty: cancelRows.reduce((s, r) => s + r.qty, 0),
    federalCount,
    federalCost: Number(federalCost.toFixed(2)),
    topCancellationReasons: Array.from(cancelReasons.entries())
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
  };

  // Medians & histograms
  const activePart = counties.filter((c) => c.activeItems > 0 || c.activeCost > 0);
  const activeCphs = activePart
    .map((c) => c.activeCph)
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);
  const medianCphActive = activeCphs.length > 0 ? activeCphs[Math.floor(activeCphs.length / 2)] : 0;

  const histPart = counties.filter((c) => c.histItems > 0 || c.histCost > 0);
  const histCphs = histPart
    .map((c) => c.histCph)
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);
  const medianCphHist = histCphs.length > 0 ? histCphs[Math.floor(histCphs.length / 2)] : 0;

  const histHistogram = buildHistogram(
    counties,
    (c) => c.histCph,
    (c) => c.histItems,
    (c) => c.histCost,
  );
  const activeHistogram = buildHistogram(
    counties,
    (c) => c.activeCph,
    (c) => c.activeItems,
    (c) => c.activeCost,
  );

  // 9. Build SQLite Database
  rmSync(outSqlitePath, { force: true });
  rmSync(`${outSqlitePath}-wal`, { force: true });
  rmSync(`${outSqlitePath}-shm`, { force: true });

  const db = new DatabaseSync(outSqlitePath);
  db.exec(`
    PRAGMA journal_mode = DELETE;
    PRAGMA synchronous = OFF;
    PRAGMA temp_store = MEMORY;

    CREATE TABLE metadata (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE states (
      state_fips TEXT PRIMARY KEY,
      state_code TEXT NOT NULL UNIQUE,
      state_name TEXT NOT NULL,
      has_county_polygons INTEGER NOT NULL,
      total_counties INTEGER NOT NULL,
      participating_counties INTEGER NOT NULL,
      hist_participating_counties INTEGER NOT NULL,
      population INTEGER,
      households INTEGER,
      total_cost REAL NOT NULL,
      local_county_cost REAL NOT NULL,
      statewide_cost REAL NOT NULL,
      federal_cost REAL NOT NULL,
      agency_count INTEGER NOT NULL,
      total_qty INTEGER NOT NULL,
      item_rows INTEGER NOT NULL,
      avg_cph REAL,
      avg_cpc REAL,
      top_category TEXT,
      top_county_fips TEXT,
      top_county_name TEXT,
      top_county_cost REAL,
      hist_total_cost REAL NOT NULL,
      hist_total_qty INTEGER NOT NULL,
      hist_item_rows INTEGER NOT NULL,
      hist_avg_cph REAL,
      hist_avg_cpc REAL,
      hist_top_category TEXT,
      hist_top_county_fips TEXT,
      hist_top_county_name TEXT,
      hist_top_county_cost REAL,
      bbox_json TEXT NOT NULL
    );

    CREATE TABLE counties (
      fips TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      state_code TEXT NOT NULL,
      state_fips TEXT NOT NULL,
      state_name TEXT NOT NULL,
      population INTEGER,
      households INTEGER,
      population_source TEXT NOT NULL,
      agency_count INTEGER NOT NULL DEFAULT 0,
      total_cost REAL NOT NULL,
      total_qty INTEGER NOT NULL,
      item_count INTEGER NOT NULL,
      cost_per_household REAL,
      cost_per_capita REAL,
      top_category TEXT,
      rank_cost INTEGER,
      rank_cph INTEGER,
      rank_cpc INTEGER,
      state_rank_cost INTEGER,
      state_rank_cph INTEGER,
      mrap_count INTEGER NOT NULL DEFAULT 0,
      aircraft_count INTEGER NOT NULL DEFAULT 0,
      firearms_count INTEGER NOT NULL DEFAULT 0,
      nvg_count INTEGER NOT NULL DEFAULT 0,
      robot_count INTEGER NOT NULL DEFAULT 0,
      hist_total_cost REAL NOT NULL,
      hist_total_qty INTEGER NOT NULL,
      hist_item_count INTEGER NOT NULL,
      hist_cost_per_household REAL,
      hist_cost_per_capita REAL,
      hist_top_category TEXT,
      hist_rank_cost INTEGER,
      hist_rank_cph INTEGER,
      hist_rank_cpc INTEGER,
      hist_state_rank_cost INTEGER,
      hist_state_rank_cph INTEGER,
      hist_mrap_count INTEGER NOT NULL DEFAULT 0,
      hist_aircraft_count INTEGER NOT NULL DEFAULT 0,
      hist_firearms_count INTEGER NOT NULL DEFAULT 0,
      hist_nvg_count INTEGER NOT NULL DEFAULT 0,
      hist_robot_count INTEGER NOT NULL DEFAULT 0,
      centroid_lng REAL,
      centroid_lat REAL,
      bbox_json TEXT,
      c_armored_vehicles REAL NOT NULL DEFAULT 0,
      c_aircraft REAL NOT NULL DEFAULT 0,
      c_weapons REAL NOT NULL DEFAULT 0,
      c_optics_nvg REAL NOT NULL DEFAULT 0,
      c_tactical_gear REAL NOT NULL DEFAULT 0,
      c_vehicles_machinery REAL NOT NULL DEFAULT 0,
      c_comms_electronics REAL NOT NULL DEFAULT 0,
      c_other REAL NOT NULL DEFAULT 0,
      q_armored_vehicles INTEGER NOT NULL DEFAULT 0,
      q_aircraft INTEGER NOT NULL DEFAULT 0,
      q_weapons INTEGER NOT NULL DEFAULT 0,
      q_optics_nvg INTEGER NOT NULL DEFAULT 0,
      q_tactical_gear INTEGER NOT NULL DEFAULT 0,
      q_vehicles_machinery INTEGER NOT NULL DEFAULT 0,
      q_comms_electronics INTEGER NOT NULL DEFAULT 0,
      q_other INTEGER NOT NULL DEFAULT 0,
      hc_armored_vehicles REAL NOT NULL DEFAULT 0,
      hc_aircraft REAL NOT NULL DEFAULT 0,
      hc_weapons REAL NOT NULL DEFAULT 0,
      hc_optics_nvg REAL NOT NULL DEFAULT 0,
      hc_tactical_gear REAL NOT NULL DEFAULT 0,
      hc_vehicles_machinery REAL NOT NULL DEFAULT 0,
      hc_comms_electronics REAL NOT NULL DEFAULT 0,
      hc_other REAL NOT NULL DEFAULT 0,
      hq_armored_vehicles INTEGER NOT NULL DEFAULT 0,
      hq_aircraft INTEGER NOT NULL DEFAULT 0,
      hq_weapons INTEGER NOT NULL DEFAULT 0,
      hq_optics_nvg INTEGER NOT NULL DEFAULT 0,
      hq_tactical_gear INTEGER NOT NULL DEFAULT 0,
      hq_vehicles_machinery INTEGER NOT NULL DEFAULT 0,
      hq_comms_electronics INTEGER NOT NULL DEFAULT 0,
      hq_other INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE agencies (
      id INTEGER PRIMARY KEY,
      state_code TEXT NOT NULL,
      agency_name TEXT NOT NULL,
      agency_type TEXT NOT NULL,
      fips TEXT,
      county_name TEXT,
      lat REAL,
      lng REAL,
      match_method TEXT NOT NULL,
      total_cost REAL NOT NULL,
      total_qty INTEGER NOT NULL,
      item_count INTEGER NOT NULL,
      combat_cost REAL NOT NULL,
      top_category TEXT,
      latest_ship_date TEXT,
      mrap_count INTEGER NOT NULL DEFAULT 0,
      aircraft_count INTEGER NOT NULL DEFAULT 0,
      firearms_count INTEGER NOT NULL DEFAULT 0,
      nvg_count INTEGER NOT NULL DEFAULT 0,
      robot_count INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE active_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agency_id INTEGER NOT NULL,
      state_code TEXT NOT NULL,
      fips TEXT,
      nsn TEXT NOT NULL,
      fsc TEXT NOT NULL,
      desc TEXT NOT NULL,
      category TEXT NOT NULL,
      qty INTEGER NOT NULL,
      ui TEXT NOT NULL,
      unit_cost REAL NOT NULL,
      cost REAL NOT NULL,
      demil_code TEXT NOT NULL,
      demil_ic TEXT NOT NULL,
      ship_date TEXT,
      ship_year INTEGER
    );

    CREATE TABLE active_equipment_catalog (
      desc TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      fsc TEXT NOT NULL,
      demil_code TEXT NOT NULL,
      total_cost REAL NOT NULL,
      total_qty INTEGER NOT NULL,
      county_count INTEGER NOT NULL,
      agency_count INTEGER NOT NULL,
      unit_cost REAL NOT NULL
    );

    CREATE TABLE quarterly_activity (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL,
      state_code TEXT NOT NULL,
      station_name TEXT NOT NULL,
      agency_id INTEGER,
      fips TEXT,
      county_name TEXT,
      requisition_id TEXT NOT NULL,
      fsc TEXT NOT NULL,
      niin TEXT NOT NULL,
      nsn TEXT NOT NULL,
      item_name TEXT NOT NULL,
      category TEXT NOT NULL,
      ui TEXT NOT NULL,
      qty INTEGER NOT NULL,
      unit_cost REAL NOT NULL,
      total_cost REAL NOT NULL,
      event_date TEXT,
      cancelled_by TEXT,
      reason_cancelled TEXT,
      justification TEXT NOT NULL
    );

    CREATE TABLE timeline_yearly (
      year INTEGER PRIMARY KEY,
      total_cost REAL NOT NULL,
      total_qty INTEGER NOT NULL,
      item_rows INTEGER NOT NULL,
      combat_cost REAL NOT NULL,
      combat_qty INTEGER NOT NULL
    );

    CREATE TABLE items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fips TEXT NOT NULL,
      desc TEXT NOT NULL,
      category TEXT NOT NULL,
      qty INTEGER NOT NULL,
      cost REAL NOT NULL,
      unit_cost REAL NOT NULL,
      transfer_count INTEGER NOT NULL
    );

    CREATE TABLE equipment_catalog (
      desc TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      total_cost REAL NOT NULL,
      total_qty INTEGER NOT NULL,
      county_count INTEGER NOT NULL,
      unit_cost REAL NOT NULL
    );

    CREATE VIRTUAL TABLE counties_fts USING fts5(
      fips UNINDEXED,
      name,
      state_name,
      state_code,
      tokenize='unicode61'
    );

    CREATE VIRTUAL TABLE agencies_fts USING fts5(
      agency_name,
      state_code,
      county_name,
      agency_type UNINDEXED,
      tokenize='unicode61'
    );

    CREATE VIRTUAL TABLE active_equipment_fts USING fts5(
      desc,
      category UNINDEXED,
      tokenize='unicode61'
    );

    CREATE VIRTUAL TABLE equipment_fts USING fts5(
      desc,
      category UNINDEXED,
      tokenize='unicode61'
    );

    CREATE VIRTUAL TABLE activity_fts USING fts5(
      item_name,
      station_name,
      justification,
      reason_cancelled,
      tokenize='unicode61'
    );
  `);

  db.exec('BEGIN TRANSACTION;');

  // Insert counties
  const insertCounty = db.prepare(`
    INSERT INTO counties (
      fips, name, short_name, state_code, state_fips, state_name,
      population, households, population_source, agency_count,
      total_cost, total_qty, item_count, cost_per_household, cost_per_capita, top_category,
      rank_cost, rank_cph, rank_cpc, state_rank_cost, state_rank_cph,
      mrap_count, aircraft_count, firearms_count, nvg_count, robot_count,
      hist_total_cost, hist_total_qty, hist_item_count, hist_cost_per_household, hist_cost_per_capita, hist_top_category,
      hist_rank_cost, hist_rank_cph, hist_rank_cpc, hist_state_rank_cost, hist_state_rank_cph,
      hist_mrap_count, hist_aircraft_count, hist_firearms_count, hist_nvg_count, hist_robot_count,
      centroid_lng, centroid_lat, bbox_json,
      c_armored_vehicles, c_aircraft, c_weapons, c_optics_nvg, c_tactical_gear, c_vehicles_machinery, c_comms_electronics, c_other,
      q_armored_vehicles, q_aircraft, q_weapons, q_optics_nvg, q_tactical_gear, q_vehicles_machinery, q_comms_electronics, q_other,
      hc_armored_vehicles, hc_aircraft, hc_weapons, hc_optics_nvg, hc_tactical_gear, hc_vehicles_machinery, hc_comms_electronics, hc_other,
      hq_armored_vehicles, hq_aircraft, hq_weapons, hq_optics_nvg, hq_tactical_gear, hq_vehicles_machinery, hq_comms_electronics, hq_other
    ) VALUES (${new Array(77).fill('?').join(', ')})
  `);
  const insertCountyFts = db.prepare(
    'INSERT INTO counties_fts (fips, name, state_name, state_code) VALUES (?, ?, ?, ?)',
  );

  for (const c of counties) {
    insertCounty.run(
      c.fips, c.name, c.shortName, c.stateCode, c.stateFips, c.stateName,
      c.population, c.households, c.populationSource, c.agencyCount,
      c.activeCost, c.activeQty, c.activeItems, c.activeCph, c.activeCpc, c.activeTopCat,
      c.activeRankCost, c.activeRankCph, c.activeRankCpc, c.activeStateRankCost, c.activeStateRankCph,
      c.activeHardware.mraps, c.activeHardware.aircraft, c.activeHardware.firearms, c.activeHardware.nightVision, c.activeHardware.groundRobots,
      c.histCost, c.histQty, c.histItems, c.histCph, c.histCpc, c.histTopCat,
      c.histRankCost, c.histRankCph, c.histRankCpc, c.histStateRankCost, c.histStateRankCph,
      c.histHardware.mraps, c.histHardware.aircraft, c.histHardware.firearms, c.histHardware.nightVision, c.histHardware.groundRobots,
      c.centroidLng, c.centroidLat, c.bbox ? JSON.stringify(c.bbox) : null,
      Number(c.activeCatCost.armored_vehicles.toFixed(2)),
      Number(c.activeCatCost.aircraft.toFixed(2)),
      Number(c.activeCatCost.weapons.toFixed(2)),
      Number(c.activeCatCost.optics_nvg.toFixed(2)),
      Number(c.activeCatCost.tactical_gear.toFixed(2)),
      Number(c.activeCatCost.vehicles_machinery.toFixed(2)),
      Number(c.activeCatCost.comms_electronics.toFixed(2)),
      Number(c.activeCatCost.other.toFixed(2)),
      c.activeCatQty.armored_vehicles, c.activeCatQty.aircraft, c.activeCatQty.weapons, c.activeCatQty.optics_nvg,
      c.activeCatQty.tactical_gear, c.activeCatQty.vehicles_machinery, c.activeCatQty.comms_electronics, c.activeCatQty.other,
      Number(c.histCatCost.armored_vehicles.toFixed(2)),
      Number(c.histCatCost.aircraft.toFixed(2)),
      Number(c.histCatCost.weapons.toFixed(2)),
      Number(c.histCatCost.optics_nvg.toFixed(2)),
      Number(c.histCatCost.tactical_gear.toFixed(2)),
      Number(c.histCatCost.vehicles_machinery.toFixed(2)),
      Number(c.histCatCost.comms_electronics.toFixed(2)),
      Number(c.histCatCost.other.toFixed(2)),
      c.histCatQty.armored_vehicles, c.histCatQty.aircraft, c.histCatQty.weapons, c.histCatQty.optics_nvg,
      c.histCatQty.tactical_gear, c.histCatQty.vehicles_machinery, c.histCatQty.comms_electronics, c.histCatQty.other,
    );
    insertCountyFts.run(c.fips, c.name, c.stateName, c.stateCode);
  }

  // Insert states (all 55 jurisdictions)
  const insertState = db.prepare(`
    INSERT INTO states (
      state_fips, state_code, state_name, has_county_polygons,
      total_counties, participating_counties, hist_participating_counties,
      population, households,
      total_cost, local_county_cost, statewide_cost, federal_cost,
      agency_count, total_qty, item_rows, avg_cph, avg_cpc,
      top_category, top_county_fips, top_county_name, top_county_cost,
      hist_total_cost, hist_total_qty, hist_item_rows, hist_avg_cph, hist_avg_cpc,
      hist_top_category, hist_top_county_fips, hist_top_county_name, hist_top_county_cost,
      bbox_json
    ) VALUES (${new Array(32).fill('?').join(', ')})
  `);

  const countiesByState = new Map<string, CountyAggregate[]>();
  for (const c of counties) {
    const arr = countiesByState.get(c.stateCode) ?? [];
    arr.push(c);
    countiesByState.set(c.stateCode, arr);
  }

  const agenciesByState = new Map<string, AgencyAggregate[]>();
  for (const ag of agencies) {
    const arr = agenciesByState.get(ag.stateCode) ?? [];
    arr.push(ag);
    agenciesByState.set(ag.stateCode, arr);
  }

  for (const ref of US_STATES) {
    const cList = countiesByState.get(ref.code) ?? [];
    const agList = agenciesByState.get(ref.code) ?? [];

    const totalCounties = cList.length;
    const actPart = cList.filter((c) => c.activeItems > 0 || c.activeCost > 0);
    const histPart = cList.filter((c) => c.histItems > 0 || c.histCost > 0);

    let pop = 0;
    let hasPop = false;
    let hh = 0;
    let hasHh = false;

    let localCountyCost = 0;
    let histCost = 0;
    let histQty = 0;
    let histRows = 0;
    const histCatCost = emptyCatRecord();
    const histCatQty = emptyCatRecord();

    for (const c of cList) {
      if (c.population !== null) { pop += c.population; hasPop = true; }
      if (c.households !== null) { hh += c.households; hasHh = true; }
      localCountyCost += c.activeCost;
      histCost += c.histCost;
      histQty += c.histQty;
      histRows += c.histItems;
      for (const cat of CATEGORIES) {
        histCatCost[cat.slug] += c.histCatCost[cat.slug];
        histCatQty[cat.slug] += c.histCatQty[cat.slug];
      }
    }

    let stateTotalCost = 0;
    let statewideCostSt = 0;
    let fedCostSt = 0;
    let stateQty = 0;
    let stateRows = 0;
    const actCatCost = emptyCatRecord();
    const actCatQty = emptyCatRecord();

    for (const ag of agList) {
      stateTotalCost += ag.totalCost;
      stateQty += ag.totalQty;
      stateRows += ag.itemCount;
      if (ag.agencyType === 'statewide') statewideCostSt += ag.totalCost;
      if (ag.agencyType === 'federal') fedCostSt += ag.totalCost;
      for (const cat of CATEGORIES) {
        actCatCost[cat.slug] += ag.catCost[cat.slug];
        actCatQty[cat.slug] += ag.catQty[cat.slug];
      }
    }

    stateTotalCost = Number(stateTotalCost.toFixed(2));
    localCountyCost = Number(localCountyCost.toFixed(2));
    statewideCostSt = Number(statewideCostSt.toFixed(2));
    fedCostSt = Number(fedCostSt.toFixed(2));
    histCost = Number(histCost.toFixed(2));

    const actTopCat = pickTopCategory(actCatCost, actCatQty, stateRows);
    const histTopCat = pickTopCategory(histCatCost, histCatQty, histRows);

    const topActCounty = [...actPart].sort((a, b) => b.activeCost - a.activeCost)[0] ?? null;
    const topHistCounty = [...histPart].sort((a, b) => b.histCost - a.histCost)[0] ?? null;

    insertState.run(
      ref.fips,
      ref.code,
      ref.name,
      ref.hasCountyPolygons === false ? 0 : 1,
      totalCounties,
      actPart.length,
      histPart.length,
      hasPop ? pop : null,
      hasHh ? hh : null,
      stateTotalCost,
      localCountyCost,
      statewideCostSt,
      fedCostSt,
      agList.length,
      stateQty,
      stateRows,
      hasHh && hh > 0 ? Number((stateTotalCost / hh).toFixed(2)) : null,
      hasPop && pop > 0 ? Number((stateTotalCost / pop).toFixed(2)) : null,
      actTopCat,
      topActCounty?.fips ?? null,
      topActCounty?.name ?? null,
      topActCounty?.activeCost ?? null,
      histCost,
      histQty,
      histRows,
      hasHh && hh > 0 ? Number((histCost / hh).toFixed(2)) : null,
      hasPop && pop > 0 ? Number((histCost / pop).toFixed(2)) : null,
      histTopCat,
      topHistCounty?.fips ?? null,
      topHistCounty?.name ?? null,
      topHistCounty?.histCost ?? null,
      JSON.stringify(ref.bbox),
    );
  }

  // Insert agencies + agencies_fts
  const insertAgency = db.prepare(`
    INSERT INTO agencies (
      id, state_code, agency_name, agency_type, fips, county_name, lat, lng, match_method,
      total_cost, total_qty, item_count, combat_cost, top_category, latest_ship_date,
      mrap_count, aircraft_count, firearms_count, nvg_count, robot_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertAgencyFts = db.prepare(
    'INSERT INTO agencies_fts (rowid, agency_name, state_code, county_name, agency_type) VALUES (?, ?, ?, ?, ?)',
  );

  for (const ag of agencies) {
    const topCat = pickTopCategory(ag.catCost, ag.catQty, ag.itemCount);
    insertAgency.run(
      ag.id,
      ag.stateCode,
      ag.agencyName,
      ag.agencyType,
      ag.fips,
      ag.countyName,
      ag.lat,
      ag.lng,
      ag.matchMethod,
      ag.totalCost,
      ag.totalQty,
      ag.itemCount,
      ag.combatCost,
      topCat,
      ag.latestShipDate,
      ag.hardware.mraps,
      ag.hardware.aircraft,
      ag.hardware.firearms,
      ag.hardware.nightVision,
      ag.hardware.groundRobots,
    );
    insertAgencyFts.run(
      ag.id,
      ag.agencyName,
      ag.stateCode,
      ag.countyName ?? (STATE_BY_CODE[ag.stateCode]?.name ?? ''),
      ag.agencyType,
    );
  }

  // Insert active items
  const insertActiveItem = db.prepare(`
    INSERT INTO active_items (
      agency_id, state_code, fips, nsn, fsc, desc, category, qty, ui,
      unit_cost, cost, demil_code, demil_ic, ship_date, ship_year
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const item of activeItems) {
    insertActiveItem.run(
      item.agencyId, item.stateCode, item.fips, item.nsn, item.fsc, item.desc, item.category,
      item.qty, item.ui, item.unitCost, item.cost, item.demilCode, item.demilIc, item.shipDate, item.shipYear,
    );
  }

  // Insert active catalog + FTS
  const insertActiveCatalog = db.prepare(`
    INSERT INTO active_equipment_catalog (
      desc, category, fsc, demil_code, total_cost, total_qty, county_count, agency_count, unit_cost
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertActiveEquipFts = db.prepare(
    'INSERT INTO active_equipment_fts (rowid, desc, category) VALUES (?, ?, ?)',
  );
  let activeCatalogId = 0;
  for (const [desc, st] of activeCatalogAgg.entries()) {
    const tc = Number(st.totalCost.toFixed(2));
    const uc = st.totalQty > 0 ? Number((tc / st.totalQty).toFixed(2)) : 0;
    insertActiveCatalog.run(
      desc, st.category, st.fsc, st.demilCode, tc, st.totalQty,
      st.counties.size, st.agencies.size, uc,
    );
    activeCatalogId += 1;
    insertActiveEquipFts.run(activeCatalogId, desc, st.category);
  }

  // Insert Q4 FY26 activity + FTS
  const insertActivity = db.prepare(`
    INSERT INTO quarterly_activity (
      kind, state_code, station_name, agency_id, fips, county_name, requisition_id,
      fsc, niin, nsn, item_name, category, ui, qty, unit_cost, total_cost,
      event_date, cancelled_by, reason_cancelled, justification
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertActivityFts = db.prepare(
    'INSERT INTO activity_fts (rowid, item_name, station_name, justification, reason_cancelled) VALUES (?, ?, ?, ?, ?)',
  );
  let actRowId = 0;
  for (const row of activityRows) {
    insertActivity.run(
      row.kind, row.stateCode, row.stationName, row.agencyId, row.fips, row.countyName, row.requisitionId,
      row.fsc, row.niin, row.nsn, row.itemName, row.category, row.ui, row.qty, row.unitCost, row.totalCost,
      row.eventDate, row.cancelledBy, row.reasonCancelled, row.justification,
    );
    actRowId += 1;
    insertActivityFts.run(
      actRowId, row.itemName, row.stationName, row.justification, row.reasonCancelled ?? '',
    );
  }

  // Insert yearly timeline
  const insertTimeline = db.prepare(
    'INSERT INTO timeline_yearly (year, total_cost, total_qty, item_rows, combat_cost, combat_qty) VALUES (?, ?, ?, ?, ?, ?)',
  );
  for (const tp of timeline) {
    insertTimeline.run(tp.year, tp.totalCost, tp.totalQty, tp.itemRows, tp.combatCost, tp.combatQty);
  }

  // Insert historical 2006-2014 items + catalog
  const insertHistItem = db.prepare(`
    INSERT INTO items (fips, desc, category, qty, cost, unit_cost, transfer_count)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const item of histItems) {
    insertHistItem.run(item.fips, item.desc, item.category, item.qty, item.cost, item.unitCost, item.transferCount);
  }

  const insertHistCatalog = db.prepare(`
    INSERT INTO equipment_catalog (desc, category, total_cost, total_qty, county_count, unit_cost)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insertHistEquipFts = db.prepare(
    'INSERT INTO equipment_fts (rowid, desc, category) VALUES (?, ?, ?)',
  );
  let histCatRowId = 0;
  for (const [desc, st] of histCatalogAgg.entries()) {
    const tc = Number(st.totalCost.toFixed(2));
    const uc = st.totalQty > 0 ? Number((tc / st.totalQty).toFixed(2)) : 0;
    insertHistCatalog.run(desc, st.category, tc, st.totalQty, st.countyCount, uc);
    histCatRowId += 1;
    insertHistEquipFts.run(histCatRowId, desc, st.category);
  }

  // Metadata
  const usCountiesOnly = counties.filter((c) => c.stateFips !== '72');
  const totalPop = usCountiesOnly.reduce((s, c) => s + (c.population ?? 0), 0);
  const totalHh = usCountiesOnly.reduce((s, c) => s + (c.households ?? 0), 0);

  const activeTotalCost = Number(activeItems.reduce((s, i) => s + i.cost, 0).toFixed(2));
  const activeLocalCost = Number(usCountiesOnly.reduce((s, c) => s + c.activeCost, 0).toFixed(2));
  const activeTotalQty = activeItems.reduce((s, i) => s + i.qty, 0);

  const histTotalCost = Number(histItems.reduce((s, i) => s + i.cost, 0).toFixed(2));
  const histTotalQty = histItems.reduce((s, i) => s + i.qty, 0);

  const insertMeta = db.prepare('INSERT INTO metadata (key, value) VALUES (?, ?)');
  insertMeta.run('asOfDate', asOfDate);
  insertMeta.run('totalUsCounties', String(usCountiesOnly.length));
  insertMeta.run('totalMappedGeometries', String(counties.length));
  insertMeta.run('totalPopulation', String(totalPop));
  insertMeta.run('totalHouseholds', String(totalHh));

  insertMeta.run('activeTotalCost', String(activeTotalCost));
  insertMeta.run('activeLocalCost', String(activeLocalCost));
  insertMeta.run('activeTotalQty', String(activeTotalQty));
  insertMeta.run('activeTotalRows', String(activeItems.length));
  insertMeta.run('activeUniqueEquipment', String(activeCatalogAgg.size));
  insertMeta.run('activeParticipatingCounties', String(activePart.length));
  insertMeta.run('activeTotalAgencies', String(agencies.length));
  insertMeta.run('activeMedianCph', String(medianCphActive));
  insertMeta.run('activeHistogram', JSON.stringify(activeHistogram));
  insertMeta.run('activeHardware', JSON.stringify(activeHardwareTotal));
  insertMeta.run('crosswalkAudit', JSON.stringify(crosswalkAudit));
  insertMeta.run('activitySummary', JSON.stringify(activitySummary));

  insertMeta.run('histTotalCost', String(histTotalCost));
  insertMeta.run('histTotalQty', String(histTotalQty));
  insertMeta.run('histTotalRows', String(histItems.length));
  insertMeta.run('histUniqueEquipment', String(histCatalogAgg.size));
  insertMeta.run('histParticipatingCounties', String(histPart.length));
  insertMeta.run('histMedianCph', String(medianCphHist));
  insertMeta.run('histHistogram', JSON.stringify(histHistogram));
  insertMeta.run('generatedAt', new Date().toISOString());

  db.exec(`
    COMMIT;
    CREATE INDEX idx_counties_state ON counties(state_code);
    CREATE INDEX idx_counties_cost ON counties(total_cost DESC);
    CREATE INDEX idx_counties_cph ON counties(cost_per_household DESC);
    CREATE INDEX idx_counties_hist_cost ON counties(hist_total_cost DESC);
    CREATE INDEX idx_counties_hist_cph ON counties(hist_cost_per_household DESC);
    CREATE INDEX idx_agencies_state ON agencies(state_code);
    CREATE INDEX idx_agencies_fips ON agencies(fips);
    CREATE INDEX idx_agencies_type ON agencies(agency_type);
    CREATE INDEX idx_agencies_cost ON agencies(total_cost DESC);
    CREATE INDEX idx_active_items_agency ON active_items(agency_id, cost DESC);
    CREATE INDEX idx_active_items_fips ON active_items(fips, cost DESC);
    CREATE INDEX idx_active_items_desc_fips ON active_items(desc, fips, demil_code, ship_year, cost, qty);
    CREATE INDEX idx_active_items_demil ON active_items(demil_code);
    CREATE INDEX idx_active_items_year ON active_items(ship_year);
    CREATE INDEX idx_active_catalog_cat ON active_equipment_catalog(category, total_cost DESC);
    CREATE INDEX idx_active_catalog_cost ON active_equipment_catalog(total_cost DESC);
    CREATE INDEX idx_activity_kind_date ON quarterly_activity(kind, event_date DESC);
    CREATE INDEX idx_activity_state ON quarterly_activity(state_code);
    CREATE INDEX idx_activity_agency ON quarterly_activity(agency_id);
    CREATE INDEX idx_items_fips_cost ON items(fips, cost DESC);
    CREATE INDEX idx_items_category ON items(category);
    CREATE INDEX idx_items_desc_fips ON items(desc, fips, category, cost, qty);
    CREATE INDEX idx_catalog_category_cost ON equipment_catalog(category, total_cost DESC);
    CREATE INDEX idx_catalog_cost ON equipment_catalog(total_cost DESC);
    ANALYZE;
    VACUUM;
  `);

  db.close();

  writeDataVersionModule(
    rootDir,
    computeDataVersion(rootDir, asOfDate, {
      'data/raw/dla/DISP_AllStatesAndTerritories_09302026.xlsx': inventoryPath,
      'data/raw/dla/DISP_Shipments_Cancellations_07012026_09302026.xlsx': activityPath,
      'data/raw/dla/DISP_Federal_Agency_Acquisitions_Q4_FY26.xlsx': federalPath,
    }),
  );

  const elapsed = ((Date.now() - start) / 1000).toFixed(2);
  console.log(
    `[build:data] Built SQLite FTS5 DB -> ${outSqlitePath} in ${elapsed}s | Active 2026: $${activeTotalCost.toLocaleString()} (${agencies.length} agencies, ${crosswalkAudit.localMatchRate}% local crosswalk) | Historical 2014: $${histTotalCost.toLocaleString()}`,
  );

  return crosswalkAudit;
}

const isEntrypoint =
  process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname);

if (isEntrypoint) {
  buildDataArtifacts().catch((err) => {
    console.error('[build:data] Failed:', err);
    process.exit(1);
  });
}
