import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { classifyEquipment } from '../shared/categories.js';
import {
  classifyByNsnOrDesc,
  extractFscFromNsn,
  normalizeDemilCode,
} from '../shared/fsc.js';
import {
  formatCountyDisplayName,
  padFips,
  sanitizeFtsQuery,
  unwrapNumber,
  unwrapString,
} from '../shared/fts.js';
import { classifyAndCrosswalkAgency } from '../scripts/lib/crosswalk.js';
import { parseDlaDateToIso } from '../scripts/lib/xlsx.js';

const rootDir = process.cwd();
const dbPath = resolve(rootDir, 'data/1033.sqlite');
const topoPath = resolve(rootDir, 'public/data/us-counties.topo.json');

describe('ETL, FSC Classification & Crosswalk Utilities', () => {
  it('unwraps standard numbers and MongoDB $numberLong values', () => {
    expect(unwrapNumber(1234.56)).toBe(1234.56);
    expect(unwrapNumber('987.65')).toBe(987.65);
    expect(unwrapNumber({ $numberLong: '144000000' })).toBe(144_000_000);
    expect(unwrapNumber({ $numberLong: '53491640' })).toBe(53_491_640);
    expect(unwrapNumber(null)).toBe(0);
    expect(unwrapNumber(NaN)).toBe(0);
  });

  it('unwraps standard strings and $numberLong descriptions', () => {
    expect(unwrapString('  RIFLE,5.56 MILLIMETER  ')).toBe('RIFLE,5.56 MILLIMETER');
    expect(unwrapString({ $numberLong: '9999000000000' })).toBe('9999000000000');
    expect(unwrapString('')).toBe('');
    expect(unwrapString(undefined)).toBe('');
  });

  it('zero-pads FIPS codes to 5 digits', () => {
    expect(padFips(1001)).toBe('01001');
    expect(padFips('6037')).toBe('06037');
    expect(padFips('12009')).toBe('12009');
  });

  it('disambiguates Virginia independent cities vs counties and fills Puerto Rico names', () => {
    expect(formatCountyDisplayName('Bedford County, Virginia', null, 'VA', '51019')).toEqual({
      name: 'Bedford County, VA',
      shortName: 'Bedford',
    });
    expect(formatCountyDisplayName('Bedford city, Virginia', null, 'VA', '51515')).toEqual({
      name: 'Bedford City, VA',
      shortName: 'Bedford City',
    });
    expect(formatCountyDisplayName(undefined, 'Arecibo', 'PR', '72013')).toEqual({
      name: 'Arecibo, PR',
      shortName: 'Arecibo',
    });
    expect(formatCountyDisplayName(undefined, undefined, 'PR', '72999')).toEqual({
      name: 'Municipality 72999, PR',
      shortName: 'Municipality 72999',
    });
  });

  it('classifies key military equipment items and 4-digit FSC codes accurately', () => {
    expect(classifyEquipment('MINE RESISTANT VEHICLE')).toBe('armored_vehicles');
    expect(classifyEquipment('HELICOPTER,UTILITY')).toBe('aircraft');
    expect(classifyEquipment('AIRPLANE,CARGO-TRANSPORT')).toBe('aircraft');
    expect(classifyEquipment('RIFLE,5.56 MILLIMETER')).toBe('weapons');
    expect(classifyEquipment('NIGHT VISION GOGGLE')).toBe('optics_nvg');
    expect(classifyEquipment('MK3MOD0')).toBe('tactical_gear');
    expect(classifyEquipment('CUTTER,AREA COMMAND')).toBe('vehicles_machinery');
    expect(classifyEquipment('TRUCK,UTILITY')).toBe('vehicles_machinery');
    expect(classifyEquipment('COMMUN,EQUIP,SOMS-B')).toBe('comms_electronics');
    expect(classifyEquipment('9999000000000')).toBe('other');
    expect(classifyEquipment('')).toBe('other');

    expect(extractFscFromNsn('2355-01-553-4634')).toBe('2355');
    expect(classifyByNsnOrDesc('2355-01-553-4634', 'CARGO CARRIER')).toBe('armored_vehicles');
    expect(classifyByNsnOrDesc('1520-01-000-0001', 'AIRFRAME PART')).toBe('aircraft');
    expect(classifyByNsnOrDesc('1005-01-128-9936', 'CARBINE')).toBe('weapons');
    expect(classifyByNsnOrDesc('5855-01-534-5931', 'MONOCULAR')).toBe('optics_nvg');
    expect(classifyByNsnOrDesc('2320-01-500-0000', 'MINE RESISTANT VEHICLE')).toBe('armored_vehicles');
    expect(normalizeDemilCode('d')).toBe('D');
    expect(normalizeDemilCode('Z')).toBe('A');
  });

  it('converts DLA Excel serial dates and MM/DD/YYYY strings to ISO dates', () => {
    expect(parseDlaDateToIso('43130')).toBe('2018-01-30');
    expect(parseDlaDateToIso('07/15/2026')).toBe('2026-07-15');
    expect(parseDlaDateToIso('2026-09-30')).toBe('2026-09-30');
    expect(parseDlaDateToIso('not-a-date')).toBeNull();
    expect(parseDlaDateToIso('')).toBeNull();
  });

  it('separates statewide/federal agencies and resolves local agencies cleanly', () => {
    const countyLookup = new Map([
      ['AZ|MARICOPA', { fips: '04013', name: 'Maricopa County, AZ', lat: 33.34, lng: -112.49 }],
      ['FIPS|04013', { fips: '04013', name: 'Maricopa County, AZ', lat: 33.34, lng: -112.49 }],
    ]);
    const placeCrosswalk = {
      'AZ|PHOENIX': ['04013', 33.4484, -112.074] as [string, number, number],
    };
    const overrides = {
      'SC|LAW ENFORCEMENT DIVISION': {
        agencyType: 'statewide' as const,
        fips: null,
      },
    };

    const stHit = classifyAndCrosswalkAgency('TX', 'TEXAS DEPT OF PUBLIC SAFETY', {
      placeCrosswalk,
      countyLookup,
      overrides,
    });
    expect(stHit.agencyType).toBe('statewide');
    expect(stHit.fips).toBeNull();

    const ovHit = classifyAndCrosswalkAgency('SC', 'LAW ENFORCEMENT DIVISION', {
      placeCrosswalk,
      countyLookup,
      overrides,
    });
    expect(ovHit.agencyType).toBe('statewide');
    expect(ovHit.fips).toBeNull();

    const sheriffHit = classifyAndCrosswalkAgency('AZ', 'MARICOPA COUNTY SHERIFFS OFFICE', {
      placeCrosswalk,
      countyLookup,
      overrides,
    });
    expect(sheriffHit.agencyType).toBe('county_sheriff');
    expect(sheriffHit.fips).toBe('04013');

    const pdHit = classifyAndCrosswalkAgency('AZ', 'PHOENIX POLICE DEPT', {
      placeCrosswalk,
      countyLookup,
      overrides,
    });
    expect(pdHit.agencyType).toBe('municipal_pd');
    expect(pdHit.fips).toBe('04013');
    expect(pdHit.matchMethod).toBe('census_place');
  });

  it('sanitizes arbitrary punctuation in FTS5 queries safely', () => {
    expect(sanitizeFtsQuery('MINE RESISTANT')).toBe('"MINE"* "RESISTANT"*');
    expect(sanitizeFtsQuery('5.56')).toBe('"5"* "56"*');
    expect(sanitizeFtsQuery('.45')).toBe('"45"*');
    expect(sanitizeFtsQuery('truck, cargo (heavy)')).toBe('"truck"* "cargo"* "heavy"*');
    expect(sanitizeFtsQuery('---***""()')).toBeNull();
    expect(sanitizeFtsQuery('   ')).toBeNull();
  });

  it('generated SQLite DB and dual-lens TopoJSON satisfy v3 data integrity thresholds', () => {
    expect(existsSync(dbPath)).toBe(true);
    expect(existsSync(topoPath)).toBe(true);

    const db = new DatabaseSync(dbPath, { readOnly: true });
    try {
      const metaRows = db.prepare('SELECT key, value FROM metadata').all() as Array<{
        key: string;
        value: string;
      }>;
      const meta = Object.fromEntries(metaRows.map((r) => [r.key, r.value]));

      expect(Number(meta.activeTotalCost)).toBeCloseTo(1583728322.14, 1);
      expect(Number(meta.histTotalCost)).toBeCloseTo(1407347019.78, 2);

      const audit = JSON.parse(meta.crosswalkAudit ?? '{}') as { localMatchRate: number };
      expect(audit.localMatchRate).toBeGreaterThanOrEqual(95);

      const invalidStatewide = db
        .prepare("SELECT COUNT(*) AS c FROM agencies WHERE agency_type = 'statewide' AND fips IS NOT NULL")
        .get() as { c: number };
      expect(invalidStatewide.c).toBe(0);

      const actCount = db.prepare('SELECT COUNT(*) AS c FROM quarterly_activity').get() as { c: number };
      expect(actCount.c).toBeGreaterThan(4000);
    } finally {
      db.close();
    }

    const rawTopo = JSON.parse(readFileSync(topoPath, 'utf8')) as {
      objects: {
        counties: {
          geometries: Array<{ properties: { fips: string; cost: number; h_cost: number } }>;
        };
      };
    };
    const brevard = rawTopo.objects.counties.geometries.find((g) => g.properties.fips === '12009');
    expect(brevard).toBeDefined();
    expect(brevard?.properties.h_cost).toBeCloseTo(210474830.83, 2);
    expect(brevard?.properties.cost).toBeGreaterThan(0);
  });

  it('keeps audited agencies in their verified jurisdictions', () => {
    const db = new DatabaseSync(dbPath, { readOnly: true });
    const stmt = db.prepare(
      'SELECT agency_type AS type, fips FROM agencies WHERE state_code = ? AND agency_name = ?',
    );
    const expected: Array<[string, string, string, string | null]> = [
      ['GA', 'GA DEPT OF PUBLIC SAFETY', 'statewide', null],
      ['FL', 'DEPT OF LAW ENF TALLAHASSEE', 'statewide', null],
      ['CA', 'STATE UNIV SAN L OBISPO PD HI_ED', 'campus_school', '06079'],
      ['PR', 'POLICIA MUNICIPAL DE MOCA', 'municipal_pd', '72099'],
      ['PA', 'RINGGOLD SCHOOL DIST. PD K-12', 'campus_school', '42125'],
      ['MI', 'HURON CLINTON METRO AUTH POLICE', 'municipal_pd', '26093'],
      ['VA', 'SHENANDOAH VALLEY AIRPORT POLICE', 'municipal_pd', '51015'],
      ['MO', 'LINCOLN UNIVERSITY PD HI_ED', 'campus_school', '29051'],
      ['IN', 'METRO SCHOOL DIST. PIKE TWP PD K-12', 'campus_school', '18097'],
      ['MO', 'JEFFERSON COLLEGE POLICE DEPT HI_ED', 'campus_school', '29099'],
      ['OK', 'PUTNAM CITY CAMPUS PD HI_ED', 'campus_school', '40109'],
      ['AZ', 'PIMA COMM COLLEGE PD HI_ED', 'campus_school', '04019'],
      ['PA', 'ALLEGHENY VALLEY REGIONAL PD', 'municipal_pd', '42003'],
      ['PA', 'EASTERN PIKE REGIONAL POLICE DEPT', 'municipal_pd', '42103'],
    ];
    for (const [state, name, type, fips] of expected) {
      const row = stmt.get(state, name) as { type: string; fips: string | null } | undefined;
      expect({ name, type: row?.type, fips: row?.fips }).toEqual({ name, type, fips });
    }
    db.close();
  });
});
