import { classifyEquipment } from './categories.js';
import type { AgencyType, DemilCode, EquipmentCategory } from './types.js';

export interface DemilMeta {
  code: DemilCode;
  label: string;
  shortLabel: string;
  tier: 'combat' | 'sensitive' | 'standard';
  color: string;
  darkColor: string;
  description: string;
}

export const DEMIL_CODES: readonly DemilMeta[] = [
  {
    code: 'D',
    label: 'DEMIL D — Destruction Required',
    shortLabel: 'DEMIL D (Controlled)',
    tier: 'combat',
    color: '#8E1B24',
    darkColor: '#E05555',
    description:
      'Munitions List and controlled military property (rifles, MRAPs, night vision) requiring total destruction upon final disposal.',
  },
  {
    code: 'C',
    label: 'DEMIL C — Key Parts Destroyed',
    shortLabel: 'DEMIL C (Controlled)',
    tier: 'combat',
    color: '#B84A27',
    darkColor: '#EC7B4B',
    description:
      'Controlled military equipment (tactical vehicles, aircraft systems) requiring removal or destruction of key military features.',
  },
  {
    code: 'F',
    label: 'DEMIL F — Special Instructions',
    shortLabel: 'Controlled (DEMIL F)',
    tier: 'sensitive',
    color: '#9C6218',
    darkColor: '#DDA043',
    description:
      'Controlled hardware requiring specific Defense Logistics Agency item-manager demilitarization instructions.',
  },
  {
    code: 'Q',
    label: 'DEMIL Q — Commerce Controlled',
    shortLabel: 'Commerce (DEMIL Q)',
    tier: 'sensitive',
    color: '#3D5A80',
    darkColor: '#6C94C4',
    description:
      'Commerce Control List dual-use hardware such as reflex weapon sights, EOD ground robots, and tactical optics.',
  },
  {
    code: 'E',
    label: 'DEMIL E — Controlled Verification',
    shortLabel: 'Controlled (DEMIL E)',
    tier: 'standard',
    color: '#5C4B73',
    darkColor: '#9784B5',
    description:
      'Items requiring additional verification or specialized controlled disposition protocols.',
  },
  {
    code: 'A',
    label: 'DEMIL A — Non-Controlled',
    shortLabel: 'Standard (DEMIL A)',
    tier: 'standard',
    color: '#7A7972',
    darkColor: '#9A9890',
    description:
      'Non-controlled commercial-equivalent items that typically drop off active LESO property books after agency receipt.',
  },
] as const;

export const DEMIL_MAP: Record<DemilCode, DemilMeta> = Object.fromEntries(
  DEMIL_CODES.map((d) => [d.code, d]),
) as Record<DemilCode, DemilMeta>;

export interface AgencyTypeMeta {
  type: AgencyType;
  label: string;
  shortLabel: string;
  color: string;
  darkColor: string;
  mapsToCounty: boolean;
}

export const AGENCY_TYPES: readonly AgencyTypeMeta[] = [
  {
    type: 'municipal_pd',
    label: 'Municipal / City Police',
    shortLabel: 'City Police',
    color: '#9E2A2B',
    darkColor: '#DF4B2C',
    mapsToCounty: true,
  },
  {
    type: 'county_sheriff',
    label: 'County Sheriff / Police',
    shortLabel: 'Sheriff / County',
    color: '#B45309',
    darkColor: '#E09132',
    mapsToCounty: true,
  },
  {
    type: 'campus_school',
    label: 'Campus / School Police',
    shortLabel: 'Campus / ISD',
    color: '#3D5A80',
    darkColor: '#6C94C4',
    mapsToCounty: true,
  },
  {
    type: 'tribal',
    label: 'Tribal Law Enforcement',
    shortLabel: 'Tribal',
    color: '#2F6B60',
    darkColor: '#4CAE9D',
    mapsToCounty: true,
  },
  {
    type: 'task_force',
    label: 'Task Force / Multi-Jurisdiction',
    shortLabel: 'Task Force',
    color: '#5C4B73',
    darkColor: '#9784B5',
    mapsToCounty: true,
  },
  {
    type: 'statewide',
    label: 'Statewide Agency / Patrol',
    shortLabel: 'Statewide',
    color: '#18181B',
    darkColor: '#D6D3CD',
    mapsToCounty: false,
  },
  {
    type: 'federal',
    label: 'Federal Law Enforcement',
    shortLabel: 'Federal',
    color: '#4B5563',
    darkColor: '#9CA3AF',
    mapsToCounty: false,
  },
  {
    type: 'territory',
    label: 'U.S. Territory Agency',
    shortLabel: 'Territory',
    color: '#6F5E4D',
    darkColor: '#A99681',
    mapsToCounty: true,
  },
] as const;

export const AGENCY_TYPE_MAP: Record<AgencyType, AgencyTypeMeta> = Object.fromEntries(
  AGENCY_TYPES.map((a) => [a.type, a]),
) as Record<AgencyType, AgencyTypeMeta>;

export interface PolicyMilestone {
  year: number;
  code: string;
  label: string;
  summary: string;
  range: [number, number];
}

export const POLICY_MILESTONES: readonly PolicyMilestone[] = [
  {
    year: 2014,
    code: '2014 Scrutiny',
    label: 'Pre-Ferguson Peak (≤2014)',
    summary: 'Height of MRAP and tactical equipment transfers prior to 2014 Ferguson oversight.',
    range: [1990, 2014],
  },
  {
    year: 2015,
    code: 'EO 13688',
    label: 'EO 13688 Restrictions (2015–2016)',
    summary: 'Obama Executive Order 13688 prohibited tracked vehicles, bayonets, and grenade launchers.',
    range: [2015, 2016],
  },
  {
    year: 2017,
    code: 'EO 13809',
    label: 'EO 13809 Rollback (2017–2020)',
    summary: 'Trump Executive Order 13809 rescinded EO 13688 equipment restrictions.',
    range: [2017, 2020],
  },
  {
    year: 2021,
    code: 'FY21 NDAA',
    label: 'FY21 NDAA & EO 14074 (2021–2024)',
    summary: 'Congress banned bayonets and weaponized drones; EO 14074 tightened non-commercial vehicle rules.',
    range: [2021, 2024],
  },
  {
    year: 2025,
    code: 'EO 14148/14288',
    label: 'EO 14148 / 14288 Era (2025–2026)',
    summary: 'Rescinded EO 14074 restrictions and directed expanded surplus transfers to law enforcement.',
    range: [2025, 2026],
  },
] as const;

const FSC_TO_CATEGORY: Record<string, EquipmentCategory> = {
  // Weapons & Ammunition
  '1005': 'weapons',
  '1010': 'weapons',
  '1015': 'weapons',
  '1020': 'weapons',
  '1025': 'weapons',
  '1040': 'weapons',
  '1055': 'weapons',
  '1090': 'weapons',
  '1095': 'weapons',
  '1305': 'weapons',
  '1330': 'weapons',
  '1365': 'weapons',
  // Optics & Night Vision
  '1240': 'optics_nvg',
  '5855': 'optics_nvg',
  '6650': 'optics_nvg',
  // Aircraft & Helicopters
  '1510': 'aircraft',
  '1520': 'aircraft',
  '1550': 'aircraft',
  '1560': 'aircraft',
  '1615': 'aircraft',
  '1620': 'aircraft',
  '1630': 'aircraft',
  '1650': 'aircraft',
  '1660': 'aircraft',
  '1680': 'aircraft',
  '1710': 'aircraft',
  '1720': 'aircraft',
  '1730': 'aircraft',
  '2840': 'aircraft',
  // Armored & Combat Vehicles
  '2350': 'armored_vehicles',
  '2355': 'armored_vehicles',
  // Utility Vehicles, Watercraft, Trailers, Machinery
  '1740': 'vehicles_machinery',
  '1905': 'vehicles_machinery',
  '1915': 'vehicles_machinery',
  '1925': 'vehicles_machinery',
  '1940': 'vehicles_machinery',
  '1945': 'vehicles_machinery',
  '1990': 'vehicles_machinery',
  '2305': 'vehicles_machinery',
  '2310': 'vehicles_machinery',
  '2320': 'vehicles_machinery',
  '2330': 'vehicles_machinery',
  '2340': 'vehicles_machinery',
  '2410': 'vehicles_machinery',
  '2420': 'vehicles_machinery',
  '2430': 'vehicles_machinery',
  '2805': 'vehicles_machinery',
  '2815': 'vehicles_machinery',
  '3805': 'vehicles_machinery',
  '3810': 'vehicles_machinery',
  '3825': 'vehicles_machinery',
  '3930': 'vehicles_machinery',
  '4210': 'vehicles_machinery',
  '6115': 'vehicles_machinery',
  // Tactical, EOD, Armor, Protective Gear
  '1385': 'tactical_gear',
  '2540': 'tactical_gear',
  '4230': 'tactical_gear',
  '4240': 'tactical_gear',
  '8415': 'tactical_gear',
  '8465': 'tactical_gear',
  '8470': 'tactical_gear',
  // Comms, Surveillance & Electronics
  '5805': 'comms_electronics',
  '5810': 'comms_electronics',
  '5815': 'comms_electronics',
  '5820': 'comms_electronics',
  '5821': 'comms_electronics',
  '5825': 'comms_electronics',
  '5826': 'comms_electronics',
  '5830': 'comms_electronics',
  '5835': 'comms_electronics',
  '5840': 'comms_electronics',
  '5841': 'comms_electronics',
  '5845': 'comms_electronics',
  '5850': 'comms_electronics',
  '5860': 'comms_electronics',
  '5865': 'comms_electronics',
  '5895': 'comms_electronics',
  '5965': 'comms_electronics',
  '6625': 'comms_electronics',
  '6665': 'comms_electronics',
  '6710': 'comms_electronics',
  '6720': 'comms_electronics',
  '6730': 'comms_electronics',
  '7010': 'comms_electronics',
  '7021': 'comms_electronics',
  '7025': 'comms_electronics',
  '7035': 'comms_electronics',
  '7045': 'comms_electronics',
  '7050': 'comms_electronics',
};

export function extractFscFromNsn(nsn: string): string {
  const digits = nsn.replace(/[^0-9A-Za-z]/g, '');
  return digits.slice(0, 4).toUpperCase();
}

export function classifyByNsnOrDesc(nsn: string, desc: string): EquipmentCategory {
  const fsc = extractFscFromNsn(nsn);

  // Explicit description overrides for high-signal items (e.g. armored HMMWVs in 2320)
  if (/\b(MINE RESISTANT|MRAP|UP-ARMORED|ARMORED|CARRIER,PERSONNEL)\b/i.test(desc)) {
    return 'armored_vehicles';
  }
  if (/\b(UNMANNED VEHICLE,GROUND|PACKBOT|TALON|ROBOT|EOD|BOMB)\b/i.test(desc)) {
    return 'tactical_gear';
  }

  const byFsc = FSC_TO_CATEGORY[fsc];
  if (byFsc) {
    return byFsc;
  }

  return classifyEquipment(desc);
}

export function normalizeDemilCode(raw: string): DemilCode {
  const upper = raw.trim().toUpperCase();
  if (upper === 'D' || upper === 'C' || upper === 'F' || upper === 'Q' || upper === 'E' || upper === 'A') {
    return upper;
  }
  return 'A';
}
