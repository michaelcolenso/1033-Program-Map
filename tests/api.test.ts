import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRepository, type ProgramRepository } from '../server/db.js';
import { createApp } from '../server/app.js';
import type {
  AgencyDossier,
  AgencyMapPoint,
  AgencySummary,
  CompareResponse,
  CountyDossier,
  EquipmentMapResponse,
  NationalSummary,
  QuarterlyActivityItem,
  SearchResponse,
  StateSummary,
} from '../shared/types.js';

const dbPath = resolve(process.cwd(), 'data/1033.sqlite');

describe('Hono REST API Integration (v3 Dual-Lens & Agency Atlas)', () => {
  let repo: ProgramRepository;
  let app: ReturnType<typeof createApp>;

  beforeAll(() => {
    if (!existsSync(dbPath)) {
      throw new Error('data/1033.sqlite must be built before running API tests');
    }
    repo = createRepository(dbPath);
    app = createApp(repo, { enableRateLimit: false });
  });

  afterAll(() => {
    repo?.close();
  });

  it('GET /api/health returns healthy status with 3,221 counties and >4,500 agencies', async () => {
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; counties: number; agencies: number };
    expect(body.status).toBe('ok');
    expect(body.counties).toBe(3221);
    expect(body.agencies).toBeGreaterThan(4500);
  });

  it('GET /api/summary serves both Sep 2026 Active Inventory and 2006–2014 Historical lenses', async () => {
    const activeRes = await app.request('/api/summary');
    expect(activeRes.status).toBe(200);
    const active = (await activeRes.json()) as NationalSummary;
    expect(active.lens).toBe('active_2026');
    expect(active.totalCost).toBeCloseTo(1583728322.14, 1);
    expect(active.statewideCost).toBeGreaterThan(75_000_000);
    expect(active.hardware.mraps).toBeGreaterThan(1000);
    expect(active.demilBreakdown).toHaveLength(6);
    expect(active.timeline.length).toBeGreaterThan(30);
    expect(active.crosswalkAudit.localMatchRate).toBeGreaterThanOrEqual(95);
    expect(active.activitySummary.shipmentCount).toBe(1910);
    expect(active.activitySummary.cancellationCount).toBe(2502);

    const histRes = await app.request('/api/summary?lens=historical_2014');
    expect(histRes.status).toBe(200);
    const hist = (await histRes.json()) as NationalSummary;
    expect(hist.lens).toBe('historical_2014');
    expect(hist.totalCost).toBeCloseTo(1407347019.78, 2);
    expect(hist.participatingCounties).toBe(2471);
    expect(hist.totalItemRows).toBe(78677);
  });

  it('GET /api/counties/12009?lens=historical_2014 preserves Brevard $numberLong aircraft values', async () => {
    const res = await app.request('/api/counties/12009?lens=historical_2014');
    expect(res.status).toBe(200);
    const body = (await res.json()) as CountyDossier;
    expect(body.county.name).toBe('Brevard County, FL');
    expect(body.county.totalCost).toBeCloseTo(210474830.83, 2);
    expect(body.county.rankCost).toBe(1);
    expect(body.county.topCategory).toBe('aircraft');
    expect(body.items[0]?.desc).toBe('AIRCRAFT, ROTARY WING');
    expect(body.items[0]?.cost).toBe(144_000_000);
  });

  it('GET /api/counties/04013 returns active 2026 Maricopa County agencies and DEMIL breakdown', async () => {
    const res = await app.request('/api/counties/04013');
    expect(res.status).toBe(200);
    const body = (await res.json()) as CountyDossier;
    expect(body.lens).toBe('active_2026');
    expect(body.county.name).toBe('Maricopa County, AZ');
    expect(body.county.populationSource).toBe('census_2025');
    expect(body.agencies.length).toBeGreaterThan(5);
    expect(body.demilBreakdown.length).toBeGreaterThan(0);
    expect(body.categories[0]?.share).toBeGreaterThan(1);
  });

  it('distinguishes Virginia independent city and county FIPS collisions and zero-acquisition counties', async () => {
    const countyRes = await app.request('/api/counties/51019');
    const cityRes = await app.request('/api/counties/51515');
    expect(countyRes.status).toBe(200);
    expect(cityRes.status).toBe(200);

    const countyBody = (await countyRes.json()) as CountyDossier;
    const cityBody = (await cityRes.json()) as CountyDossier;
    expect(countyBody.county.name).toBe('Bedford County, VA');
    expect(cityBody.county.name).toBe('Bedford City, VA');
    expect(countyBody.county.population).toBeGreaterThan(cityBody.county.population ?? 0);

    const zeroRes = await app.request('/api/counties/01099?lens=historical_2014');
    expect(zeroRes.status).toBe(200);
    const zeroBody = (await zeroRes.json()) as CountyDossier;
    expect(zeroBody.county.name).toBe('Monroe County, AL');
    expect(zeroBody.county.population).toBeGreaterThan(15000);
    expect(zeroBody.county.totalCost).toBe(0);
    expect(zeroBody.items).toHaveLength(0);
  });

  it('exports RFC-4180 CSVs for both active counties and historical lenses', async () => {
    const activeCsv = await app.request('/api/counties/04013/export.csv');
    expect(activeCsv.status).toBe(200);
    expect(activeCsv.headers.get('content-type')).toContain('text/csv');
    const activeText = await activeCsv.text();
    const activeLines = activeText.trim().split('\r\n');
    expect(activeLines[0]).toContain('FIPS,County,State,Agency,NSN,FSC,DEMIL,Description');
    expect(activeLines.length).toBeGreaterThan(10);

    const histCsv = await app.request('/api/counties/12009/export.csv?lens=historical_2014');
    expect(histCsv.status).toBe(200);
    const histText = await histCsv.text();
    const histLines = histText.trim().split('\r\n');
    expect(histLines[0]).toContain('FIPS,County,State,Description');
    expect(histText).toContain('"AIRCRAFT, ROTARY WING"');
  });

  it('returns states with statewide vs local breakdown and territory flags on GET /api/states', async () => {
    const res = await app.request('/api/states');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: StateSummary[] };
    expect(body.items.length).toBeGreaterThanOrEqual(54);

    const sc = body.items.find((s) => s.stateCode === 'SC');
    expect(sc?.statewideCost).toBeGreaterThan(1_000_000);

    const guam = body.items.find((s) => s.stateCode === 'GU');
    expect(guam?.hasCountyPolygons).toBe(false);
  });

  it('serves agencies list, geocoded map points, agency dossier, and agency CSV export', async () => {
    const listRes = await app.request('/api/agencies?agencyType=statewide&limit=10');
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { items: AgencySummary[]; total: number };
    expect(listBody.total).toBeGreaterThan(50);
    expect(listBody.items[0]?.fips).toBeNull();
    expect(listBody.items[0]?.agencyType).toBe('statewide');

    const ptsRes = await app.request('/api/agencies/points?demil=combat&yearMin=2020&yearMax=2026');
    expect(ptsRes.status).toBe(200);
    const ptsBody = (await ptsRes.json()) as { totalAgencies: number; points: AgencyMapPoint[] };
    expect(ptsBody.totalAgencies).toBeGreaterThan(100);
    expect(typeof ptsBody.points[0]?.lat).toBe('number');
    expect(typeof ptsBody.points[0]?.lng).toBe('number');

    const firstId = listBody.items[0]!.id;
    const dossierRes = await app.request(`/api/agencies/${firstId}`);
    expect(dossierRes.status).toBe(200);
    const dossier = (await dossierRes.json()) as AgencyDossier;
    expect(dossier.agency.id).toBe(firstId);
    expect(dossier.items.length).toBeGreaterThan(0);

    const csvRes = await app.request(`/api/agencies/${firstId}/export.csv`);
    expect(csvRes.status).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText.split('\r\n')[0]).toContain('Agency ID,Agency Name,State');

    expect((await app.request('/api/agencies/abc')).status).toBe(400);
    expect((await app.request('/api/agencies/9999999')).status).toBe(404);
  });

  it('supports FTS5 justification search on GET /api/activity and DEMIL/year filters on GET /api/equipment/map', async () => {
    const actRes = await app.request('/api/activity?kind=shipment&search=flood&limit=10');
    expect(actRes.status).toBe(200);
    const actBody = (await actRes.json()) as { items: QuarterlyActivityItem[]; total: number };
    expect(actBody.total).toBeGreaterThan(10);
    expect(actBody.items[0]?.kind).toBe('shipment');
    expect(actBody.items[0]?.justification.toLowerCase()).toContain('flood');

    const mapRes = await app.request('/api/equipment/map?demil=D&yearMin=2015&yearMax=2026');
    expect(mapRes.status).toBe(200);
    const mapBody = (await mapRes.json()) as EquipmentMapResponse;
    expect(mapBody.demil).toBe('D');
    expect(mapBody.countyCount).toBeGreaterThan(500);

    const punctRes = await app.request('/api/equipment/map?lens=historical_2014&q=---');
    expect(punctRes.status).toBe(200);
    const punctBody = (await punctRes.json()) as EquipmentMapResponse;
    expect(punctBody.countyCount).toBe(0);
  });

  it('returns unified FTS5 search with agencies/stateCode and side-by-side comparison', async () => {
    const searchRes = await app.request('/api/search?q=maricopa');
    expect(searchRes.status).toBe(200);
    const searchBody = (await searchRes.json()) as SearchResponse;
    expect(searchBody.counties[0]?.fips).toBe('04013');
    expect(searchBody.counties[0]?.stateCode).toBe('AZ');
    expect(searchBody.agencies.length).toBeGreaterThan(0);

    const compareRes = await app.request('/api/compare?fips=04013,06037');
    expect(compareRes.status).toBe(200);
    const compareBody = (await compareRes.json()) as CompareResponse;
    expect(compareBody.counties).toHaveLength(2);
    expect(compareBody.sharedEquipment.length).toBeGreaterThan(0);

    expect((await app.request('/api/counties/abc')).status).toBe(400);
    expect((await app.request('/api/counties/99999')).status).toBe(404);
    expect((await app.request('/api/search?q=')).status).toBe(400);
  });
});
