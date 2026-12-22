import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dbPath = resolve(process.cwd(), 'data/1033.sqlite');
const outDir = resolve(process.cwd(), 'data/d1-export');

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

function sqlLiteral(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 'NULL';
    return String(value);
  }
  if (typeof value === 'bigint') return String(value);
  const str = String(value);
  return `'${str.replace(/'/g, "''")}'`;
}

const db = new DatabaseSync(dbPath, { readOnly: true });

// 1. Schema file (tables + FTS5 virtual tables + indexes, excluding sqlite internals)
const schemaLines: string[] = [];
const tableOrder = [
  'metadata',
  'states',
  'counties',
  'agencies',
  'active_items',
  'active_equipment_catalog',
  'quarterly_activity',
  'timeline_yearly',
  'items',
  'equipment_catalog',
];

const ftsTables = [
  'counties_fts',
  'agencies_fts',
  'active_equipment_fts',
  'equipment_fts',
  'activity_fts',
];

for (const name of [...ftsTables, ...tableOrder].reverse()) {
  schemaLines.push(`DROP TABLE IF EXISTS ${name};`);
}

for (const name of tableOrder) {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(name) as { sql: string } | undefined;
  if (row?.sql) schemaLines.push(`${row.sql};`);
}

for (const name of ftsTables) {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(name) as { sql: string } | undefined;
  if (row?.sql) schemaLines.push(`${row.sql};`);
}

const indexes = db
  .prepare(
    "SELECT sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL AND tbl_name NOT LIKE '%_fts%'",
  )
  .all() as Array<{ sql: string }>;
for (const idx of indexes) {
  schemaLines.push(`${idx.sql};`);
}

writeFileSync(resolve(outDir, '00-schema.sql'), schemaLines.join('\n') + '\n', 'utf8');

// 2. Data files chunked cleanly (~200-row multi-value INSERTs, max ~4 MB per file for fast D1 uploads)
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const BATCH_ROWS = 40;
let fileIdx = 1;
let currentLines: string[] = [];
let currentBytes = 0;

function flushChunk(): void {
  if (currentLines.length === 0) return;
  const filename = `${String(fileIdx).padStart(2, '0')}-data.sql`;
  writeFileSync(resolve(outDir, filename), currentLines.join('\n') + '\n', 'utf8');
  console.log(`[export:d1] Wrote ${filename} (${(currentBytes / 1024 / 1024).toFixed(2)} MB)`);
  fileIdx += 1;
  currentLines = [];
  currentBytes = 0;
}

function pushStatement(stmt: string): void {
  const bytes = Buffer.byteLength(stmt, 'utf8') + 1;
  if (currentBytes > 0 && currentBytes + bytes > MAX_FILE_BYTES) {
    flushChunk();
  }
  currentLines.push(stmt);
  currentBytes += bytes;
}

for (const table of tableOrder) {
  const cols = (
    db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>
  ).map((c) => c.name);
  const colList = cols.map((c) => `"${c}"`).join(', ');
  const rows = db.prepare(`SELECT * FROM ${table}`).all() as Array<Record<string, unknown>>;
  console.log(`[export:d1] Exporting ${table}: ${rows.length} rows`);

  for (let i = 0; i < rows.length; i += BATCH_ROWS) {
    const slice = rows.slice(i, i + BATCH_ROWS);
    const values = slice
      .map((r) => `(${cols.map((c) => sqlLiteral(r[c])).join(', ')})`)
      .join(', ');
    pushStatement(`INSERT INTO ${table} (${colList}) VALUES ${values};`);
  }
}

// 3. Populate FTS5 tables directly from the loaded tables on D1
flushChunk();
const ftsPopulateLines = [
  `INSERT INTO counties_fts(fips, name, state_name, state_code) SELECT fips, name, state_name, state_code FROM counties;`,
  `INSERT INTO agencies_fts(rowid, agency_name, state_code, county_name, agency_type) SELECT id, agency_name, state_code, COALESCE(county_name, ''), agency_type FROM agencies;`,
  `INSERT INTO active_equipment_fts(rowid, desc, category) SELECT rowid, desc, category FROM active_equipment_catalog;`,
  `INSERT INTO equipment_fts(rowid, desc, category) SELECT rowid, desc, category FROM equipment_catalog;`,
  `INSERT INTO activity_fts(rowid, item_name, station_name, justification, reason_cancelled) SELECT id, item_name, station_name, justification, COALESCE(reason_cancelled, '') FROM quarterly_activity;`,
];
writeFileSync(resolve(outDir, '99-fts.sql'), ftsPopulateLines.join('\n') + '\n', 'utf8');
console.log(`[export:d1] Done! Wrote schema + ${fileIdx - 1} data chunks + 99-fts.sql to ${outDir}`);
db.close();
