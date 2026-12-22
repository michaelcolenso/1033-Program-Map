import type { CategoryMeta, EquipmentCategory } from './types.js';

export const CATEGORIES: readonly CategoryMeta[] = [
  {
    slug: 'armored_vehicles',
    label: 'Armored & Tactical Vehicles',
    shortLabel: 'Armored',
    color: '#8E1B24',
    darkColor: '#E05555',
    description: 'Mine-resistant ambush protected (MRAP) vehicles, armored personnel carriers, HMMWVs, and combat tactical vehicles.',
  },
  {
    slug: 'aircraft',
    label: 'Aircraft & Helicopters',
    shortLabel: 'Aircraft',
    color: '#B84A27',
    darkColor: '#EC7B4B',
    description: 'Observation and utility helicopters, fixed-wing cargo aircraft, UAVs, rotors, and aviation power units.',
  },
  {
    slug: 'weapons',
    label: 'Firearms & Weapons',
    shortLabel: 'Firearms',
    color: '#9C6218',
    darkColor: '#DDA043',
    description: '5.56mm and 7.62mm rifles, pistols, riot shotguns, grenade launchers, bayonets, and magazines.',
  },
  {
    slug: 'optics_nvg',
    label: 'Night Vision & Optics',
    shortLabel: 'Optics & NVG',
    color: '#2F6B60',
    darkColor: '#4CAE9D',
    description: 'Image intensifiers, night-vision goggles, thermal imaging, infrared illuminators, and reflex weapon sights.',
  },
  {
    slug: 'tactical_gear',
    label: 'Tactical & Protective Gear',
    shortLabel: 'Tactical Gear',
    color: '#3D5A80',
    darkColor: '#6C94C4',
    description: 'Body armor, ballistic helmets, riot shields, EOD/bomb disposal robots, CBRN masks, and field packs.',
  },
  {
    slug: 'vehicles_machinery',
    label: 'Utility Vehicles & Machinery',
    shortLabel: 'Utility & Heavy',
    color: '#6F5E4D',
    darkColor: '#A99681',
    description: 'Utility trucks, cargo trailers, tractors, forklifts, watercraft, patrol cutters, and diesel generators.',
  },
  {
    slug: 'comms_electronics',
    label: 'Comms, Surveillance & Tech',
    shortLabel: 'Comms & Tech',
    color: '#5C4B73',
    darkColor: '#9784B5',
    description: 'Tactical radios, mobile satellite systems, radar/sonar sensors, cameras, and ruggedized computers.',
  },
  {
    slug: 'other',
    label: 'General Equipment & Supplies',
    shortLabel: 'General Supply',
    color: '#7A7972',
    darkColor: '#9A9890',
    description: 'Medical equipment, maintenance shop tools, modular shelters, containers, lighting, and miscellaneous supplies.',
  },
] as const;

export const CATEGORY_MAP: Record<EquipmentCategory, CategoryMeta> = CATEGORIES.reduce(
  (acc, item) => {
    acc[item.slug] = item;
    return acc;
  },
  {} as Record<EquipmentCategory, CategoryMeta>,
);

const CATEGORY_RULES: ReadonlyArray<{ slug: EquipmentCategory; pattern: RegExp }> = [
  {
    slug: 'armored_vehicles',
    pattern: /\b(MINE RESISTANT|MRAP|ARMORED|CARRIER,PERSONNEL|COMBAT\/ASSAULT\/TACTICAL|TACTICAL WHEELED|UP-ARMORED|HUMVEE|HMMWV|HIGH MOBILITY|HALF TRACK|AMPHIBIOUS ASSAULT|TANK,COMBAT|VEHICLE,COMBAT)\b/i,
  },
  {
    slug: 'aircraft',
    pattern: /\b(HELICOPTER|AIRCRAFT|AIRPLANE|ROTOR|UAV|UNMANNED AIR|DRONE|FIXED WING|ROTARY WING|GLIDER|FUSELAGE|TURBOSHAFT|JET ENGINE|AVIONICS|POWER UNIT,AIRCRAF)\b/i,
  },
  {
    slug: 'weapons',
    pattern: /\b(RIFLE|PISTOL|SHOTGUN|CARBINE|MACHINE GUN|SUBMACHINE|GRENADE|LAUNCHER|BAYONET|REVOLVER|GUN,|WEAPON|FIREARM|BARREL,RIFLE|MAGAZINE,CARTRIDGE|AMMUNITION|CARTRIDGE|SILENCER|SUPPRESSOR|M16|M14|M4|M79)\b/i,
  },
  {
    slug: 'optics_nvg',
    pattern: /\b(NIGHT VISION|IMAGE INTENSIFIER|THERMAL|INFRARED|SIGHT,REFLEX|SIGHT,BORE|SIGHT,FRONT|SIGHT,REAR|TELESCOPE|BINOCULAR|RANGEFINDER|LASER|PERISCOPE|OPTICAL|FLIR|AIMING|ILLUMINATOR,INFRARED|GOGGLES,NIGHT|MONOCULAR|SCOPE)\b/i,
  },
  {
    slug: 'tactical_gear',
    pattern: /\b(ARMOR,BODY|BODY ARMOR|HELMET|SHIELD|RIOT|GAS MASK|MASK,CHEMICAL|CHEMICAL|BIOLOGICAL|PROTECTIVE|CAMOUFLAGE|ASSAULT PACK|FIELD PACK|TACTICAL|HOLSTER|VEST|BALLISTIC|BOMB|EXPLOSIVE|DISPOSAL|EOD|HANDCUFF|BATON|PARACHUTE|COLD WEATHER|SLEEPING BAG|MODULAR SLEEP|TENT|BOOTS|UNIFORM|PARKAS?|TROUSERS|COAT|SHIRT|MK3MOD0)\b/i,
  },
  {
    slug: 'vehicles_machinery',
    pattern: /\b(TRUCK|SEMITRAILER|TRAILER|TRACTOR|FORK|FORKLIFT|CRANE|EXCAVATOR|LOADER|GRADER|BULLDOZER|GENERATOR|BOAT|WATERCRAFT|VESSEL|CUTTER,AREA|MOTORCYCLE|AUTOMOBILE|SEDAN|VAN|BUS|AMBULANCE|FIRE FIGHTING|SNOWMOBILE|UTILITY VEHICLE|ALL TERRAIN|ATV|ENGINE,|COMPRESSOR|PUMP|CONTAINER HANDLER|CARRIER,CARGO)\b/i,
  },
  {
    slug: 'comms_electronics',
    pattern: /\b(RADIO|COMMUN|SOMS-B|RADAR|SONAR|COMPUTER|SERVER|CAMERA|VIDEO|MONITOR|LAPTOP|ANTENNA|TELEPHONE|SATELLITE|GPS|NAVIGATION|TRANSPONDER|RECEIVER|TRANSMITTER|AMPLIFIER|SWITCH|ROUTER|PRINTER|SCANNER|MICROPHONE|HEADSET|INTERCOM|ADP|ELECTRONIC|DETECTOR|SENSOR|SURVEILLANCE|TEST FACILITY ELECT)\b/i,
  },
];

export function classifyEquipment(desc: string): EquipmentCategory {
  const cleaned = desc.trim();
  if (!cleaned || /^\d+$/.test(cleaned)) {
    return 'other';
  }
  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(cleaned)) {
      return rule.slug;
    }
  }
  return 'other';
}
