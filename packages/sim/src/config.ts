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
  SECONDS_PER_MONTH: 10,
  MONTHS_PER_YEAR: 12,
  STARTING_MONEY: 420,
  STATION_BUILD_COST: 65,
  DIRT_UPGRADE_COST: 16,
  COBBLE_UPGRADE_COST: 30,
  MAX_TILE_STOCKPILE: 80,
  DEFAULT_RESILIENCE_CAP: 6,
  RESILIENCE_PER_SURPLUS_YEAR: 2,
  CITY_WEALTH_PER_100_CARGO: 2,
  SPONSOR_CIV_TECH_COST: 90,
  SPONSOR_CIV_TECH_POINTS: 45,
  MAX_CITIES: 5,
  /** New settlements are founded this many hexes (inclusive) from the nearest existing city. */
  SETTLEMENT_MIN_SPACING: 5,
  SETTLEMENT_MAX_SPACING: 9,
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
    label: 'Wide Road',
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
  terrainSpeedMod: Partial<Record<TerrainType, number>>;
  summary: string;
}

export const VEHICLE_DEFS: Record<VehicleKind, VehicleDef> = {
  runner: {
    kind: 'runner',
    label: 'Human Runner',
    cost: 35,
    speedHexPerSec: 1.35,
    capacity: 4,
    upkeepPerMonth: 0.4,
    loadTimeSeconds: 0.6,
    needsWideRoadOnRough: false,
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
    terrainSpeedMod: { hills: 0.95, mountain: 0.85, marsh: 0.8 },
    summary: 'Sure-footed workhorse. Excels on steep quarry & forest paths.',
  },
  horse: {
    kind: 'horse',
    label: 'Pack Horse',
    cost: 130,
    speedHexPerSec: 1.8,
    capacity: 12,
    upkeepPerMonth: 1.4,
    loadTimeSeconds: 0.9,
    needsWideRoadOnRough: false,
    terrainSpeedMod: { plains: 1.1, mountain: 0.65, marsh: 0.65 },
    summary: 'Fast long-distance carrier on open plains and hills.',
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
    terrainSpeedMod: { plains: 1.05, hills: 0.75, forest: 0.85 },
    summary: 'Heavy bulk hauler. Needs cobblestone to cross mountains or marsh.',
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
];

export function getTechDef(id: CivTechId | PlayerTechId): TechDefinition | undefined {
  return [...CIV_TECHS, ...PLAYER_TECHS].find((t) => t.id === id);
}
