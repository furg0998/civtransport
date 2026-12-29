import {populateDeposits} from './industry.js';
import {
  addEdge,
  hexDistance,
  hexKey,
  hexNeighbor,
  oppositeDir,
  type HexCoord,
} from './hex.js';
import { generateHydrology } from './hydrology.js';
import { generateRegionalGeography } from './regionalGeography.js';
import { CITY_NAMES, SIM_CONFIG, TERRAIN_DEFS, emptyCargoStock } from './config.js';
import type { City, HexTile, TerrainType } from './types.js';

/** Deterministic PRNG (Mulberry32) */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface GeneratedWorld {
  tiles: Map<string, HexTile>;
  cities: City[];
}

/** Default playable map radius (hexes from centre to edge); ~721 hexes at radius 15. */
export const DEFAULT_MAP_RADIUS = 15;
/** New-game choices. Keep radius 15 for existing fixtures and debug URLs. */
export const MAP_SIZES = [
  {id:'small',label:'Small',radius:15,cityLimit:15},
  {id:'medium',label:'Medium',radius:30,cityLimit:25},
  {id:'large',label:'Large',radius:60,cityLimit:35},
  {id:'huge',label:'Huge',radius:90,cityLimit:50},
] as const;
/** Settlement cap, not initial city count. Intermediate/custom sizes use the
 * next supported size bracket. The actual geography may constrain founding. */
export const cityLimitForRadius = (radius:number):number =>
  MAP_SIZES.find(s=>radius<=s.radius)?.cityLimit ?? MAP_SIZES[MAP_SIZES.length-1].cityLimit;
export const MAX_GAME_MAP_RADIUS=MAP_SIZES[MAP_SIZES.length-1].radius;
export const mapTileCount=(radius:number)=>1+3*radius*(radius+1);
export const isGameSeed=(seed:number)=>Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff;

/**
 * Terrain noise frequency per hex. Tuned for the smaller-hex / larger-map scale so ridges,
 * forests and marshes span several hexes and read as ranges rather than single-tile blobs.
 */
const NOISE_FREQ_A = 0.36;
const NOISE_FREQ_B = 0.28;

/**
 * River corridor waypoints (axial). The river enters from the north edge, runs east of the
 * capital past the eastern massif, then bends south-west and leaves via the southern edge.
 * Waypoints are joined with hex lines so the river is a continuous one-hex-wide channel of
 * adjacent `river` tiles (reusable by the HexTile graph / A* for future barges).
 * Points outside the generated radius are clipped.
 */
const RIVER_WAYPOINTS: HexCoord[] = [
  { q: 10, r: -15 },
  { q: 9, r: -9 },
  { q: 7, r: -3 },
  { q: 7, r: 1 },
  { q: 5, r: 4 },
  { q: 2, r: 6 },
  { q: -2, r: 9 },
  { q: -5, r: 12 },
  { q: -7, r: 15 },
];

function cubeRound(fq: number, fr: number): HexCoord {
  const fs = -fq - fr;
  let q = Math.round(fq);
  let r = Math.round(fr);
  const s = Math.round(fs);
  const dq = Math.abs(q - fq);
  const dr = Math.abs(r - fr);
  const ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return { q, r };
}

/** Continuous chain of adjacent hexes from a to b (inclusive), deterministic tie-breaking. */
export function hexLine(a: HexCoord, b: HexCoord): HexCoord[] {
  const n = hexDistance(a, b);
  const out: HexCoord[] = [];
  for (let i = 0; i <= n; i++) {
    const t = n === 0 ? 0 : i / n;
    // Tiny epsilon nudge avoids ambiguous rounding exactly on hex edges
    out.push(cubeRound(a.q + (b.q - a.q) * t + 1e-6, a.r + (b.r - a.r) * t + 2e-6));
  }
  return out;
}

export function riverCorridor(): HexCoord[] {
  const path: HexCoord[] = [];
  for (let i = 0; i < RIVER_WAYPOINTS.length - 1; i++) {
    const seg = hexLine(RIVER_WAYPOINTS[i], RIVER_WAYPOINTS[i + 1]);
    for (const c of i === 0 ? seg : seg.slice(1)) path.push(c);
  }
  return path;
}

export interface FixedPlacement {
  coord: HexCoord;
  terrain: TerrainType;
  building: HexTile['building'];
}

/**
 * Hand-placed resource sites and terrain features around the capital. None may sit on
 * `riverCorridor()`: generateWorld throws rather than silently dropping an overlapping placement.
 */
export const FIXED_PLACEMENTS: readonly FixedPlacement[] = [
  // Place guaranteed nearby starting industries (3-4 hexes away) so player immediately has clear opportunities
  { coord: { q: -3, r: 1 }, terrain: 'plains', building: 'farm' },
  { coord: { q: -2, r: 1 }, terrain: 'plains', building: 'none' },
  { coord: { q: -1, r: 1 }, terrain: 'plains', building: 'none' },

  { coord: { q: -1, r: -3 }, terrain: 'forest', building: 'lumber_camp' },
  { coord: { q: 0, r: -2 }, terrain: 'forest', building: 'none' },

  { coord: { q: 3, r: -2 }, terrain: 'hills', building: 'quarry' },
  // Scenic eastern alpine massif behind the quarry showcasing multiple mountain variants
  { coord: { q: 3, r: -3 }, terrain: 'mountain', building: 'none' },
  { coord: { q: 4, r: -4 }, terrain: 'mountain', building: 'none' },
  { coord: { q: 4, r: -3 }, terrain: 'mountain', building: 'none' },
  { coord: { q: 4, r: -2 }, terrain: 'mountain', building: 'none' },
  { coord: { q: 5, r: -3 }, terrain: 'mountain', building: 'none' },
  { coord: { q: 5, r: -4 }, terrain: 'mountain', building: 'none' },
  { coord: { q: 5, r: -2 }, terrain: 'mountain', building: 'none' },
  { coord: { q: 6, r: -4 }, terrain: 'mountain', building: 'none' },
  { coord: { q: 6, r: -3 }, terrain: 'mountain', building: 'none' },
  { coord: { q: 3, r: -4 }, terrain: 'mountain', building: 'none' },
  // Western crag range running north-south
  { coord: { q: -6, r: -1 }, terrain: 'mountain', building: 'none' },
  { coord: { q: -6, r: 0 }, terrain: 'mountain', building: 'none' },
  { coord: { q: -7, r: 1 }, terrain: 'mountain', building: 'none' },
  { coord: { q: -7, r: 2 }, terrain: 'mountain', building: 'none' },
  { coord: { q: -6, r: 2 }, terrain: 'mountain', building: 'none' },
  { coord: { q: -7, r: 3 }, terrain: 'mountain', building: 'none' },
  { coord: { q: -8, r: 3 }, terrain: 'mountain', building: 'none' },
  // Southern ridge beyond the marshlands
  { coord: { q: 0, r: 5 }, terrain: 'mountain', building: 'none' },
  { coord: { q: 1, r: 4 }, terrain: 'mountain', building: 'none' },
  { coord: { q: 1, r: 5 }, terrain: 'mountain', building: 'none' },
  { coord: { q: -1, r: 6 }, terrain: 'mountain', building: 'none' },

  // Lowland marshes south of the capital
  { coord: { q: -1, r: 3 }, terrain: 'marsh', building: 'none' },
  { coord: { q: -1, r: 4 }, terrain: 'marsh', building: 'none' },
  { coord: { q: -3, r: 3 }, terrain: 'marsh', building: 'none' },

  // Secondary resource cluster further out (for expansion & new settlements)
  { coord: { q: 5, r: 1 }, terrain: 'plains', building: 'farm' },
  { coord: { q: 2, r: 4 }, terrain: 'forest', building: 'lumber_camp' },
  { coord: { q: -4, r: 4 }, terrain: 'hills', building: 'quarry' },
  { coord: { q: -5, r: 0 }, terrain: 'forest', building: 'lumber_camp' },
  { coord: { q: 4, r: -5 }, terrain: 'hills', building: 'quarry' },
  { coord: { q: -2, r: -5 }, terrain: 'plains', building: 'farm' },

  // Outer-ring resource sites for the wider map (skipped automatically on smaller radii)
  { coord: { q: 8, r: 2 }, terrain: 'plains', building: 'farm' },
  { coord: { q: 10, r: -8 }, terrain: 'forest', building: 'lumber_camp' },
  { coord: { q: 3, r: -10 }, terrain: 'plains', building: 'farm' },
  { coord: { q: -4, r: -9 }, terrain: 'forest', building: 'lumber_camp' },
  { coord: { q: -10, r: -1 }, terrain: 'hills', building: 'quarry' },
  { coord: { q: -9, r: 4 }, terrain: 'plains', building: 'farm' },
  { coord: { q: -6, r: 11 }, terrain: 'forest', building: 'lumber_camp' },
  { coord: { q: 1, r: 8 }, terrain: 'plains', building: 'farm' },
  { coord: { q: 11, r: -4 }, terrain: 'hills', building: 'quarry' },

  // Riverside reed marshes along the southern river bend
  { coord: { q: 0, r: 9 }, terrain: 'marsh', building: 'none' },
  { coord: { q: -3, r: 11 }, terrain: 'marsh', building: 'none' },
  { coord: { q: 3, r: 6 }, terrain: 'marsh', building: 'none' },
];

function hexNeighborsForCapital(): string[] {
  return ['0,0','-1,0','0,-1','1,0','0,1','1,-1','-1,1'];
}
export interface WorldOptions { geography?: 'legacy' | 'waterways' | 'waterways-v1' | 'regional-v1' | 'regional-v2'; coastal?: boolean }
export function generateWorld(seed = 42, radius = DEFAULT_MAP_RADIUS, options: WorldOptions = {}): GeneratedWorld {
  const regional = (options.geography === 'regional-v1' || options.geography === 'regional-v2') && radius >= MAP_SIZES[0].radius;
  const rng = createRng(seed);
  const tiles = new Map<string, HexTile>();

  // First pass: generate organic terrain using simple layered trig/noise
  const phase1 = rng() * Math.PI * 2;
  const phase2 = rng() * Math.PI * 2;

  for (let q = -radius; q <= radius; q++) {
    const r1 = Math.max(-radius, -q - radius);
    const r2 = Math.min(radius, -q + radius);
    for (let r = r1; r <= r2; r++) {
      const distFromCenter = hexDistance({ q: 0, r: 0 }, { q, r });
      const n1 = Math.sin(q * NOISE_FREQ_A + phase1) * Math.cos(r * NOISE_FREQ_A + phase2);
      const n2 = Math.sin((q + r) * NOISE_FREQ_B - phase1 * 0.7);
      const rawH = n1 * 0.6 + n2 * 0.4;
      const h = rawH + (distFromCenter / radius) * 0.25;

      let terrain: TerrainType = 'plains';
      if (distFromCenter <= 1) {
        terrain = 'plains';
      } else if (h > 0.6 && distFromCenter >= 4) {
        terrain = 'mountain';
      } else if (h > 0.36) {
        terrain = 'hills';
      } else if (rawH < -0.52 && distFromCenter >= 3) {
        terrain = 'marsh';
      } else if (n2 > 0.15 || (rng() < 0.32 && distFromCenter >= 2)) {
        terrain = 'forest';
      } else {
        terrain = 'plains';
      }

      const tile: HexTile = {
        q,
        r,
        terrain,
        elevation: TERRAIN_DEFS[terrain].elevation,
        roadMask: 0,
        roadSurface: 'none',
        roadOwner: 'none',
        building: 'none',
        cityId: null,
        stockpile: emptyCargoStock(),
        productionRate: {},
        decorSeed: Math.floor(rng() * 100000),
      };
      tiles.set(hexKey({ q, r }), tile);
    }
  }

  // Carve a slender continuous river corridor (one hex wide) around the east/south of centre
  const inMap = (c: HexCoord) => hexDistance(c, { q: 0, r: 0 }) <= radius;
  const riverPath = options.geography === 'legacy' ? riverCorridor().filter(inMap) : [];
  const riverKeys = new Set<string>();
  for (const rc of riverPath) {
    // Keep capital center dry
    if (hexDistance(rc, { q: 0, r: 0 }) <= 1) continue;
    const t = tiles.get(hexKey(rc));
    if (t) {
      t.terrain = 'river';
      t.elevation = 0;
      riverKeys.add(hexKey(rc));
    }
  }

  // Guarantee a clean, fun starting region around (0, 0) for the capital
  const setTile = (coord: HexCoord, terrain: TerrainType, building: HexTile['building'] = 'none') => {
    const t = tiles.get(hexKey(coord));
    if (!t) return;
    // Never break the river channel's continuity, and never drop a fixed placement silently
    if (riverKeys.has(hexKey(coord))) {
      throw new Error(`Fixed world placement ${hexKey(coord)} (${terrain}/${building}) overlaps the river`);
    }
    t.terrain = terrain;
    t.elevation = TERRAIN_DEFS[terrain].elevation;
    t.building = building;
    if (building === 'farm') {
      t.productionRate = { food: 12 };
      t.stockpile.food = 30;
    } else if (building === 'lumber_camp') {
      t.productionRate = { wood: SIM_CONFIG.LUMBER_PRODUCTION_RATE };
      t.stockpile.wood = SIM_CONFIG.LUMBER_INITIAL_STOCK;
    } else if (building === 'quarry') {
      t.productionRate = { stone: SIM_CONFIG.QUARRY_PRODUCTION_RATE };
      t.stockpile.stone = SIM_CONFIG.QUARRY_INITIAL_STOCK;
    }
  };

  // Starting capital at (0, 0)
  const capitalCenter: HexCoord = { q: 0, r: 0 };
  setTile(capitalCenter, 'plains', 'city_hall');
  const hallTile = tiles.get(hexKey(capitalCenter));
  if (hallTile) {
    hallTile.stockpile.mail = 5;
    hallTile.productionRate.mail = 26 * SIM_CONFIG.MAIL_PER_POP;
  }
  setTile({ q: -1, r: 0 }, 'plains', 'house');
  setTile({ q: 0, r: -1 }, 'plains', 'house');
  setTile({ q: 1, r: 0 }, 'plains', 'none'); // open expansion tile
  setTile({ q: 0, r: 1 }, 'plains', 'none');

  // Connect capital's initial public road stub between city hall and houses
  const connectPublic = (a: HexCoord, b: HexCoord) => {
    const ta = tiles.get(hexKey(a));
    const tb = tiles.get(hexKey(b));
    if (!ta || !tb) return;
    for (let d = 0; d < 6; d++) {
      const n = hexNeighbor(a, d);
      if (n.q === b.q && n.r === b.r) {
        ta.roadMask = addEdge(ta.roadMask, d);
        tb.roadMask = addEdge(tb.roadMask, oppositeDir(d));
        ta.roadSurface = ta.roadSurface === 'none' ? 'dirt' : ta.roadSurface;
        tb.roadSurface = tb.roadSurface === 'none' ? 'dirt' : tb.roadSurface;
        ta.roadOwner = 'public';
        tb.roadOwner = 'public';
      }
    }
  };
  connectPublic({ q: 0, r: 0 }, { q: -1, r: 0 });
  connectPublic({ q: 0, r: 0 }, { q: 0, r: -1 });

  // Preserve old layouts exactly. Regional worlds only hand-place the
  // three proven starter industries and their minimum dry approaches.
  const starterKeys = new Set(hexNeighborsForCapital());
  if(regional){
    for(const p of FIXED_PLACEMENTS.slice(0,6)){
      setTile(p.coord,p.terrain,p.building);starterKeys.add(hexKey(p.coord));
    }
    // Two starter producer approaches, plus a dry bank to the first
    // prospective settlement at (0,5). This is not a pre-founded town.
    const safe:HexCoord[]=[{q:2,r:-1},{q:-1,r:-2},{q:0,r:2},{q:0,r:3},{q:0,r:4},{q:0,r:5},{q:-1,r:5}];
    for(const c of safe){setTile(c,'plains');starterKeys.add(hexKey(c));}
  }else for (const p of FIXED_PLACEMENTS) setTile(p.coord, p.terrain, p.building);

  const capitalId = 'city-1';
  const capitalTiles: HexCoord[] = [
    { q: 0, r: 0 },
    { q: -1, r: 0 },
    { q: 0, r: -1 },
  ];
  for (const c of capitalTiles) {
    const t = tiles.get(hexKey(c));
    if (t) t.cityId = capitalId;
  }

  const capital: City = {
    id: capitalId,
    name: CITY_NAMES[0],
    center: capitalCenter,
    tiles: capitalTiles,
    population: 26,
    housingCapacity: 34, // City hall (10) + 2 houses (12 each)
    houseCount: 2,
    workshopCount: 0,
    wealth: 45,
    foodLocalProduction: 10,
    foodDemand: 10.4,
    foodDeliveredThisMonth: 0,
    foodLastSurplus: 0,
    foodResilienceMonths: 1.5,
    foodResilienceCap: SIM_CONFIG.DEFAULT_RESILIENCE_CAP,
    activeProject: null,
    foundedYear: 1,
    totalDeliveriesReceived: 0,
    settlerProgress: 0,
  };

  if(regional) {
    generateRegionalGeography(tiles,seed,radius,options.coastal??false,starterKeys,options.geography==='regional-v2');
  } else if (options.geography !== 'legacy') {
    // v2 protects a minimal dry trail corridor to each starter producer.
    // The prior hydrology could isolate the visible eastern quarry in five
    // of six seed classes. Preserve v1 explicitly for comparative QA/saves.
    const approaches:HexCoord[]=options.geography==='waterways-v1'?[]:[{q:2,r:-1},{q:-1,r:-2}];
    for(const coord of approaches){
      const tile=tiles.get(hexKey(coord));
      if(tile&&(tile.terrain==='mountain'||tile.terrain==='marsh'))setTile(coord,coord.q>0?'hills':'forest','none');
    }
    generateHydrology(tiles, seed, radius, options.coastal ?? false,
      new Set([...FIXED_PLACEMENTS.map(p=>hexKey(p.coord)), ...hexNeighborsForCapital(),...approaches.map(hexKey)]));
  }
  populateDeposits(tiles,seed,capital.center);
  return {
    tiles,
    cities: [capital],
  };
}
