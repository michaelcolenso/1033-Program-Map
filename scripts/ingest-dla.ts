import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildDataArtifacts } from './build-data.js';
import { readXlsxSheets } from './lib/xlsx.js';

function parseArgs(argv: string[]): Record<string, string> {
  const args: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const val = argv[i + 1];
      if (val && !val.startsWith('--')) {
        args[key] = val;
        i += 1;
      } else {
        args[key] = 'true';
      }
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const rootDir = process.cwd();
  const dlaDir = resolve(rootDir, 'data/raw/dla');
  mkdirSync(dlaDir, { recursive: true });

  const targetInv = resolve(dlaDir, 'DISP_AllStatesAndTerritories_09302026.xlsx');
  const targetAct = resolve(dlaDir, 'DISP_Shipments_Cancellations_07012026_09302026.xlsx');
  const targetFed = resolve(dlaDir, 'DISP_Federal_Agency_Acquisitions_Q4_FY26.xlsx');

  if (args.inventory) {
    const src = resolve(args.inventory);
    if (!existsSync(src)) throw new Error(`Missing --inventory file: ${src}`);
    const sheets = readXlsxSheets(readFileSync(src));
    if (sheets.length === 0) throw new Error(`Invalid inventory XLSX: ${src}`);
    copyFileSync(src, targetInv);
    console.log(`[ingest:dla] Copied inventory workbook (${sheets.length} sheets) -> ${targetInv}`);
  }

  if (args.activity) {
    const src = resolve(args.activity);
    if (!existsSync(src)) throw new Error(`Missing --activity file: ${src}`);
    const sheets = readXlsxSheets(readFileSync(src));
    if (sheets.length === 0) throw new Error(`Invalid activity XLSX: ${src}`);
    copyFileSync(src, targetAct);
    console.log(`[ingest:dla] Copied activity workbook (${sheets.length} sheets) -> ${targetAct}`);
  }

  if (args.federal) {
    const src = resolve(args.federal);
    if (!existsSync(src)) throw new Error(`Missing --federal file: ${src}`);
    const sheets = readXlsxSheets(readFileSync(src));
    if (sheets.length === 0) throw new Error(`Invalid federal XLSX: ${src}`);
    copyFileSync(src, targetFed);
    console.log(`[ingest:dla] Copied federal workbook (${sheets.length} sheets) -> ${targetFed}`);
  }

  if (args.ammo) {
    console.log(
      `[ingest:dla] Note: Optional --ammo workbook (${args.ammo}) acknowledged; DLA's public FY25 ammo link currently returns 404.`,
    );
  }

  console.log('[ingest:dla] Rebuilding SQLite FTS5 database and enriched TopoJSON...');
  const audit = await buildDataArtifacts({
    rootDir,
    asOfDate: args['as-of'] ?? '2026-09-30',
  });

  console.log('\n[ingest:dla] Crosswalk Audit Summary:');
  console.log(`  Total Agencies:      ${audit.totalAgencies.toLocaleString()}`);
  console.log(`  Local Matched:       ${audit.localMatched.toLocaleString()} / ${audit.localAgencies.toLocaleString()} (${audit.localMatchRate}%)`);
  console.log(`  Statewide Agencies:  ${audit.statewideCount} ($${audit.statewideCost.toLocaleString()})`);
  console.log(`  Federal Agencies:    ${audit.federalCount} ($${audit.federalCost.toLocaleString()})`);
  console.log(`  Unmatched Local:     ${audit.unmatchedCount} ($${audit.unmatchedCost.toLocaleString()})`);
}

main().catch((err) => {
  console.error('[ingest:dla] Failed:', err);
  process.exit(1);
});
