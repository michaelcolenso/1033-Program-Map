import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { unzipSync } from 'fflate';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry, Position } from 'geojson';
import { readXlsxSheets } from './lib/xlsx.js';

export interface Census2025CountyRecord {
  fips: string;
  name: string;
  stateName: string;
  pop2025: number;
  housingUnits2025: number | null;
}

export type PlaceCrosswalkMap = Record<string, [string, number, number]>;

function normKey(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/['’`.]/g, '')
    .replace(/[-/]/g, ' ')
    .replace(/&/g, ' AND ')
    .replace(/\bSAINT\b/g, 'ST')
    .replace(/\bSAINTE\b/g, 'STE')
    .replace(/\bMOUNT\b/g, 'MT')
    .replace(/\bFORT\b/g, 'FT')
    .replace(/\s+/g, ' ')
    .trim();
}

function pointInRing(lng: number, lat: number, ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInGeometry(lng: number, lat: number, geom: Geometry): boolean {
  if (geom.type === 'Polygon') {
    if (!pointInRing(lng, lat, geom.coordinates[0])) return false;
    for (let i = 1; i < geom.coordinates.length; i++) {
      if (pointInRing(lng, lat, geom.coordinates[i])) return false;
    }
    return true;
  }
  if (geom.type === 'MultiPolygon') {
    for (const poly of geom.coordinates) {
      if (!pointInRing(lng, lat, poly[0])) continue;
      let inHole = false;
      for (let i = 1; i < poly.length; i++) {
        if (pointInRing(lng, lat, poly[i])) {
          inHole = true;
          break;
        }
      }
      if (!inHole) return true;
    }
  }
  return false;
}

interface CountyPolygonIndex {
  fips: string;
  stateFips: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  cx: number;
  cy: number;
  geom: Geometry;
}

function buildCountySpatialIndex(usTopoPath: string): CountyPolygonIndex[] {
  const topo = JSON.parse(readFileSync(usTopoPath, 'utf8')) as Topology<{
    counties: GeometryCollection;
  }>;
  const fc = feature(topo, topo.objects.counties) as unknown as FeatureCollection<Geometry>;

  return fc.features.map((feat: Feature<Geometry>) => {
    const fips = String(feat.id ?? '').padStart(5, '0');
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    const visit = (pts: Position[]) => {
      for (const [x, y] of pts) {
        const nx = x > 0 ? x - 360 : x;
        if (nx < minX) minX = nx;
        if (nx > maxX) maxX = nx;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    };

    if (feat.geometry.type === 'Polygon') {
      feat.geometry.coordinates.forEach(visit);
    } else if (feat.geometry.type === 'MultiPolygon') {
      feat.geometry.coordinates.forEach((poly) => poly.forEach(visit));
    }

    return {
      fips,
      stateFips: fips.slice(0, 2),
      minX,
      minY,
      maxX,
      maxY,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      geom: feat.geometry,
    };
  });
}

function findCountyFipsForPoint(
  lng: number,
  lat: number,
  counties: CountyPolygonIndex[],
): string | null {
  const nx = lng > 0 ? lng - 360 : lng;
  for (const c of counties) {
    if (nx < c.minX || nx > c.maxX || lat < c.minY || lat > c.maxY) continue;
    if (pointInGeometry(lng, lat, c.geom)) {
      return c.fips;
    }
  }
  // Coastal / boundary fallback: nearest county bbox center within 0.25 degrees
  let bestFips: string | null = null;
  let bestDist = 0.25 * 0.25;
  for (const c of counties) {
    const dx = nx - c.cx;
    const dy = lat - c.cy;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDist) {
      bestDist = d2;
      bestFips = c.fips;
    }
  }
  return bestFips;
}

function parseSimpleCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

async function fetchBuffer(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
  }
  return new Uint8Array(await res.arrayBuffer());
}

function unzipFirstTextFile(zipBuf: Uint8Array): string {
  const files = unzipSync(zipBuf);
  const firstKey = Object.keys(files).find((k) => k.endsWith('.txt')) ?? Object.keys(files)[0];
  if (!firstKey) {
    throw new Error('Empty zip archive');
  }
  return new TextDecoder('utf-8').decode(files[firstKey]);
}

async function main() {
  const rootDir = process.cwd();
  const refDir = resolve(rootDir, 'data/raw/reference');
  mkdirSync(dirname(resolve(refDir, 'placeholder')), { recursive: true });

  console.log('[fetch:reference] Downloading Census 2025 county population CSV...');
  const popBytes = await fetchBuffer(
    'https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/counties/totals/co-est2025-alldata.csv',
  );
  // Census CSV uses Windows-1252 / Latin-1 for accents like Doña Ana
  const popText = new TextDecoder('latin1').decode(popBytes);
  const popLines = popText.split(/\r?\n/).filter(Boolean);
  const popHeader = parseSimpleCsvLine(popLines[0]);
  const idxSumlev = popHeader.indexOf('SUMLEV');
  const idxState = popHeader.indexOf('STATE');
  const idxCounty = popHeader.indexOf('COUNTY');
  const idxStName = popHeader.indexOf('STNAME');
  const idxCtyName = popHeader.indexOf('CTYNAME');
  const idxPop2025 = popHeader.indexOf('POPESTIMATE2025');

  const censusMap: Record<string, Census2025CountyRecord> = {};
  const nameToFips = new Map<string, string>();

  for (let i = 1; i < popLines.length; i++) {
    const cols = parseSimpleCsvLine(popLines[i]);
    if (cols[idxSumlev] !== '050') continue;
    const fips = `${cols[idxState].padStart(2, '0')}${cols[idxCounty].padStart(3, '0')}`;
    const stateName = cols[idxStName].trim();
    const name = cols[idxCtyName].trim();
    const pop2025 = Number.parseInt(cols[idxPop2025] ?? '0', 10);
    if (!Number.isFinite(pop2025) || pop2025 <= 0) continue;

    censusMap[fips] = {
      fips,
      name,
      stateName,
      pop2025,
      housingUnits2025: null,
    };
    nameToFips.set(normKey(`${name}, ${stateName}`), fips);
  }

  console.log('[fetch:reference] Downloading Census 2025 county housing units XLSX...');
  const huBytes = await fetchBuffer(
    'https://www2.census.gov/programs-surveys/popest/tables/2020-2025/housing/totals/CO-EST2025-HU.xlsx',
  );
  const huSheets = readXlsxSheets(huBytes);
  let huMatched = 0;
  for (const row of huSheets[0]?.rows ?? []) {
    const rawLabel = row[0] ?? '';
    if (!rawLabel.startsWith('.')) continue;
    const cleaned = rawLabel.slice(1).trim();
    const fips = nameToFips.get(normKey(cleaned));
    const hu2025 = Number.parseInt((row[7] ?? '').replace(/,/g, ''), 10);
    if (fips && censusMap[fips] && Number.isFinite(hu2025) && hu2025 > 0) {
      censusMap[fips].housingUnits2025 = hu2025;
      huMatched += 1;
    }
  }

  const outCensusPath = resolve(refDir, 'census-2025-counties.json');
  writeFileSync(outCensusPath, JSON.stringify(censusMap));
  console.log(
    `[fetch:reference] Saved ${Object.keys(censusMap).length} Census 2025 counties (${huMatched} with housing units) -> ${outCensusPath}`,
  );

  console.log('[fetch:reference] Building spatial index from data/raw/us.topo.json...');
  const countyIndex = buildCountySpatialIndex(resolve(rootDir, 'data/raw/us.topo.json'));

  console.log('[fetch:reference] Downloading 2025 Census Places Gazetteer...');
  const placeZip = await fetchBuffer(
    'https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_place_national.zip',
  );
  const placeText = unzipFirstTextFile(placeZip);
  const placeLines = placeText.split(/\r?\n/).filter(Boolean);
  const pCols = placeLines[0].split('|').map((s) => s.trim());
  const pIdxUsps = pCols.indexOf('USPS');
  const pIdxName = pCols.indexOf('NAME');
  const pIdxLat = pCols.indexOf('INTPTLAT');
  const pIdxLng = pCols.indexOf('INTPTLONG');

  const crosswalk: PlaceCrosswalkMap = {};
  let placeHits = 0;

  const PLACE_SUFFIX_RX =
    /\s+(city|town|village|borough|cdp|municipality|urban county|consolidated government|metro government|metropolitan government|charter township|township|zona urbana|comunidad)(?:\s+\(balance\))?$/i;

  for (let i = 1; i < placeLines.length; i++) {
    const cols = placeLines[i].split('|');
    const st = (cols[pIdxUsps] ?? '').trim().toUpperCase();
    const rawName = (cols[pIdxName] ?? '').trim();
    const lat = Number.parseFloat(cols[pIdxLat] ?? '');
    const lng = Number.parseFloat(cols[pIdxLng] ?? '');
    if (!st || !rawName || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const fips = findCountyFipsForPoint(lng, lat, countyIndex);
    if (!fips) continue;
    placeHits += 1;

    const coord: [string, number, number] = [
      fips,
      Number(lat.toFixed(4)),
      Number(lng.toFixed(4)),
    ];

    const fullNorm = normKey(rawName);
    const shortNorm = normKey(rawName.replace(PLACE_SUFFIX_RX, '').trim());
    if (fullNorm && !crosswalk[`${st}|${fullNorm}`]) {
      crosswalk[`${st}|${fullNorm}`] = coord;
    }
    // Prefer incorporated places over CDPs when short names collide
    const isCdp = /\bCDP\b/i.test(rawName);
    if (shortNorm && (!crosswalk[`${st}|${shortNorm}`] || !isCdp)) {
      crosswalk[`${st}|${shortNorm}`] = coord;
    }
  }

  console.log('[fetch:reference] Downloading 2024 Census County Subdivisions Gazetteer...');
  const cousubZip = await fetchBuffer(
    'https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_cousubs_national.zip',
  );
  const cousubText = unzipFirstTextFile(cousubZip);
  const cousubLines = cousubText.split(/\r?\n/).filter(Boolean);
  const cCols = cousubLines[0].split('\t').map((s) => s.trim());
  const cIdxUsps = cCols.indexOf('USPS');
  const cIdxGeoid = cCols.indexOf('GEOID');
  const cIdxName = cCols.indexOf('NAME');
  const cIdxLat = cCols.indexOf('INTPTLAT');
  const cIdxLng = cCols.indexOf('INTPTLONG');

  let cousubHits = 0;
  const COUSUB_SUFFIX_RX =
    /\s+(charter township|township|twp|borough|town|city|village|CCD|precinct|district|plantation|gore|grant|unorganized territory)$/i;

  for (let i = 1; i < cousubLines.length; i++) {
    const cols = cousubLines[i].split('\t');
    const st = (cols[cIdxUsps] ?? '').trim().toUpperCase();
    const geoid = (cols[cIdxGeoid] ?? '').trim();
    const rawName = (cols[cIdxName] ?? '').trim();
    const lat = Number.parseFloat(cols[cIdxLat] ?? '');
    const lng = Number.parseFloat(cols[cIdxLng] ?? '');
    if (!st || geoid.length < 5 || !rawName || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      continue;
    }
    const fips = geoid.slice(0, 5);
    if (!/^\d{5}$/.test(fips)) continue;
    cousubHits += 1;

    const coord: [string, number, number] = [
      fips,
      Number(lat.toFixed(4)),
      Number(lng.toFixed(4)),
    ];

    const fullNorm = normKey(rawName);
    const shortNorm = normKey(rawName.replace(COUSUB_SUFFIX_RX, '').trim());
    if (fullNorm && !crosswalk[`${st}|${fullNorm}`]) {
      crosswalk[`${st}|${fullNorm}`] = coord;
    }
    if (shortNorm && !crosswalk[`${st}|${shortNorm}`]) {
      crosswalk[`${st}|${shortNorm}`] = coord;
    }
    // Add explicit TWP variant for township names
    if (/\btownship\b/i.test(rawName) && shortNorm && !crosswalk[`${st}|${shortNorm} TWP`]) {
      crosswalk[`${st}|${shortNorm} TWP`] = coord;
    }
  }

  const outCrosswalkPath = resolve(refDir, 'place-fips-crosswalk.json');
  writeFileSync(outCrosswalkPath, JSON.stringify(crosswalk));
  console.log(
    `[fetch:reference] Saved ${Object.keys(crosswalk).length} crosswalk entries (${placeHits} places + ${cousubHits} subdivisions) -> ${outCrosswalkPath}`,
  );
}

main().catch((err) => {
  console.error('[fetch:reference] Failed:', err);
  process.exit(1);
});
