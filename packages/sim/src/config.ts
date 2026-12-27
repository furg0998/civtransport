import type {
  BuildableRoadSurface,
  CivTechId,
  PlayerTechId,
  ResourceKind,
  RoadSurface,
  TechDefinition,
  TerrainType,
  VehicleKind,
} from './types.js';

export const SIM_CONFIG = {
  INITIAL_DISCOVERY_RADIUS: 5,
  /** A physically founded town surveys three rings around its centre. */
  SETTLEMENT_DISCOVERY_RADIUS: 3,
  // ─── Pacing ────────────────────────────────────────────────────────
  SECONDS_PER_MONTH: 12,
  MONTHS_PER_YEAR: 12,
  FIXED_STEP_SECONDS: 0.025,
  /** Global throttle on all transporter movement speed (1 = def values). */
  VEHICLE_SPEED_SCALE: 0.3,
  /** One onboard barge second counts as half a land second for payment retention. */
  BARGE_CARGO_AGE_MULT: 0.5,
  /** Lower bound on per-edge traversal cost so vehicles never cross instantly. */
  MIN_EDGE_COST: 0.4,
  /** Min edge-progress spacing behind a same-direction vehicle on single-lane roads. */
  MIN_FOLLOW_GAP: 0.22,
  /** Unloading takes this fraction of a vehicle's load time. */
  UNLOAD_TIME_FACTOR: 0.7,
  /** Seconds a vehicle waits before retrying a blocked load/unload. */
  WAIT_RETRY_SECONDS: 1.0,

  // ─── Player economy ────────────────────────────────────────────────
  STARTING_MONEY: 420,
  /** Global scale on all delivery payouts (1 = cargo def values). */
  DELIVERY_PAYOUT_SCALE: 0.4,
  /** Global scale on monthly vehicle upkeep. */
  UPKEEP_SCALE: 1.0,
  STATION_BUILD_COST: 65,
  WHARF_BUILD_COST: 100,
  WHARF_STORAGE: 120,
  VEHICLE_RESALE_MULT: 0.5,
  DIRT_UPGRADE_COST: 16,
  COBBLE_UPGRADE_COST: 30,
  MIN_ROAD_SEGMENT_COST: 8,
  /** Fraction of tile road cost charged for the already-anchored tile. */
  ROAD_ANCHOR_TILE_FRACTION: 0.5,
  /** Fraction of tile road cost charged when edging into an existing road. */
  ROAD_JUNCTION_TILE_FRACTION: 0.45,
  /** Payout bonus when a city is short on food. */
  URGENT_FOOD_THRESHOLD: 2,
  URGENT_FOOD_BONUS: 1.25,
  /** Payout bonus for cargo a city construction project still needs. */
  PROJECT_CARGO_BONUS: 1.3,
  MAX_TILE_STOCKPILE: 80,

  // ─── Transport tech effects (player tree) ──────────────────────────
  PACK_SADDLES_CAPACITY_MULT: 1.3,
  REINFORCED_AXLES_CAPACITY_MULT: 1.35,
  REINFORCED_AXLES_CART_UPKEEP_MULT: 0.75,
  TIMBER_BRIDGES_COST_MULT: 0.6,
  TIMBER_BRIDGES_SPEED_MULT: 1.2,
  WAYSTATION_PAYOUT_MULT: 1.2,
  WAYSTATION_LOAD_TIME_MULT: 0.6,

  // ─── Civilisation tech effects (civ tree) ──────────────────────────
  GRANARIES_FARM_MULT: 1.15,
  GRANARIES_RESILIENCE_BONUS: 6,
  FORESTRY_WOOD_MULT: 1.35,
  MASONRY_STONE_MULT: 1.35,
  MASONRY_BUILD_SPEED_MULT: 1.25,
  METALLURGY_WEALTH_MULT: 1.25,
  URBAN_PLANNING_HOUSE_CAPACITY: 15,
  URBAN_PLANNING_SETTLER_RATE: 14,
  URBAN_PLANNING_CAPACITY_BONUS: 3,

  // ─── City economy ──────────────────────────────────────────────────
  DEFAULT_RESILIENCE_CAP: 6,
  RESILIENCE_PER_SURPLUS_YEAR: 2,
  /** Prototype denominator floor for proportional shortage severity. */
  MIN_SHORTAGE_DEMAND: 1,
  /** Months of stored food needed before a growth bonus kicks in. */
  RESILIENCE_GROWTH_THRESHOLD: 2,
  FOOD_BASE_PRODUCTION: 9.5,
  FOOD_PRODUCTION_PER_HOUSE: 0.55,
  FOOD_PER_POP: 0.36,
  WEALTH_PER_POP: 0.16,
  WEALTH_PER_WORKSHOP: 3.0,
  CITY_WEALTH_PER_100_CARGO: 2,
  CITY_WEALTH_DELIVERY_MULT: 4,
  POP_GROWTH_BASE: 0.35,
  POP_GROWTH_PER_SURPLUS: 0.14,
  POP_GROWTH_SURPLUS_CAP: 1.6,
  POP_GROWTH_RESILIENCE_BONUS: 0.25,
  POP_DECLINE_PER_MONTH: 0.5,
  MIN_CITY_POPULATION: 10,
  CITY_EXPANSION_RADIUS: 3,
  /** Radius around a city center that only that city may build inside. */
  TERRITORY_RADIUS: 4,
  /** Mail units generated per month per citizen, stockpiled at the city hall. */
  MAIL_PER_POP: 0.06,

  // ─── City construction projects ────────────────────────────────────
  CITY_HALL_HOUSING: 10,
  HOUSE_HOUSING_CAPACITY: 12,
  HOUSING_SHORTAGE_MARGIN: 6,
  HOUSE_PROJECT_WEALTH: 28,
  HOUSE_PROJECT_MONTHS: 12,
  HOUSE_PROJECT_WOOD: 24,
  WORKSHOP_MIN_HOUSES: 3,
  HOUSES_PER_WORKSHOP: 2,
  /** Full quota adds this fraction of base construction speed (prototype). */
  PROJECT_MATERIAL_SPEED_BONUS: 1,
  WORKSHOP_PROJECT_WEALTH: 48,
  WORKSHOP_PROJECT_MONTHS: 18,
  WORKSHOP_PROJECT_WOOD: 24,
  WORKSHOP_PROJECT_STONE: 18,
  PUBLIC_ROAD_MIN_WEALTH: 40,
  PUBLIC_ROAD_WEALTH_COST: 18,
  PUBLIC_ROAD_MONTHS: 6,
  PUBLIC_ROAD_STONE: 14,

  // ─── Farms (city-founded food producers) ───────────────────────────
  FARM_PROJECT_WEALTH: 22,
  FARM_PROJECT_MONTHS: 10,
  FARM_PROJECT_WOOD: 12,
  /** Farms may appear on open plains within this distance of the city. */
  FARM_SITE_MAX_DIST: 6,
  FARM_PRODUCTION_RATE: 12,
  FARM_INITIAL_STOCK: 15,
  /** A city supports 1 base farm + 1 more per this much population. */
  POP_PER_EXTRA_FARM: 25,

  // ─── Settlement founding ───────────────────────────────────────────
  // Provisional autonomous expeditions; no player funds or orders involved.
  ADVENTURER_PEOPLE: 5,
  ADVENTURER_MIN_REMAINING: 18,
  ADVENTURER_MIN_WEALTH: 25,
  ADVENTURER_MIN_RESILIENCE: 1,
  ADVENTURER_COOLDOWN_MONTHS: 8,
  ADVENTURER_ENDURANCE: 26,
  EXPEDITION_SPEED: .55,
  EXPEDITION_RETRY_SECONDS: 12,
  MAX_ADVENTURERS_PER_CITY: 1,
  SETTLER_PEOPLE: 10,
  SETTLER_MIN_REMAINING: 30,
  SETTLER_MIN_RESILIENCE: 2,
  // Historical comparison fixture only; playable caps come from MAP_SIZES.
  LEGACY_MAX_CITIES: 5,
  FOUNDING_MIN_POP: 48,
  FOUNDING_MIN_WEALTH: 85,
  SETTLER_PROGRESS_RATE: 9.5,
  SETTLER_PROGRESS_GOAL: 100,
  SETTLING_WEALTH_COST: 65,
  NEW_CITY_POPULATION: 16,
  NEW_CITY_WEALTH: 30,
  NEW_CITY_FOOD_PRODUCTION: 10,
  NEW_CITY_FOOD_DEMAND: 5.8,
  NEW_CITY_RESILIENCE: 1.0,
  NEW_CITY_SURPLUS: 4.2,
  NEW_CITY_STARTER_MAIL: 3,
  /** New settlements are founded this many hexes (inclusive) from the nearest existing city. */
  SETTLEMENT_MIN_SPACING: 5,
  SETTLEMENT_MAX_SPACING: 9,
  SITE_SCORE_RADIUS: 3,
  SITE_INDUSTRY_SCORE: 12,
  SITE_INDUSTRY_DIST_PENALTY: 2,
  SITE_RIVER_SCORE: 6,
  SITE_RIVER_MAX_DIST: 2,
  SITE_PLAINS_SCORE: 3,

  // ─── Civilisation research ─────────────────────────────────────────
  RESEARCH_PER_POP: 0.08,
  RESEARCH_PER_WORKSHOP: 1.4,
  SPONSOR_CIV_TECH_COST: 90,
  SPONSOR_CIV_TECH_POINTS: 45,

  // ─── Scoring & event log ───────────────────────────────────────────
  PROSPERITY_PER_POP: 1.5,
  PROSPERITY_PER_WEALTH: 0.25,
  PROSPERITY_PER_CITY: 35,
  PROSPERITY_PER_RESILIENCE: 12,
  PROSPERITY_PER_CIV_TECH: 25,
  MAX_RECENT_EVENTS: 40,
  MAX_CARGO_DELIVERY_HISTORY: 1000,
} as const;

export interface RoadDef {
  surface: Exclude<RoadSurface, 'none'>;
  label: string;
  costMultiplier: number;
  speedMultiplier: number;
  allowsCart: boolean;
  requiresTech?: PlayerTechId;
  summary: string;
}

export const ROAD_DEFS: Record<Exclude<RoadSurface, 'none'>, RoadDef> = {
  trail: {
    surface: 'trail',
    label: 'Donkey Trail',
    costMultiplier: 0.7,
    speedMultiplier: 0.82,
    allowsCart: false,
    summary: 'Narrow pack-animal path. Works on all land terrain, slower, no carts.',
  },
  dirt: {
    surface: 'dirt',
    label: 'Dirt Road',
    costMultiplier: 1.0,
    speedMultiplier: 1.0,
    allowsCart: true,
    summary: 'Standard cart road. Blocked on mountains and marshland.',
  },
  cobble: {
    surface: 'cobble',
    label: 'Cobblestone Road',
    costMultiplier: 1.65,
    speedMultiplier: 1.4,
    allowsCart: true,
    requiresTech: 'cobblestone_roads',
    summary: 'Engineered cobblestone highway. Fastest speed, carts cross mountains & marsh.',
  },
  bridge: {
    surface: 'bridge',
    label: 'Timber Bridge',
    costMultiplier: 1.0,
    speedMultiplier: 1.0,
    allowsCart: true,
    summary: 'Planked river crossing for all transporters.',
  },
};

export interface TerrainDef {
  label: string;
  elevation: number;
  roadCost: number;
  moveCost: number;
  cartAllowedOnDirt: boolean;
  requiresBridge: boolean;
  buildableForCity: boolean;
  allowedRoadSurfaces: Exclude<RoadSurface, 'none'>[];
  defaultRoadSurface: Exclude<RoadSurface, 'none'>;
}

export const TERRAIN_DEFS: Record<TerrainType, TerrainDef> = {
  plains: {
    label: 'Plains',
    elevation: 1,
    roadCost: 14,
    moveCost: 1.0,
    cartAllowedOnDirt: true,
    requiresBridge: false,
    buildableForCity: true,
    allowedRoadSurfaces: ['trail', 'dirt', 'cobble'],
    defaultRoadSurface: 'dirt',
  },
  forest: {
    label: 'Forest',
    elevation: 1,
    roadCost: 22,
    moveCost: 1.25,
    cartAllowedOnDirt: true,
    requiresBridge: false,
    buildableForCity: true,
    allowedRoadSurfaces: ['trail', 'dirt', 'cobble'],
    defaultRoadSurface: 'dirt',
  },
  hills: {
    label: 'Hills',
    elevation: 2,
    roadCost: 30,
    moveCost: 1.45,
    cartAllowedOnDirt: true,
    requiresBridge: false,
    buildableForCity: false,
    allowedRoadSurfaces: ['trail', 'dirt', 'cobble'],
    defaultRoadSurface: 'dirt',
  },
  mountain: {
    label: 'Snow Mountain',
    elevation: 3,
    roadCost: 52,
    moveCost: 2.1,
    cartAllowedOnDirt: false,
    requiresBridge: false,
    buildableForCity: false,
    allowedRoadSurfaces: ['trail', 'cobble'],
    defaultRoadSurface: 'trail',
  },
  marsh: {
    label: 'Marshland',
    elevation: 0,
    roadCost: 38,
    moveCost: 1.85,
    cartAllowedOnDirt: false,
    requiresBridge: false,
    buildableForCity: false,
    allowedRoadSurfaces: ['trail', 'cobble'],
    defaultRoadSurface: 'trail',
  },
  river: {
    label: 'River',
    elevation: 0,
    roadCost: 48,
    moveCost: 1.15,
    cartAllowedOnDirt: true,
    requiresBridge: true,
    buildableForCity: false,
    allowedRoadSurfaces: ['bridge'],
    defaultRoadSurface: 'bridge',
  },
};

export function isRoadSurfaceAllowedOnTerrain(
  terrain: TerrainType,
  surface: BuildableRoadSurface
): boolean {
  const def = TERRAIN_DEFS[terrain];
  if (def.requiresBridge) return true; // Rivers always auto-place timber bridges
  return def.allowedRoadSurfaces.includes(surface);
}

export interface VehicleDef {
  kind: VehicleKind;
  label: string;
  cost: number;
  speedHexPerSec: number;
  capacity: number;
  upkeepPerMonth: number;
  loadTimeSeconds: number;
  needsWideRoadOnRough: boolean; // carts cannot use dirt mountain/marsh paths
  requiresCobblestone: boolean; // heavy wagons may only enter cobblestone tiles
  terrainSpeedMod: Partial<Record<TerrainType, number>>;
  summary: string;
}

export const VEHICLE_DEFS: Record<VehicleKind, VehicleDef> = {
  runner: {
    kind: 'runner',
    label: 'Human Runner',
    cost: 35,
    speedHexPerSec: 1.35,
    capacity: 6,
    upkeepPerMonth: 0.4,
    loadTimeSeconds: 0.6,
    needsWideRoadOnRough: false,
    requiresCobblestone: false,
    terrainSpeedMod: { mountain: 0.85, marsh: 0.85 },
    summary: 'Nimble courier. Low capacity, cheap, crosses any trail.',
  },
  donkey: {
    kind: 'donkey',
    label: 'Pack Donkey',
    cost: 75,
    speedHexPerSec: 0.95,
    capacity: 10,
    upkeepPerMonth: 0.8,
    loadTimeSeconds: 1.0,
    needsWideRoadOnRough: false,
    requiresCobblestone: false,
    terrainSpeedMod: { hills: 1.15, mountain: 1.15, marsh: 1.05 },
    summary: 'Sure-footed workhorse. Excels on steep quarry & forest paths.',
  },
  horse: {
    kind: 'horse',
    label: 'Pack Horse',
    cost: 130,
    speedHexPerSec: 1.8,
    capacity: 8,
    upkeepPerMonth: 1.4,
    loadTimeSeconds: 0.9,
    needsWideRoadOnRough: false,
    requiresCobblestone: false,
    terrainSpeedMod: { plains: 1.1, hills: 0.7, forest: 0.8, mountain: 0.5, marsh: 0.5 },
    summary: 'Fast long-distance courier on open plains; less suited to rough terrain.',
  },
  horse_cart: {
    kind: 'horse_cart',
    label: 'Horse & Cart',
    cost: 220,
    speedHexPerSec: 1.15,
    capacity: 28,
    upkeepPerMonth: 2.2,
    loadTimeSeconds: 1.5,
    needsWideRoadOnRough: true,
    requiresCobblestone: false,
    terrainSpeedMod: { plains: 1.05, hills: 0.75, forest: 0.85 },
    summary: 'Heavy bulk hauler. Needs cobblestone to cross mountains or marsh.',
  },
  barge: {kind:'barge',label:'River Barge',cost:500,speedHexPerSec:1.4,capacity:60,upkeepPerMonth:5,loadTimeSeconds:2.4,needsWideRoadOnRough:false,requiresCobblestone:false,terrainSpeedMod:{},summary:'Mixed bulk freight on rivers and lakes.'},
  ox_cart: {
    kind: 'ox_cart',
    label: 'Ox & Cart',
    cost: 340,
    speedHexPerSec: 0.72,
    capacity: 45,
    upkeepPerMonth: 3.2,
    loadTimeSeconds: 2.2,
    needsWideRoadOnRough: true,
    requiresCobblestone: true,
    terrainSpeedMod: { plains: 0.95, hills: 0.75, forest: 0.8 },
    summary: 'Massive slow wagon. Huge capacity, but needs Cobblestone Roads end to end.',
  },
};

export interface CargoDef {
  kind: ResourceKind;
  label: string;
  basePayPerUnit: number;
  distancePayPerUnitPerHex: number;
  color: string;
}

export const CARGO_DEFS: Record<ResourceKind, CargoDef> = {
  food: {
    kind: 'food',
    label: 'Food',
    basePayPerUnit: 1.7,
    distancePayPerUnitPerHex: 0.35,
    color: '#d9a441',
  },
  wood: {
    kind: 'wood',
    label: 'Wood',
    basePayPerUnit: 2.0,
    distancePayPerUnitPerHex: 0.42,
    color: '#8f5d38',
  },
  stone: {
    kind: 'stone',
    label: 'Stone',
    basePayPerUnit: 2.5,
    distancePayPerUnitPerHex: 0.5,
    color: '#7d8892',
  },
  mail: {
    kind: 'mail',
    label: 'Mail',
    basePayPerUnit: 6.0,
    distancePayPerUnitPerHex: 0.8,
    color: '#e9dfc8',
  },
};

export const CIV_TECHS: TechDefinition[] = [
  {
    id: 'granaries',
    track: 'civ',
    name: 'Granaries',
    description: '+6 months food resilience cap & +15% local farm yield.',
    cost: 55,
    prerequisites: [],
  },
  {
    id: 'forestry',
    track: 'civ',
    name: 'Managed Forestry',
    description: '+35% wood output from lumber camps.',
    cost: 70,
    prerequisites: [],
  },
  {
    id: 'masonry',
    track: 'civ',
    name: 'Stone Masonry',
    description: '+35% stone output from quarries & +25% city build speed.',
    cost: 95,
    prerequisites: ['forestry'],
  },
  {
    id: 'urban_planning',
    track: 'civ',
    name: 'Urban Planning',
    description: '+3 housing per house & +40% faster new settlement founding.',
    cost: 120,
    prerequisites: ['granaries', 'masonry'],
  },
  {
    id: 'metallurgy',
    track: 'civ',
    name: 'Early Metallurgy',
    description: '+25% city wealth generation & unlocks future industrial era.',
    cost: 160,
    prerequisites: ['masonry'],
  },
];

export const PLAYER_TECHS: TechDefinition[] = [
  {
    id: 'pack_saddles',
    track: 'player',
    name: 'Pack Saddles',
    description: '+30% cargo capacity for Donkeys & Pack Horses.',
    cost: 120,
    prerequisites: [],
  },
  {
    id: 'timber_bridges',
    track: 'player',
    name: 'Timber Bridges',
    description: '-40% river bridge cost & +20% speed over bridges.',
    cost: 140,
    prerequisites: [],
  },
  {
    id: 'cobblestone_roads',
    track: 'player',
    name: 'Cobblestone Roads',
    description: 'Upgrade dirt roads to cobblestone (+40% speed, carts cross mountains/marsh).',
    cost: 180,
    prerequisites: ['pack_saddles'],
  },
  {
    id: 'reinforced_axles',
    track: 'player',
    name: 'Reinforced Cart Axles',
    description: '+35% Horse & Cart capacity & -25% cart upkeep.',
    cost: 240,
    prerequisites: ['cobblestone_roads'],
  },
  {
    id: 'waystation_network',
    track: 'player',
    name: 'Waystation Network',
    description: 'Stations grant +20% delivery payout & 40% faster loading.',
    cost: 260,
    prerequisites: ['timber_bridges'],
  },
];

export const CITY_NAMES = [
  'Alderbrook',
  'Stoneford',
  'Oakhaven',
  'Briarwood',
  'Highcrag',
  'Millhaven',
  'Pinehollow',
  'Rivergate', 'Willowbank', 'Ashford', 'Cedarbridge', 'Elmstead',
  'Maplecross', 'Foxglade', 'Hillcrest', 'Westmere', 'Barrowfield',
  'Eastwatch', 'Dunwick', 'Silverbrook', 'Ravenford', 'Hazelgrove',
  'Greystone', 'Thornfield', 'Mistwood', 'Larkspur', 'Redcliff',
  'Oakridge', 'Birchwater', 'Fairhaven', 'Windmere', 'Amberley',
  'Meadowford', 'Brookstead', 'Glenhaven', 'Northwick', 'Copperhill',
  'Rosemere', 'Clearwater', 'Bellgrove', 'Greenbank', 'Sunridge',
  'Ironwood', 'Rushford', 'Hawthorn', 'Springvale', 'Wrenfield',
  'Mossbridge', 'Starford', 'Whitecliff', 'Fernbrook', 'Elderwick',
  'Southmere', 'Kingswell', 'Goldcrest',
];

/** Territory boundary colours, cycled per city in founding order. */
export const CITY_COLORS = [
  '#f2c14e',
  '#7cd0f7',
  '#9effa8',
  '#ff9d9d',
  '#c9a8ff',
  '#ffb27c',
  '#7cf7b2',
];

export function getTechDef(id: CivTechId | PlayerTechId): TechDefinition | undefined {
  return [...CIV_TECHS, ...PLAYER_TECHS].find((t) => t.id === id);
}

/** Experimental biological endurance and independent destination-terrain effort. */
export const ENDURANCE_PROFILES: Record<VehicleKind,{peak:number;sustainable:number;endurance:number;recoverySeconds:number}> = {
  runner:{peak:2,sustainable:.7,endurance:4,recoverySeconds:6},
  donkey:{peak:1,sustainable:1,endurance:0,recoverySeconds:0},
  horse:{peak:1.3,sustainable:.9,endurance:15,recoverySeconds:12},
  horse_cart:{peak:1.15,sustainable:.85,endurance:20,recoverySeconds:15},
  barge:{peak:1,sustainable:1,endurance:0,recoverySeconds:0},
  ox_cart:{peak:1,sustainable:1,endurance:0,recoverySeconds:0},
};
export const TERRAIN_FATIGUE: Record<TerrainType,number> = {
  plains:1, forest:1.25, hills:2, mountain:3, marsh:2.5, river:1,
};

/** Abstract cargo weight units; independent of stamina and station storage. */
// Minimum loaded fatigue relative to a full weight budget (experimental).
export const MIN_LOADED_FATIGUE_MULTIPLIER = .25;
export const CARGO_WEIGHTS: Record<ResourceKind,number> = {mail:1,food:2,wood:3,stone:4};
export const VEHICLE_WEIGHT_LIMITS: Record<VehicleKind,number> = {runner:8,donkey:20,horse:12,horse_cart:84,ox_cart:180,barge:200};

/** Experimental payment retention profiles in simulation seconds. */
export const CARGO_TIME_PROFILES: Record<ResourceKind,{grace:number;halfLife:number;floor:number}> = {
  mail:{grace:6,halfLife:12,floor:.05},
  food:{grace:12,halfLife:24,floor:.10},
  wood:{grace:36,halfLife:120,floor:.70},
  stone:{grace:60,halfLife:240,floor:.85},
};

/** Optional additional expenses; default zero preserves monthly upkeep balance. */
export const EXTRA_OPERATING_COSTS: Record<VehicleKind,{perHex:number;perSecond:number}> = {
  runner:{perHex:0,perSecond:0},donkey:{perHex:0,perSecond:0},horse:{perHex:0,perSecond:0},
  horse_cart:{perHex:0,perSecond:0},ox_cart:{perHex:0,perSecond:0},barge:{perHex:0,perSecond:0},
};
