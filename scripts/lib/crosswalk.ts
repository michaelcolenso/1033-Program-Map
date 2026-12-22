import type { AgencyType, HardwareHighlights } from '../../shared/types.js';

export interface AgencyOverride {
  agencyType: AgencyType;
  fips: string | null;
  lat?: number | null;
  lng?: number | null;
  note?: string;
}

export interface CountyLookupEntry {
  fips: string;
  name: string;
  lat: number | null;
  lng: number | null;
}

export type PlaceCrosswalkMap = Record<string, [string, number, number]>;

export interface CrosswalkResult {
  agencyType: AgencyType;
  fips: string | null;
  lat: number | null;
  lng: number | null;
  matchMethod: string;
}

const STATEWIDE_RX =
  /\b(STATE POLICE|HIGHWAY PATROL|STATE PATROL|STATE BUREAU|GAME AND FISH|GAME & FISH|WILDLIFE|FISH AND GAME|FISH & GAME|NATURAL RESOURCES|DNR|CONSERVATION|CORRECTIONS|PRISON|PARKS AND|PARKS &|ATTORNEY GENERAL|ATTORNEY GEN|SECRETARY OF STATE|ALCOHOLIC BEVERAGE|ABC ENFORCEMENT|FORESTRY|FOREST SVC|FOREST SERVICE|STATE FIRE MARSHAL|CAPITOL POLICE|REVENUE|GAMING|LOTTERY|INSPECTOR GENERAL|DEPT OF TRANSPORTATION|DOT\b|MOTOR VEHICLE|STATE TROOP|TROOP [A-Z0-9]+\b|BUREAU OF INVESTIGATION|DIV OF CRIMINAL INV|SLED|FDLE|GBI|OSBI|TBI|KBI|SBI|ISP|CHP|FHP|ALEA|NYS ENCON|STATE LAW ENFORCEMENT|STATEWIDE|MARINE PATROL|MARINE RESOURCES|DRUG CONTROL|BUREAU OF NARCOTICS|NARCOTICS BUREAU|DEPT OF JUSTICE|DEPARTMENT OF JUSTICE|DIV OF INVESTIGATION|DIVISION OF INVESTIGATION|DEPT OF CRIM JUSTICE|FINANCIAL SERVICES|PAROLE AND PROBATION|PUBLIC SAFETY TRAINING CENTER)\b/i;

const CAMPUS_RX =
  /\b(UNIV|UNIVERSITY|COLLEGE|SCHOOL|ISD\b|CAMPUS|BOARD OF ED|INSTITUTE OF TECH|ACADEMY|COMMUNITY COL|TECH COL|POLYTECHNIC|HI_ED)\b/i;

const TRIBAL_RX =
  /\b(TRIBAL|INDIAN TRIBAL|NATION POLICE|INDIAN NATION|RESERVATION|BAND OF|TRIBE)\b/i;

const TASKFORCE_RX =
  /\b(TASK FORCE|DRUG TASK|DTF\b|MULTI[- ]?JURIS|HIDTA|INTERDICTION|JUDICIAL CIRCUIT|JUDICIAL DISTRICT|JUD COURT|DISTRICT ATTORNEY|DIST ATTY|PROSECUTOR|SOLICITOR|ATTORNEY'?S OFFICE|REGIONAL NARCOTICS|METROPOLITAN DRUG|METRO DRUG)\b/i;

const SHERIFF_RX =
  /\b(SHERIFF|SHERIFFS|SO\b|CSO\b|CSD\b|PSO\b|BSO\b|CO SO|COUNTY SO|PARISH SO|CONSTABLE|COUNTY POLICE|COUNTY PD|COUNTY DEPT|COUNTY CORONER|COUNTY DETENTION|COUNTY JAIL|DETENTION CENTER|CORRECTIONAL)\b/i;

const EXPLICIT_COUNTY_RX = /\b(COUNTY|CO|CTY|CNTY|CSO|PARISH|SHERIFF|SHERIFFS)\b/i;

const STATE_NAME_PREFIX_RX =
  /^(ALABAMA|ALASKA|ARIZONA|ARKANSAS|CALIFORNIA|COLORADO|CONNECTICUT|DELAWARE|FLORIDA|GEORGIA|HAWAII|IDAHO|ILLINOIS|INDIANA|IOWA|KANSAS|KENTUCKY|LOUISIANA|MAINE|MARYLAND|MASSACHUSETTS|MICHIGAN|MINNESOTA|MISSISSIPPI|MISSOURI|MONTANA|NEBRASKA|NEVADA|NEW HAMPSHIRE|NEW JERSEY|NEW MEXICO|NEW YORK|NORTH CAROLINA|NORTH DAKOTA|OHIO|OKLAHOMA|OREGON|PENNSYLVANIA|RHODE ISLAND|SOUTH CAROLINA|SOUTH DAKOTA|TENNESSEE|TEXAS|UTAH|VERMONT|VIRGINIA|WASHINGTON|WEST VIRGINIA|WISCONSIN|WYOMING|STATE|STATE OF)\s+(DEPT|DEPARTMENT)\s+OF\s+PUBLIC\s+SAFETY\b/i;

const TERRITORY_CODES = new Set(['GU', 'MP', 'VI']);

export function normalizeAgencyPlaceKey(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s*['’`]\s*/g, '')
    .replace(/\./g, '')
    .replace(/[-/_]/g, ' ')
    .replace(/&/g, ' AND ')
    .replace(/\bSAINT\b/g, 'ST')
    .replace(/\bSAINTE\b/g, 'STE')
    .replace(/\bMOUNT\b/g, 'MT')
    .replace(/\bFORT\b/g, 'FT')
    .replace(/\bCTY\b/g, 'COUNTY')
    .replace(/\bCNTY\b/g, 'COUNTY')
    .replace(/\bPAR\b/g, 'PARISH')
    .replace(/\bCO\b/g, 'COUNTY')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripAgencySuffixes(clean: string): string[] {
  const candidates: string[] = [];
  const noPrefix = clean
    .replace(/^(CITY OF|TOWN OF|VILLAGE OF|BOROUGH OF|TOWNSHIP OF|COUNTY OF|PARISH OF|THE)\s+/i, '')
    .trim();

  const stripped = noPrefix
    .replace(
      /\b(POLICE DEPARTMENT|POLICE DEPT|POLICE DIV|POLICE|PD|PSD|PBS|SHERIFFS OFFICE|SHERIFF OFFICE|SHERIFFS DEPT|SHERIFF DEPT|SHERIFF|CSO|CSD|PSO|BSO|SO|DEPT OF PUBLIC SAFETY|DEPARTMENT OF PUBLIC SAFETY|PUBLIC SAFETY|DPS|MARSHALS OFFICE|MARSHAL SERVICE|MARSHAL|CONSTABLE|MUNICIPAL|PROSECUTOR|METROPARKS|DISTRICT ATTORNEY|DIST ATTY|DEPT|DEPARTMENT|OFFICE|HI ED)\b.*$/i,
      '',
    )
    .trim();

  if (stripped) candidates.push(stripped);

  const noGeoMod = stripped
    .replace(/\b(METRO|METROPOLITAN|REGIONAL|TOWNSHIP|TWP|BOROUGH|BORO|VILLAGE|CITY|TOWN|COUNTY|PARISH)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (noGeoMod && noGeoMod !== stripped) {
    candidates.push(noGeoMod);
  }

  // Space-collapsed variant handles DeSoto vs De Soto, LaFollette vs La Follette
  if (stripped.includes(' ')) {
    candidates.push(stripped.replace(/\s+/g, ''));
  }

  if (/\b(TWP|TOWNSHIP)\b/i.test(noPrefix)) {
    const base = noPrefix.replace(/\b(TWP|TOWNSHIP)\b.*$/i, '').trim();
    if (base) {
      candidates.push(`${base} TWP`);
      candidates.push(`${base} TOWNSHIP`);
      candidates.push(base);
    }
  }

  if (noPrefix && !candidates.includes(noPrefix)) {
    candidates.push(noPrefix);
  }

  return candidates.filter((c) => c.length >= 2);
}

export function classifyAndCrosswalkAgency(
  stateCode: string,
  agencyName: string,
  opts: {
    placeCrosswalk: PlaceCrosswalkMap;
    countyLookup: Map<string, CountyLookupEntry>;
    overrides: Record<string, AgencyOverride>;
    isFederalSource?: boolean;
  },
): CrosswalkResult {
  const st = stateCode.trim().toUpperCase();
  const cleanName = agencyName.trim();
  const norm = normalizeAgencyPlaceKey(cleanName);
  const overrideKey = `${st}|${norm}`;
  const rawUpperKey = `${st}|${cleanName.toUpperCase()}`;
  const legacyNormKey = overrideKey.replace(/\bCOUNTY\b/g, 'CO');
  const exactOverride =
    opts.overrides[overrideKey] ??
    opts.overrides[rawUpperKey] ??
    opts.overrides[legacyNormKey];

  if (exactOverride) {
    let lat = exactOverride.lat ?? null;
    let lng = exactOverride.lng ?? null;
    if (exactOverride.fips && (lat === null || lng === null)) {
      const cty = opts.countyLookup.get(`FIPS|${exactOverride.fips}`);
      lat = cty?.lat ?? null;
      lng = cty?.lng ?? null;
    }
    return {
      agencyType: exactOverride.agencyType,
      fips: exactOverride.fips,
      lat,
      lng,
      matchMethod: 'override',
    };
  }

  if (
    opts.isFederalSource ||
    /^(DOJ|DHS|USDA|USFS|USMS|DEA|FBI|ATF|ICE|CBP|USDVA|NPS|BLM|USPS|FED)\b/i.test(cleanName)
  ) {
    return {
      agencyType: 'federal',
      fips: null,
      lat: null,
      lng: null,
      matchMethod: 'federal',
    };
  }

  if (TERRITORY_CODES.has(st)) {
    return {
      agencyType: 'territory',
      fips: null,
      lat: null,
      lng: null,
      matchMethod: 'territory',
    };
  }

  // Only treat "Dept of Public Safety" as statewide when unprefixed or prefixed with a state name/abbr
  const isStateLevelDps =
    /^(DEPT|DEPARTMENT)\s+OF\s+PUBLIC\s+SAFETY\b/i.test(cleanName) ||
    STATE_NAME_PREFIX_RX.test(cleanName) ||
    /^(?:AK|AL|AZ|AR|CA|CO|CT|DE|FL|GA|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)\s+(?:DEPT|DEPARTMENT)\s+OF\s+PUBLIC\s+SAFETY\b/i.test(cleanName) ||
    /^(AK|AL|AZ|AR|CA|CO|CT|DE|FL|GA|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)\s+DPS\b/i.test(
      cleanName,
    ) ||
    /^(DPS|STATE)\b/i.test(cleanName) ||
    (/\bDPS\b/i.test(cleanName) && /\bSTATE\b/i.test(cleanName)) ||
    (STATEWIDE_RX.test(cleanName) && !/\b(CITY|TOWN|VILLAGE|COUNTY|PARISH|SHERIFF)\b/i.test(cleanName));

  if (isStateLevelDps) {
    return {
      agencyType: 'statewide',
      fips: null,
      lat: null,
      lng: null,
      matchMethod: 'statewide',
    };
  }

  let agencyType: AgencyType = 'municipal_pd';
  if (TRIBAL_RX.test(cleanName)) {
    agencyType = 'tribal';
  } else if (TASKFORCE_RX.test(cleanName)) {
    agencyType = 'task_force';
  } else if (CAMPUS_RX.test(cleanName)) {
    agencyType = 'campus_school';
  } else if (SHERIFF_RX.test(cleanName)) {
    agencyType = 'county_sheriff';
  }

  const candidates = stripAgencySuffixes(norm);
  const mentionsCounty = EXPLICIT_COUNTY_RX.test(cleanName);

  // 1. Match county name FIRST for any agency mentioning County/Co/Cty/CSO/Parish/Sheriff
  // before falling back to Census Place matching (prevents tribe/town collisions).
  if (mentionsCounty || agencyType === 'county_sheriff') {
    for (const cand of candidates) {
      const hit = opts.countyLookup.get(`${st}|${cand}`);
      if (hit) {
        return {
          agencyType,
          fips: hit.fips,
          lat: hit.lat,
          lng: hit.lng,
          matchMethod: 'county_name',
        };
      }
    }
    // Check explicit "<name> COUNTY" substring inside normalized name
    const countyMatch = /\b([A-Z]+(?:\s+[A-Z]+)?)\s+(?:COUNTY|PARISH)\b/.exec(norm);
    if (countyMatch) {
      const rawPrefix = countyMatch[1].replace(/^(CITY|TOWN|VILLAGE|THE)\s+/, '').trim();
      const hit = opts.countyLookup.get(`${st}|${rawPrefix}`);
      if (hit) {
        return {
          agencyType,
          fips: hit.fips,
          lat: hit.lat,
          lng: hit.lng,
          matchMethod: 'county_name',
        };
      }
    }
  }

  // 2. Check Census Place / Township Gazetteer crosswalk
  for (const cand of candidates) {
    const hit = opts.placeCrosswalk[`${st}|${cand}`];
    if (hit) {
      return {
        agencyType,
        fips: hit[0],
        lat: hit[1],
        lng: hit[2],
        matchMethod: 'census_place',
      };
    }
  }

  // 3. Fallback to county name lookup
  for (const cand of candidates) {
    const hit = opts.countyLookup.get(`${st}|${cand}`);
    if (hit) {
      return {
        agencyType,
        fips: hit.fips,
        lat: hit.lat,
        lng: hit.lng,
        matchMethod: 'county_name',
      };
    }
  }

  // 4. Token-prefix fallback for campus/airport/task-force names containing a city or county name
  const tokens = norm.split(' ').filter((t) => t.length >= 3);
  for (let len = Math.min(3, tokens.length); len >= 1; len--) {
    for (let start = 0; start <= tokens.length - len; start++) {
      const slice = tokens.slice(start, start + len).join(' ');
      if (/^(POLICE|DEPT|SHERIFF|COUNTY|STATE|NORTH|SOUTH|EAST|WEST|CENTRAL|METRO|UNIV|UNIVERSITY|COLLEGE|SCHOOL|TASK|FORCE|DRUG)$/i.test(slice)) {
        continue;
      }
      const pHit = opts.placeCrosswalk[`${st}|${slice}`];
      if (pHit) {
        return {
          agencyType,
          fips: pHit[0],
          lat: pHit[1],
          lng: pHit[2],
          matchMethod: 'token_place',
        };
      }
      const cHit = opts.countyLookup.get(`${st}|${slice}`);
      if (cHit) {
        return {
          agencyType,
          fips: cHit.fips,
          lat: cHit.lat,
          lng: cHit.lng,
          matchMethod: 'token_county',
        };
      }
    }
  }

  // Check Puerto Rico municipalities fallback
  if (st === 'PR') {
    for (const cand of candidates) {
      const hit = opts.countyLookup.get(`PR|${cand}`);
      if (hit) {
        return {
          agencyType: 'territory',
          fips: hit.fips,
          lat: hit.lat,
          lng: hit.lng,
          matchMethod: 'pr_municipality',
        };
      }
    }
    return {
      agencyType: 'territory',
      fips: null,
      lat: null,
      lng: null,
      matchMethod: 'unmatched',
    };
  }

  return {
    agencyType,
    fips: null,
    lat: null,
    lng: null,
    matchMethod: 'unmatched',
  };
}

export function extractHardwareUnits(desc: string, qty: number): HardwareHighlights {
  const out: HardwareHighlights = {
    mraps: 0,
    aircraft: 0,
    firearms: 0,
    nightVision: 0,
    groundRobots: 0,
  };
  if (qty <= 0) return out;
  const d = desc.toUpperCase();
  if (/\b(MINE RESISTANT|MRAP)\b/.test(d)) {
    out.mraps = qty;
  } else if (/\b(HELICOPTER|AIRCRAFT, FIXED WING|AIRCRAFT, ROTARY WING|AIRPLANE,|UAV|UNMANNED AIR)\b/.test(d)) {
    out.aircraft = qty;
  } else if (/\b(RIFLE|PISTOL|SHOTGUN|CARBINE|REVOLVER|SUBMACHINE|MACHINE GUN)\b/.test(d) && !/\b(MOUNT|MAGAZINE|SLING|CASE|BARREL|HOLSTER|COVER|CLEANING|KIT)\b/.test(d)) {
    out.firearms = qty;
  } else if (/\b(NIGHT VISION|IMAGE INTENSIFIER|THERMAL|FLIR|MONOCULAR|GOGGLES,NIGHT)\b/.test(d) && !/\b(CASE|MOUNT|BAG|BATTERY|ADAPTER|CAP)\b/.test(d)) {
    out.nightVision = qty;
  } else if (/\b(UNMANNED VEHICLE,GROUND|PACKBOT|TALON|ROBOT)\b/.test(d)) {
    out.groundRobots = qty;
  }
  return out;
}
