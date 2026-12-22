# 1033 Program Map & Agency Atlas (v3)

Interactive investigative cartography and civic watchdog explorer for the U.S. Department of Defense **DLA LESO 1033 Program**, pairing **September 30, 2026** active property accountability records, **Q4 FY26** transfer justifications, and **2025 U.S. Census** county demographics alongside the preserved **2006–2014 NYT Upshot** historical comparison archive.

---

## Key Capabilities (v3 — 2026 Civic Watchdog & Agency Atlas)

- **Dual-Lens Architecture (`Active 2026` | `2006–2014 Archive`)**:
  - **Active Controlled Inventory (as of 2026-09-30)**: `68,729` property rows across `4,567` local, statewide, tribal, campus, territorial, and federal agencies with listed property, totaling **$1,583,728,322.14** in Original Acquisition Value (`Quantity × Unit OAV`). That is `68,665` state and local rows covering all listed holdings, plus `64` federal rows covering Q4 FY26 acquisitions only; any `68,665` figure excludes the federal rows.
  - **Historical Comparison Lens (2006–2014)**: Preserves all `78,677` NYT Upshot cumulative transfer records totaling **$1,407,347,019.78** across `2,471` counties (including restored MongoDB `$numberLong` aircraft records).
- **Jurisdiction Separation (No Capital-County Distortion)**:
  - **Local Agencies** (City Police, County Sheriffs, Campus/ISD, Tribal, Regional Task Forces) crosswalk to 5-digit county FIPS polygons (`98.97%` assigned to a county — `4,419 / 4,465` local agencies; this is coverage, not a measured accuracy rate) using 2025 U.S. Census Gazetteer place & county-subdivision tables.
  - **Statewide Patrols & Agencies** (`83` agencies, `$83.06M` OAV) and **Federal Agencies** (`11` agencies, `$263K` OAV, Q4 FY26 acquisitions only) are kept off county choropleths rather than assigned to the county where they are headquartered.
- **Authoritative DEMIL Tiers & 1990–2026 Ship-Date Policy Timeline**:
  - Filter active inventory by DoD Demilitarization code (`DEMIL D + C Controlled`, `D`, `C`, `F`, `Q`, `E`, `A`) classified via 4-digit Federal Supply Class (FSC) and item descriptions.
  - Scrub or click policy-era presets (`Pre-Ferguson <=2014`, `EO 13688`, `EO 13809`, `FY21 NDAA / EO 14074`, `EO 14148/14288`) directly on the map timeline dock.
- **Toggleable Agency Bubble Map Layer & Individual Agency Dossiers**:
  - Render geocoded local agencies as WebGL circle markers colored by jurisdiction type and click any agency (or statewide patrol in the Rankings Directory) to open its full `AgencyDrawer` with NSN/FSC/DEMIL ledger, timeline, Q4 justifications, and CSV export.
- **Q4 FY26 Shipments, Cancellations & Written Justifications Explorer**:
  - Search `1,910` completed shipments (`$38.65M`) and `2,502` DLA cancellations/rejections (`$88.92M`) from `2026-07-01 to 2026-09-30` with SQLite FTS5 indexing across written law enforcement justifications.

---

## Tech Stack

- **Frontend**: React 19, TypeScript 5.9, Vite 8, MapLibre GL JS 6 (WebGL choropleth + 3D extrusions + WebGL agency circle layer + CONUS SVG fallback), TopoJSON Client, Lucide Icons, Vanilla CSS design tokens
- **Backend & Storage**: Node.js 22 built-in `node:sqlite` (`DatabaseSync` read-only + FTS5 full-text indexes), Hono 5 REST API, Zod 4 query validation, Helmet-grade CSP & rate limiting
- **Edge Cache**: `build:data` writes `server/data-version.ts`, a hash of the raw inputs, overrides, and ETL code. Commit it when it changes; the Worker adds it to its internal cache key so updated data is never served from an old cache entry
- **ETL & Ingestion**: Native `fflate` + `fast-xml-parser` streaming XLSX workbook reader (`scripts/lib/xlsx.ts`), Census 2025 demographic & Gazetteer crosswalk builder (`scripts/fetch-reference-data.ts`, `scripts/lib/crosswalk.ts`), and `npm run ingest:dla`

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Refresh Census 2025 county estimates & Gazetteer crosswalks
npm run fetch:reference

# 3. Rebuild SQLite FTS5 DB & dual-lens TopoJSON from data/raw/dla/*.xlsx + 2006–2014 NDJSON
npm run ingest:dla

# 4. Run development servers (Vite + Hono API proxy)
npm run dev
```

### Custom DLA Release Drop-In

When DLA publishes a new quarterly LESO spreadsheet release:

```bash
npm run ingest:dla -- \
  --inventory data/raw/dla/DISP_AllStatesAndTerritories_09302026.xlsx \
  --activity  data/raw/dla/DISP_Shipments_Cancellations_07012026_09302026.xlsx \
  --federal   data/raw/dla/DISP_Federal_Agency_Acquisitions_Q4_FY26.xlsx \
  --as-of     2026-09-30
```

> Note: DLA's separate `FY25PublicDataAmmoTransferred.xlsx` link currently returns a soft-404 HTML page on `dla.mil`; the `--ammo` ingestion flag is built in whenever DLA restores that workbook.

---

## Production Build & Verification

`npm run build:data` must run before `npm test`: the tests read the gitignored `data/1033.sqlite` and `public/data/us-counties.topo.json`, which do not exist on a fresh clone. `npm run build` includes that step.

```bash
npm run build
npm run typecheck
npm run lint
npm test
PORT=8080 NODE_ENV=production node --no-warnings=ExperimentalWarning dist/server/server/index.js
```

---

## REST API Endpoints

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Health status, county count (`3,221`), agency count (`4,567`) |
| `GET /api/summary?lens=` | National totals, hardware tallies, DEMIL breakdown, yearly timeline, Q4 activity stats |
| `GET /api/counties` | Paginated/filterable county rankings (`lens`, `state`, `category`, `search`, `sort`) |
| `GET /api/counties/:fips` | Full county dossier (`2025 Census`, local agencies, DEMIL tiers, NSN/category ledger) |
| `GET /api/counties/:fips/export.csv` | Formula-safe RFC-4180 CSV download (`lens=active_2026 \| historical_2014`) |
| `GET /api/states` | State/territory breakdown distinguishing `localCountyCost` vs `statewideCost` |
| `GET /api/agencies` | Filterable directory across all `4,567` agencies (`state`, `agencyType`, FTS5 `search`) |
| `GET /api/agencies/points` | Geocoded local agency bubble points filtered by `category`, `demil`, `yearMin`/`yearMax`, `q` |
| `GET /api/agencies/:id` | Full individual agency dossier (inventory ledger, timeline, Q4 justifications) |
| `GET /api/agencies/:id/export.csv` | Formula-safe RFC-4180 CSV download for an individual agency |
| `GET /api/activity` | Paginated Q4 FY26 Shipments & Cancellations with FTS5 `activity_fts` justification search |
| `GET /api/equipment` | Catalog of distinct equipment descriptions (`lens`, `category`, `demil`, `search`) |
| `GET /api/equipment/map` | Dynamic per-county rollup matching FTS gear query, `category`, `demil`, and `yearMin`/`yearMax` |
| `GET /api/search?q=&lens=` | Unified FTS5 search across agencies, counties, states, equipment, and Q4 justifications |
| `GET /api/compare?fips=...&lens=` | Side-by-side comparison for up to 3 counties including shared military hardware |
