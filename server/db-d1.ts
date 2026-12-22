import { CATEGORIES } from '../shared/categories.js';
import { sanitizeFtsQuery } from '../shared/fts.js';
import type {
  ActivitySummary,
  AgencyDossier,
  AgencyMapPoint,
  AgencySummary,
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
import {
  appendActiveItemFilters,
  buildDemilBreakdown,
  CAT_COST_COLS,
  HIST_CAT_COST_COLS,
  HIST_CAT_QTY_COLS,
  mapActiveCatalogRow,
  mapActivityRow,
  mapAgencyRow,
  mapCategoryAggRows,
  mapCountyRow,
  mapHistCatalogRow,
  mapStateRow,
  type ActiveCatalogRow,
  type ActivityRow,
  type AgencyRow,
  type CountyRow,
  type HistCatalogRow,
  type HistItemRow,
  type ListActivityParams,
  type ListAgenciesParams,
  type ListAgencyPointsParams,
  type ListCountiesParams,
  type ListEquipmentParams,
  type ListStatesParams,
  type ProgramRepositoryLike,
  type StateRow,
} from './repo-types.js';

export interface D1PreparedStatementLike {
  bind(...values: Array<string | number | null>): D1PreparedStatementLike;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
}

export interface D1DatabaseLike {
  prepare(sql: string): D1PreparedStatementLike;
}

export class D1ProgramRepository implements ProgramRepositoryLike {
  private readonly db: D1DatabaseLike;

  constructor(db: D1DatabaseLike) {
    this.db = db;
  }

  private async queryAll<T>(sql: string, binds: Array<string | number> = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    const res = binds.length > 0 ? await stmt.bind(...binds).all<T>() : await stmt.all<T>();
    return res.results ?? [];
  }

  private async queryFirst<T>(sql: string, binds: Array<string | number> = []): Promise<T | null> {
    const stmt = this.db.prepare(sql);
    return binds.length > 0 ? await stmt.bind(...binds).first<T>() : await stmt.first<T>();
  }

  async getHealth(): Promise<{
    ok: boolean;
    counties: number;
    agencies: number;
    generatedAt: string | null;
  }> {
    const [countyRow, agencyRow, meta] = await Promise.all([
      this.queryFirst<{ count: number }>('SELECT COUNT(*) AS count FROM counties'),
      this.queryFirst<{ count: number }>('SELECT COUNT(*) AS count FROM agencies'),
      this.queryFirst<{ value: string }>("SELECT value FROM metadata WHERE key = 'generatedAt'"),
    ]);
    const counties = countyRow?.count ?? 0;
    const agencies = agencyRow?.count ?? 0;
    return {
      ok: counties > 0 && agencies > 0,
      counties,
      agencies,
      generatedAt: meta?.value ?? null,
    };
  }

  async getSummary(lens: DatasetLens = 'active_2026'): Promise<NationalSummary> {
    const isHist = lens === 'historical_2014';

    const metaRows = await this.queryAll<{ key: string; value: string }>(
      'SELECT key, value FROM metadata',
    );
    const meta = Object.fromEntries(metaRows.map((r) => [r.key, r.value]));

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

    const [
      histHardware,
      catAggRows,
      demilRows,
      timeline,
      topCountyRows,
      topAgencyRows,
      topEquipRows,
    ] = await Promise.all([
      isHist
        ? this.queryFirst<HardwareHighlights>(
            `SELECT
               COALESCE(SUM(hist_mrap_count), 0) AS mraps,
               COALESCE(SUM(hist_aircraft_count), 0) AS aircraft,
               COALESCE(SUM(hist_firearms_count), 0) AS firearms,
               COALESCE(SUM(hist_nvg_count), 0) AS nightVision,
               COALESCE(SUM(hist_robot_count), 0) AS groundRobots
             FROM counties`,
          )
        : Promise.resolve(null),
      this.queryAll<{
        category: EquipmentCategory;
        totalCost: number;
        totalQty: number;
        itemRows: number;
      }>(
        isHist
          ? `SELECT category, SUM(cost) AS totalCost, SUM(qty) AS totalQty, SUM(transfer_count) AS itemRows
             FROM items
             GROUP BY category
             ORDER BY totalCost DESC`
          : `SELECT category, SUM(cost) AS totalCost, SUM(qty) AS totalQty, COUNT(*) AS itemRows
             FROM active_items
             GROUP BY category
             ORDER BY totalCost DESC`,
      ),
      isHist
        ? Promise.resolve([])
        : this.queryAll<{
            demil_code: string;
            totalCost: number;
            totalQty: number;
            itemRows: number;
          }>(
            `SELECT demil_code, SUM(cost) AS totalCost, SUM(qty) AS totalQty, COUNT(*) AS itemRows
             FROM active_items
             GROUP BY demil_code`,
          ),
      isHist
        ? Promise.resolve([])
        : this.queryAll<YearlyTimelinePoint>(
            `SELECT year, total_cost AS totalCost, total_qty AS totalQty, item_rows AS itemRows,
                    combat_cost AS combatCost, combat_qty AS combatQty
             FROM timeline_yearly
             ORDER BY year ASC`,
          ),
      this.queryAll<CountyRow>(
        `SELECT * FROM counties
         ORDER BY ${isHist ? 'hist_total_cost' : 'total_cost'} DESC
         LIMIT 12`,
      ),
      isHist
        ? Promise.resolve([])
        : this.queryAll<AgencyRow>('SELECT * FROM agencies ORDER BY total_cost DESC LIMIT 12'),
      isHist
        ? this.queryAll<HistCatalogRow>(
            'SELECT * FROM equipment_catalog ORDER BY total_cost DESC LIMIT 12',
          )
        : this.queryAll<ActiveCatalogRow>(
            'SELECT * FROM active_equipment_catalog ORDER BY total_cost DESC LIMIT 12',
          ),
    ]);

    const hardware: HardwareHighlights = isHist
      ? (histHardware ?? {
          mraps: 0,
          aircraft: 0,
          firearms: 0,
          nightVision: 0,
          groundRobots: 0,
        })
      : (JSON.parse(meta.activeHardware ?? '{}') as HardwareHighlights);

    const categories: CategoryBreakdown[] = mapCategoryAggRows(catAggRows, totalCost);
    const demilBreakdown: DemilBreakdown[] = isHist
      ? []
      : buildDemilBreakdown(demilRows, totalCost);
    const topEquipment: CatalogEquipmentItem[] = isHist
      ? (topEquipRows as HistCatalogRow[]).map(mapHistCatalogRow)
      : (topEquipRows as ActiveCatalogRow[]).map(mapActiveCatalogRow);

    const denomCost = isHist ? totalCost : localCountyCost;

    return {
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
  }

  async listCounties(params: ListCountiesParams): Promise<{
    items: CountySummary[];
    total: number;
    limit: number;
    offset: number;
  }> {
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

    const [countRow, rows] = await Promise.all([
      this.queryFirst<{ total: number }>(
        `SELECT COUNT(*) AS total FROM counties c ${joinClause} ${whereSql}`,
        bindValues,
      ),
      this.queryAll<CountyRow>(
        `SELECT c.* FROM counties c ${joinClause} ${whereSql}
         ORDER BY ${sortExpr} ${order}, c.${costCol} DESC, c.fips ASC
         LIMIT ? OFFSET ?`,
        [...bindValues, limit, offset],
      ),
    ]);

    return {
      items: rows.map((r) => mapCountyRow(r, lens)),
      total: countRow?.total ?? 0,
      limit,
      offset,
    };
  }

  async getCountyDossier(
    fips: string,
    lens: DatasetLens = 'active_2026',
  ): Promise<CountyDossier | null> {
    const countyRow = await this.queryFirst<CountyRow>('SELECT * FROM counties WHERE fips = ?', [
      fips,
    ]);
    if (!countyRow) return null;

    const county = mapCountyRow(countyRow, lens);
    const isHist = lens === 'historical_2014';

    const [stateRow, nationalSummary] = await Promise.all([
      this.queryFirst<{ avg_cph: number | null }>(
        `SELECT ${isHist ? 'hist_avg_cph' : 'avg_cph'} AS avg_cph
         FROM states WHERE state_fips = ?`,
        [countyRow.state_fips],
      ),
      this.getSummary(lens),
    ]);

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
      const itemRows = await this.queryAll<HistItemRow>(
        'SELECT * FROM items WHERE fips = ? ORDER BY cost DESC, qty DESC',
        [fips],
      );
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

    const [agencyRows, demilRows, itemCountRows, groupedItems] = await Promise.all([
      this.queryAll<AgencyRow>(
        'SELECT * FROM agencies WHERE fips = ? ORDER BY total_cost DESC, total_qty DESC',
        [fips],
      ),
      this.queryAll<{
        demil_code: string;
        totalCost: number;
        totalQty: number;
        itemRows: number;
      }>(
        `SELECT demil_code, SUM(cost) AS totalCost, SUM(qty) AS totalQty, COUNT(*) AS itemRows
         FROM active_items WHERE fips = ? GROUP BY demil_code`,
        [fips],
      ),
      this.queryAll<{ category: EquipmentCategory; cnt: number }>(
        `SELECT category, COUNT(*) AS cnt
         FROM active_items WHERE fips = ? GROUP BY category`,
        [fips],
      ),
      this.queryAll<{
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
      }>(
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
        [fips],
      ),
    ]);

    const countMap = new Map(itemCountRows.map((r) => [r.category, r.cnt]));
    for (const c of categories) {
      c.itemRows = countMap.get(c.category) ?? 0;
    }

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

  async getCountyItemsForCsv(
    fips: string,
    lens: DatasetLens = 'active_2026',
  ): Promise<{ county: CountySummary; items: EquipmentItem[] } | null> {
    const dossier = await this.getCountyDossier(fips, lens);
    if (!dossier) return null;
    return { county: dossier.county, items: dossier.items };
  }

  async listStates(params: ListStatesParams): Promise<StateSummary[]> {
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

    const rows = await this.queryAll<StateRow>(
      `SELECT * FROM states ORDER BY ${sortExpr} ${order}, state_name ASC`,
    );
    return rows.map((r) => mapStateRow(r, lens));
  }

  async listAgencies(params: ListAgenciesParams): Promise<{
    items: AgencySummary[];
    total: number;
    limit: number;
    offset: number;
  }> {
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

    const [countRow, rows] = await Promise.all([
      this.queryFirst<{ total: number }>(
        `SELECT COUNT(*) AS total FROM agencies a ${joinClause} ${whereSql}`,
        bindValues,
      ),
      this.queryAll<AgencyRow>(
        `SELECT a.* FROM agencies a ${joinClause} ${whereSql}
         ORDER BY ${sortExpr} ${order}, a.total_cost DESC, a.id ASC
         LIMIT ? OFFSET ?`,
        [...bindValues, limit, offset],
      ),
    ]);

    return {
      items: rows.map(mapAgencyRow),
      total: countRow?.total ?? 0,
      limit,
      offset,
    };
  }

  async getAgencyMapPoints(params: ListAgencyPointsParams): Promise<{
    totalAgencies: number;
    points: AgencyMapPoint[];
  }> {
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
      const rows = await this.queryAll<AgencyMapPoint>(
        `SELECT id, agency_name AS name, state_code AS state, agency_type AS type,
                fips, lat, lng, total_cost AS cost, total_qty AS qty,
                item_count AS items, combat_cost AS combatCost
         FROM agencies a
         WHERE ${agencyClauses.join(' AND ')} AND a.total_cost > 0
         ORDER BY a.total_cost DESC`,
        agencyBinds,
      );
      return { totalAgencies: rows.length, points: rows };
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

    const rows = await this.queryAll<AgencyMapPoint>(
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
      [...agencyBinds, ...itemBinds],
    );

    return { totalAgencies: rows.length, points: rows };
  }

  async getAgencyDossier(id: number): Promise<AgencyDossier | null> {
    const row = await this.queryFirst<AgencyRow>('SELECT * FROM agencies WHERE id = ?', [id]);
    if (!row) return null;

    const agency = mapAgencyRow(row);

    const [catRows, demilRows, timeline, groupedItems, activityRows] = await Promise.all([
      this.queryAll<{
        category: EquipmentCategory;
        totalCost: number;
        totalQty: number;
        itemRows: number;
      }>(
        `SELECT category, SUM(cost) AS totalCost, SUM(qty) AS totalQty, COUNT(*) AS itemRows
         FROM active_items WHERE agency_id = ?
         GROUP BY category ORDER BY totalCost DESC`,
        [id],
      ),
      this.queryAll<{
        demil_code: string;
        totalCost: number;
        totalQty: number;
        itemRows: number;
      }>(
        `SELECT demil_code, SUM(cost) AS totalCost, SUM(qty) AS totalQty, COUNT(*) AS itemRows
         FROM active_items WHERE agency_id = ?
         GROUP BY demil_code`,
        [id],
      ),
      this.queryAll<YearlyTimelinePoint>(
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
        [id],
      ),
      this.queryAll<{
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
      }>(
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
        [id],
      ),
      this.queryAll<ActivityRow>(
        `SELECT * FROM quarterly_activity
         WHERE agency_id = ?
         ORDER BY total_cost DESC, event_date DESC
         LIMIT 50`,
        [id],
      ),
    ]);

    return {
      agency,
      categories: mapCategoryAggRows(catRows, agency.totalCost),
      demilBreakdown: buildDemilBreakdown(demilRows, agency.totalCost),
      timeline,
      items: groupedItems.map((item) => ({
        ...item,
        agencyName: agency.agencyName,
      })),
      recentActivity: activityRows.map(mapActivityRow),
    };
  }

  async getAgencyItemsForCsv(
    id: number,
  ): Promise<{ agency: AgencySummary; items: EquipmentItem[] } | null> {
    const dossier = await this.getAgencyDossier(id);
    if (!dossier) return null;
    return { agency: dossier.agency, items: dossier.items };
  }

  async listEquipment(params: ListEquipmentParams): Promise<{
    items: CatalogEquipmentItem[];
    total: number;
    limit: number;
    offset: number;
  }> {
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

    const [countRow, rows] = await Promise.all([
      this.queryFirst<{ total: number }>(
        `SELECT COUNT(*) AS total FROM ${catalogTable} ec ${joinFts} ${whereSql}`,
        bindValues,
      ),
      isHist
        ? this.queryAll<HistCatalogRow>(
            `SELECT ec.* FROM equipment_catalog ec ${joinFts} ${whereSql}
             ORDER BY ${sortCol} ${order}, ec.total_cost DESC, ec.desc ASC
             LIMIT ? OFFSET ?`,
            [...bindValues, limit, offset],
          )
        : this.queryAll<ActiveCatalogRow>(
            `SELECT ec.* FROM active_equipment_catalog ec ${joinFts} ${whereSql}
             ORDER BY ${sortCol} ${order}, ec.total_cost DESC, ec.desc ASC
             LIMIT ? OFFSET ?`,
            [...bindValues, limit, offset],
          ),
    ]);

    return {
      items: isHist
        ? (rows as HistCatalogRow[]).map(mapHistCatalogRow)
        : (rows as ActiveCatalogRow[]).map(mapActiveCatalogRow),
      total: countRow?.total ?? 0,
      limit,
      offset,
    };
  }

  async getEquipmentMap(params: {
    lens?: DatasetLens;
    q?: string;
    category?: EquipmentCategory | 'all';
    demil?: DemilFilter;
    yearMin?: number;
    yearMax?: number;
  }): Promise<EquipmentMapResponse> {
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

        const [topMatchedRows, countyRows] = await Promise.all([
          this.queryAll<HistCatalogRow>(
            `SELECT ec.* FROM equipment_fts ef
             JOIN equipment_catalog ec ON ec.rowid = ef.rowid
             WHERE equipment_fts MATCH ? ${catFilter}
             ORDER BY ec.total_cost DESC, ec.county_count DESC
             LIMIT 12`,
            [ftsQuery, ...catBind],
          ),
          this.queryAll<{ fips: string; cost: number; qty: number; items: number }>(
            `SELECT i.fips AS fips, SUM(i.cost) AS cost, SUM(i.qty) AS qty, COUNT(*) AS items
             FROM items i
             WHERE i.desc IN (
               SELECT ec.desc FROM equipment_fts ef
               JOIN equipment_catalog ec ON ec.rowid = ef.rowid
               WHERE equipment_fts MATCH ? ${catFilter}
             )
             GROUP BY i.fips`,
            [ftsQuery, ...catBind],
          ),
        ]);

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
      const aggCostCol = category !== 'all' ? HIST_CAT_COST_COLS[category] : 'hist_total_cost';
      const aggQtyCol = category !== 'all' ? HIST_CAT_QTY_COLS[category] : 'hist_total_qty';

      const [topRows, rows] = await Promise.all([
        this.queryAll<HistCatalogRow>(
          `SELECT * FROM equipment_catalog ${catFilter} ORDER BY total_cost DESC LIMIT 12`,
          catBind,
        ),
        this.queryAll<{ fips: string; cost: number; qty: number; items: number }>(
          `SELECT fips, ${aggCostCol} AS cost, ${aggQtyCol} AS qty, hist_item_count AS items
           FROM counties WHERE ${aggCostCol} > 0`,
        ),
      ]);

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

    const [countyRows, topMatchedRows] = await Promise.all([
      this.queryAll<{ fips: string; cost: number; qty: number; items: number }>(
        `SELECT ai.fips AS fips, SUM(ai.cost) AS cost, SUM(ai.qty) AS qty, COUNT(*) AS items
         FROM active_items ai
         ${whereSql}
         GROUP BY ai.fips
         HAVING SUM(ai.cost) > 0`,
        binds,
      ),
      this.queryAll<{
        desc: string;
        category: EquipmentCategory;
        total_cost: number;
        total_qty: number;
        county_count: number;
        agency_count: number;
      }>(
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
        binds,
      ),
    ]);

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

  async listActivity(params: ListActivityParams): Promise<{
    items: QuarterlyActivityItem[];
    total: number;
    limit: number;
    offset: number;
  }> {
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

    const [countRow, rows] = await Promise.all([
      this.queryFirst<{ total: number }>(
        `SELECT COUNT(*) AS total FROM quarterly_activity qa ${joinClause} ${whereSql}`,
        bindValues,
      ),
      this.queryAll<ActivityRow>(
        `SELECT qa.* FROM quarterly_activity qa ${joinClause} ${whereSql}
         ORDER BY ${sortExpr} ${order}, qa.total_cost DESC, qa.id ASC
         LIMIT ? OFFSET ?`,
        [...bindValues, limit, offset],
      ),
    ]);

    return {
      items: rows.map(mapActivityRow),
      total: countRow?.total ?? 0,
      limit,
      offset,
    };
  }

  async unifiedSearch(rawQuery: string, lens: DatasetLens = 'active_2026'): Promise<SearchResponse> {
    const query = rawQuery.trim();
    if (!query) {
      return { query: '', lens, agencies: [], counties: [], states: [], equipment: [], activity: [] };
    }

    const ftsQuery = sanitizeFtsQuery(query);
    if (!ftsQuery) {
      return { query, lens, agencies: [], counties: [], states: [], equipment: [], activity: [] };
    }

    const isHist = lens === 'historical_2014';
    const likePattern = `%${query}%`;

    const [counties, stateRows, agencies, equipment, activity] = await Promise.all([
      this.queryAll<SearchCountyHit>(
        `SELECT c.fips, c.name, c.state_code AS stateCode,
                c.${isHist ? 'hist_total_cost' : 'total_cost'} AS totalCost,
                c.${isHist ? 'hist_cost_per_household' : 'cost_per_household'} AS costPerHousehold,
                c.${isHist ? 'hist_total_qty' : 'total_qty'} AS totalQty
         FROM counties_fts cf
         JOIN counties c ON c.fips = cf.fips
         WHERE counties_fts MATCH ?
         ORDER BY totalCost DESC
         LIMIT 8`,
        [ftsQuery],
      ),
      this.queryAll<{
        state_fips: string;
        state_code: string;
        state_name: string;
        totalCost: number;
        participatingCounties: number;
        totalCounties: number;
      }>(
        `SELECT state_fips, state_code, state_name,
                ${isHist ? 'hist_total_cost' : 'total_cost'} AS totalCost,
                ${isHist ? 'hist_participating_counties' : 'participating_counties'} AS participatingCounties,
                total_counties AS totalCounties
         FROM states
         WHERE state_name LIKE ? OR state_code = ?
         ORDER BY totalCost DESC
         LIMIT 5`,
        [likePattern, query.toUpperCase()],
      ),
      isHist
        ? Promise.resolve([])
        : this.queryAll<SearchAgencyHit>(
            `SELECT a.id, a.agency_name AS agencyName, a.state_code AS stateCode,
                    a.agency_type AS agencyType, a.fips, a.county_name AS countyName,
                    a.total_cost AS totalCost, a.total_qty AS totalQty
             FROM agencies_fts af
             JOIN agencies a ON a.id = af.rowid
             WHERE agencies_fts MATCH ?
             ORDER BY a.total_cost DESC
             LIMIT 10`,
            [ftsQuery],
          ),
      isHist
        ? this.queryAll<SearchEquipmentHit>(
            `SELECT ec.desc, ec.category, ec.total_cost AS totalCost,
                    ec.total_qty AS totalQty, ec.county_count AS countyCount
             FROM equipment_fts ef
             JOIN equipment_catalog ec ON ec.rowid = ef.rowid
             WHERE equipment_fts MATCH ?
             ORDER BY ec.total_cost DESC, ec.county_count DESC
             LIMIT 10`,
            [ftsQuery],
          )
        : this.queryAll<SearchEquipmentHit>(
            `SELECT ec.desc, ec.category, ec.total_cost AS totalCost,
                    ec.total_qty AS totalQty, ec.county_count AS countyCount,
                    ec.agency_count AS agencyCount
             FROM active_equipment_fts ef
             JOIN active_equipment_catalog ec ON ec.rowid = ef.rowid
             WHERE active_equipment_fts MATCH ?
             ORDER BY ec.total_cost DESC, ec.county_count DESC
             LIMIT 10`,
            [ftsQuery],
          ),
      isHist
        ? Promise.resolve([])
        : this.queryAll<SearchActivityHit>(
            `SELECT qa.id, qa.kind, qa.state_code AS stateCode, qa.station_name AS stationName,
                    qa.item_name AS itemName, qa.total_cost AS totalCost,
                    qa.event_date AS eventDate, qa.justification
             FROM activity_fts af
             JOIN quarterly_activity qa ON qa.id = af.rowid
             WHERE activity_fts MATCH ?
             ORDER BY qa.total_cost DESC
             LIMIT 8`,
            [ftsQuery],
          ),
    ]);

    const states: SearchStateHit[] = stateRows.map((s) => ({
      stateFips: s.state_fips,
      stateCode: s.state_code,
      stateName: s.state_name,
      totalCost: s.totalCost,
      participatingCounties: s.participatingCounties,
      totalCounties: s.totalCounties,
    }));

    return {
      query,
      lens,
      agencies,
      counties,
      states,
      equipment,
      activity,
    };
  }

  async compareCounties(
    fipsList: string[],
    lens: DatasetLens = 'active_2026',
  ): Promise<CompareResponse> {
    const uniqueFips = Array.from(new Set(fipsList)).slice(0, 3);
    const results = await Promise.all(uniqueFips.map((fips) => this.getCountyDossier(fips, lens)));
    const dossiers = results.filter((d): d is CountyDossier => d !== null);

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

export function createD1Repository(db: D1DatabaseLike): D1ProgramRepository {
  return new D1ProgramRepository(db);
}
