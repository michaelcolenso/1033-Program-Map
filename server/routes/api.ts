import { Hono } from 'hono';
import { z } from 'zod';
import type { ProgramRepositoryLike } from '../repo-types.js';
import type {
  AgencyType,
  DatasetLens,
  DemilFilter,
  EquipmentCategory,
} from '../../shared/types.js';

const LENS_ENUM = z.enum(['active_2026', 'historical_2014']);

const CATEGORY_ENUM = z.enum([
  'all',
  'armored_vehicles',
  'aircraft',
  'weapons',
  'optics_nvg',
  'tactical_gear',
  'vehicles_machinery',
  'comms_electronics',
  'other',
]);

const DEMIL_FILTER_ENUM = z.enum(['all', 'combat', 'D', 'C', 'F', 'Q', 'E', 'A']);

const AGENCY_TYPE_FILTER_ENUM = z.enum([
  'all',
  'municipal_pd',
  'county_sheriff',
  'statewide',
  'campus_school',
  'tribal',
  'task_force',
  'federal',
  'territory',
]);

const optionalYearSchema = z.preprocess(
  (v) => (v === '' || v === undefined ? undefined : v),
  z.coerce.number().int().min(1980).max(2030).optional(),
);

const stateParamSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^(ALL|[A-Z]{2})$/)
  .optional();

const fipsParamSchema = z.string().regex(/^\d{5}$/, 'FIPS code must be a 5-digit string');
const idParamSchema = z.string().regex(/^\d+$/, 'Agency ID must be a positive integer').transform(Number);

const lensQuerySchema = z.object({
  lens: LENS_ENUM.optional(),
});

const countiesQuerySchema = z.object({
  lens: LENS_ENUM.optional(),
  state: stateParamSchema,
  category: CATEGORY_ENUM.optional(),
  search: z.string().trim().max(120).optional(),
  sort: z
    .enum([
      'totalCost',
      'costPerHousehold',
      'costPerCapita',
      'totalQty',
      'itemCount',
      'name',
      'population',
    ])
    .optional(),
  order: z.enum(['asc', 'desc']).optional(),
  participatingOnly: z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((val) => val === 'true' || val === '1'),
  limit: z.coerce.number().int().min(1).max(250).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

const statesQuerySchema = z.object({
  lens: LENS_ENUM.optional(),
  sort: z
    .enum([
      'totalCost',
      'avgCostPerHousehold',
      'participatingCounties',
      'participationRate',
      'stateName',
      'totalQty',
    ])
    .optional(),
  order: z.enum(['asc', 'desc']).optional(),
});

const agenciesQuerySchema = z.object({
  state: stateParamSchema,
  agencyType: AGENCY_TYPE_FILTER_ENUM.optional(),
  search: z.string().trim().max(120).optional(),
  sort: z
    .enum(['totalCost', 'combatCost', 'totalQty', 'itemCount', 'agencyName', 'latestShipDate'])
    .optional(),
  order: z.enum(['asc', 'desc']).optional(),
  limit: z.coerce.number().int().min(1).max(250).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

const agencyPointsQuerySchema = z.object({
  state: stateParamSchema,
  agencyType: AGENCY_TYPE_FILTER_ENUM.optional(),
  category: CATEGORY_ENUM.optional(),
  demil: DEMIL_FILTER_ENUM.optional(),
  yearMin: optionalYearSchema,
  yearMax: optionalYearSchema,
  q: z.string().trim().max(120).optional(),
});

const equipmentQuerySchema = z.object({
  lens: LENS_ENUM.optional(),
  category: CATEGORY_ENUM.optional(),
  demil: DEMIL_FILTER_ENUM.optional(),
  search: z.string().trim().max(120).optional(),
  sort: z
    .enum(['totalCost', 'totalQty', 'countyCount', 'agencyCount', 'unitCost', 'desc'])
    .optional(),
  order: z.enum(['asc', 'desc']).optional(),
  limit: z.coerce.number().int().min(1).max(250).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

const equipmentMapQuerySchema = z.object({
  lens: LENS_ENUM.optional(),
  q: z.string().trim().max(120).optional(),
  category: CATEGORY_ENUM.optional(),
  demil: DEMIL_FILTER_ENUM.optional(),
  yearMin: optionalYearSchema,
  yearMax: optionalYearSchema,
});

const activityQuerySchema = z.object({
  kind: z.enum(['all', 'shipment', 'cancellation']).optional(),
  state: stateParamSchema,
  category: CATEGORY_ENUM.optional(),
  search: z.string().trim().max(120).optional(),
  sort: z.enum(['totalCost', 'qty', 'eventDate', 'stationName', 'itemName']).optional(),
  order: z.enum(['asc', 'desc']).optional(),
  limit: z.coerce.number().int().min(1).max(250).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

const searchQuerySchema = z.object({
  q: z.string().trim().min(1, 'Query q is required').max(120),
  lens: LENS_ENUM.optional(),
});

const compareQuerySchema = z.object({
  lens: LENS_ENUM.optional(),
  fips: z
    .string()
    .trim()
    .min(5)
    .transform((raw) =>
      raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    )
    .refine((arr) => arr.length >= 1 && arr.length <= 3, {
      message: 'Provide between 1 and 3 comma-separated 5-digit FIPS codes',
    })
    .refine((arr) => arr.every((code) => /^\d{5}$/.test(code)), {
      message: 'Each FIPS code must be a 5-digit string',
    }),
});

function escapeCsvField(value: string | number): string {
  const str = String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function createApiRouter(repo: ProgramRepositoryLike): Hono {
  const api = new Hono();

  api.get('/health', async (c) => {
    const health = await repo.getHealth();
    return c.json({
      status: health.ok ? 'ok' : 'degraded',
      counties: health.counties,
      agencies: health.agencies,
      generatedAt: health.generatedAt,
      timestamp: new Date().toISOString(),
    });
  });

  api.get('/summary', async (c) => {
    const parsed = lensQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: 'Invalid lens parameter', details: parsed.error.issues }, 400);
    }
    return c.json(await repo.getSummary((parsed.data.lens ?? 'active_2026') as DatasetLens));
  });

  api.get('/counties', async (c) => {
    const parsed = countiesQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: 'Invalid query parameters', details: parsed.error.issues }, 400);
    }
    const { lens, state, category, search, sort, order, participatingOnly, limit, offset } =
      parsed.data;
    return c.json(
      await repo.listCounties({
        lens,
        state,
        category: category as EquipmentCategory | 'all' | undefined,
        search,
        sort,
        order,
        participatingOnly,
        limit,
        offset,
      }),
    );
  });

  api.get('/counties/:fips', async (c) => {
    const parsedFips = fipsParamSchema.safeParse(c.req.param('fips'));
    if (!parsedFips.success) {
      return c.json({ error: parsedFips.error.issues[0]?.message ?? 'Invalid FIPS code' }, 400);
    }
    const parsedLens = lensQuerySchema.safeParse(c.req.query());
    if (!parsedLens.success) {
      return c.json({ error: 'Invalid lens parameter' }, 400);
    }
    const dossier = await repo.getCountyDossier(
      parsedFips.data,
      parsedLens.data.lens ?? 'active_2026',
    );
    if (!dossier) {
      return c.json({ error: `County ${parsedFips.data} not found` }, 404);
    }
    return c.json(dossier);
  });

  api.get('/counties/:fips/export.csv', async (c) => {
    const parsedFips = fipsParamSchema.safeParse(c.req.param('fips'));
    if (!parsedFips.success) {
      return c.json({ error: parsedFips.error.issues[0]?.message ?? 'Invalid FIPS code' }, 400);
    }
    const parsedLens = lensQuerySchema.safeParse(c.req.query());
    if (!parsedLens.success) {
      return c.json({ error: 'Invalid lens parameter' }, 400);
    }
    const lens = (parsedLens.data.lens ?? 'active_2026') as DatasetLens;
    const data = await repo.getCountyItemsForCsv(parsedFips.data, lens);
    if (!data) {
      return c.json({ error: `County ${parsedFips.data} not found` }, 404);
    }

    const lines: string[] = [
      (lens === 'active_2026'
        ? [
            'FIPS',
            'County',
            'State',
            'Agency',
            'NSN',
            'FSC',
            'DEMIL',
            'Description',
            'Category',
            'Quantity',
            'Total Acquisition Value (USD)',
            'Unit Cost (USD)',
            'Latest Ship Date',
          ]
        : [
            'FIPS',
            'County',
            'State',
            'Description',
            'Category',
            'Quantity',
            'Total Acquisition Value (USD)',
            'Unit Cost (USD)',
            'Transfer Records',
          ]
      )
        .map(escapeCsvField)
        .join(','),
    ];

    for (const item of data.items) {
      lines.push(
        (lens === 'active_2026'
          ? [
              data.county.fips,
              data.county.name,
              data.county.stateCode,
              item.agencyName ?? '',
              item.nsn ?? '',
              item.fsc ?? '',
              item.demilCode ?? '',
              item.desc,
              item.category,
              item.qty,
              item.cost.toFixed(2),
              item.unitCost.toFixed(2),
              item.shipDate ?? '',
            ]
          : [
              data.county.fips,
              data.county.name,
              data.county.stateCode,
              item.desc,
              item.category,
              item.qty,
              item.cost.toFixed(2),
              item.unitCost.toFixed(2),
              item.transferCount,
            ]
        )
          .map(escapeCsvField)
          .join(','),
      );
    }

    const slug = data.county.shortName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const suffix = lens === 'historical_2014' ? '-2014' : '-2026';
    const filename = `1033-${data.county.fips}-${slug || 'county'}${suffix}.csv`;

    return new Response(lines.join('\r\n') + '\r\n', {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  });

  api.get('/states', async (c) => {
    const parsed = statesQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: 'Invalid query parameters', details: parsed.error.issues }, 400);
    }
    return c.json({ items: await repo.listStates(parsed.data) });
  });

  api.get('/agencies', async (c) => {
    const parsed = agenciesQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: 'Invalid query parameters', details: parsed.error.issues }, 400);
    }
    return c.json(
      await repo.listAgencies({
        ...parsed.data,
        agencyType: parsed.data.agencyType as AgencyType | 'all' | undefined,
      }),
    );
  });

  api.get('/agencies/points', async (c) => {
    const parsed = agencyPointsQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: 'Invalid query parameters', details: parsed.error.issues }, 400);
    }
    return c.json(
      await repo.getAgencyMapPoints({
        state: parsed.data.state,
        agencyType: parsed.data.agencyType as AgencyType | 'all' | undefined,
        category: parsed.data.category as EquipmentCategory | 'all' | undefined,
        demil: parsed.data.demil as DemilFilter | undefined,
        yearMin: parsed.data.yearMin,
        yearMax: parsed.data.yearMax,
        q: parsed.data.q,
      }),
    );
  });

  api.get('/agencies/:id', async (c) => {
    const parsedId = idParamSchema.safeParse(c.req.param('id'));
    if (!parsedId.success || parsedId.data < 1) {
      return c.json({ error: 'Agency ID must be a positive integer' }, 400);
    }
    const dossier = await repo.getAgencyDossier(parsedId.data);
    if (!dossier) {
      return c.json({ error: `Agency ${parsedId.data} not found` }, 404);
    }
    return c.json(dossier);
  });

  api.get('/agencies/:id/export.csv', async (c) => {
    const parsedId = idParamSchema.safeParse(c.req.param('id'));
    if (!parsedId.success || parsedId.data < 1) {
      return c.json({ error: 'Agency ID must be a positive integer' }, 400);
    }
    const data = await repo.getAgencyItemsForCsv(parsedId.data);
    if (!data) {
      return c.json({ error: `Agency ${parsedId.data} not found` }, 404);
    }

    const lines: string[] = [
      [
        'Agency ID',
        'Agency Name',
        'State',
        'Jurisdiction Type',
        'County FIPS',
        'County Name',
        'NSN',
        'FSC',
        'DEMIL',
        'Description',
        'Category',
        'Quantity',
        'Total Acquisition Value (USD)',
        'Unit Cost (USD)',
        'Latest Ship Date',
      ]
        .map(escapeCsvField)
        .join(','),
    ];

    for (const item of data.items) {
      lines.push(
        [
          data.agency.id,
          data.agency.agencyName,
          data.agency.stateCode,
          data.agency.agencyType,
          data.agency.fips ?? '',
          data.agency.countyName ?? '',
          item.nsn ?? '',
          item.fsc ?? '',
          item.demilCode ?? '',
          item.desc,
          item.category,
          item.qty,
          item.cost.toFixed(2),
          item.unitCost.toFixed(2),
          item.shipDate ?? '',
        ]
          .map(escapeCsvField)
          .join(','),
      );
    }

    const slug = data.agency.agencyName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    const filename = `1033-agency-${data.agency.id}-${slug || 'agency'}.csv`;

    return new Response(lines.join('\r\n') + '\r\n', {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  });

  api.get('/equipment', async (c) => {
    const parsed = equipmentQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: 'Invalid query parameters', details: parsed.error.issues }, 400);
    }
    return c.json(
      await repo.listEquipment({
        lens: parsed.data.lens,
        category: parsed.data.category as EquipmentCategory | 'all' | undefined,
        demil: parsed.data.demil as DemilFilter | undefined,
        search: parsed.data.search,
        sort: parsed.data.sort,
        order: parsed.data.order,
        limit: parsed.data.limit,
        offset: parsed.data.offset,
      }),
    );
  });

  api.get('/equipment/map', async (c) => {
    const parsed = equipmentMapQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: 'Invalid query parameters', details: parsed.error.issues }, 400);
    }
    return c.json(
      await repo.getEquipmentMap({
        lens: parsed.data.lens,
        q: parsed.data.q,
        category: parsed.data.category as EquipmentCategory | 'all' | undefined,
        demil: parsed.data.demil as DemilFilter | undefined,
        yearMin: parsed.data.yearMin,
        yearMax: parsed.data.yearMax,
      }),
    );
  });

  api.get('/activity', async (c) => {
    const parsed = activityQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: 'Invalid query parameters', details: parsed.error.issues }, 400);
    }
    return c.json(
      await repo.listActivity({
        ...parsed.data,
        category: parsed.data.category as EquipmentCategory | 'all' | undefined,
      }),
    );
  });

  api.get('/search', async (c) => {
    const parsed = searchQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: 'Query parameter q is required' }, 400);
    }
    return c.json(await repo.unifiedSearch(parsed.data.q, parsed.data.lens ?? 'active_2026'));
  });

  api.get('/compare', async (c) => {
    const parsed = compareQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json({ error: 'Invalid fips parameter', details: parsed.error.issues }, 400);
    }
    return c.json(
      await repo.compareCounties(parsed.data.fips, parsed.data.lens ?? 'active_2026'),
    );
  });

  api.all('*', (c) => c.json({ error: 'API endpoint not found' }, 404));

  return api;
}
