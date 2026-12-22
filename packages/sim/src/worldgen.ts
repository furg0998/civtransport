import {
  addEdge,
  hexDistance,
  hexKey,
  hexNeighbor,
  oppositeDir,
  type HexCoord,
} from './hex.js';
import { CITY_NAMES, SIM_CONFIG, TERRAIN_DEFS } from './config.js';
import type { City, HexTile, ResourceKind, TerrainType } from './types.js';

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

function emptyStockpile(): Record<ResourceKind, number> {
  return { food: 0, wood: 0, stone: 0, mail: 0 };
}

export interface GeneratedWorld {
  tiles: Map<string, HexTile>;
  cities: City[];
}

export function generateWorld(seed = 42, radius = 8): GeneratedWorld {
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
      const n1 = Math.sin(q * 0.55 + phase1) * Math.cos(r * 0.55 + phase2);
      const n2 = Math.sin((q + r) * 0.42 - phase1 * 0.7);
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
        stockpile: emptyStockpile(),
        productionRate: {},
        decorSeed: Math.floor(rng() * 100000),
      };
      tiles.set(hexKey({ q, r }), tile);
    }
  }

  // Carve a picturesque river curving around the east/south side of center
  const riverPath: HexCoord[] = [];
  let rq = 3;
  for (let rr = -radius; rr <= radius; rr++) {
    if (Math.abs(rq + rr) <= radius && Math.abs(rq) <= radius) {
      riverPath.push({ q: rq, r: rr });
    }
    if (rr % 2 === 0 && rq > -2) {
      rq -= 1;
    }
  }
  for (const rc of riverPath) {
    // Keep capital center dry
    if (hexDistance(rc, { q: 0, r: 0 }) <= 1) continue;
    const t = tiles.get(hexKey(rc));
    if (t) {
      t.terrain = 'river';
      t.elevation = 0;
    }
  }

  // Guarantee a clean, fun starting region around (0, 0) for the capital
  const setTile = (coord: HexCoord, terrain: TerrainType, building: HexTile['building'] = 'none') => {
    const t = tiles.get(hexKey(coord));
    if (!t) return;
    t.terrain = terrain;
    t.elevation = TERRAIN_DEFS[terrain].elevation;
    t.building = building;
    if (building === 'farm') {
      t.productionRate = { food: 12 };
      t.stockpile.food = 30;
    } else if (building === 'lumber_camp') {
      t.productionRate = { wood: 11 };
      t.stockpile.wood = 28;
    } else if (building === 'quarry') {
      t.productionRate = { stone: 9 };
      t.stockpile.stone = 24;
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

  // Place guaranteed nearby starting industries (3-4 hexes away) so player immediately has clear opportunities
  setTile({ q: -3, r: 1 }, 'plains', 'farm');
  setTile({ q: -2, r: 1 }, 'plains', 'none');
  setTile({ q: -1, r: 1 }, 'plains', 'none');

  setTile({ q: -1, r: -3 }, 'forest', 'lumber_camp');
  setTile({ q: 0, r: -2 }, 'forest', 'none');

  setTile({ q: 3, r: -2 }, 'hills', 'quarry');
  // Scenic eastern alpine massif behind the quarry showcasing multiple mountain variants
  setTile({ q: 3, r: -3 }, 'mountain', 'none');
  setTile({ q: 4, r: -4 }, 'mountain', 'none');
  setTile({ q: 4, r: -3 }, 'mountain', 'none');
  setTile({ q: 4, r: -2 }, 'mountain', 'none');
  setTile({ q: 5, r: -3 }, 'mountain', 'none');
  setTile({ q: 5, r: -4 }, 'mountain', 'none');
  setTile({ q: 5, r: -2 }, 'mountain', 'none');
  setTile({ q: 6, r: -4 }, 'mountain', 'none');
  setTile({ q: 6, r: -3 }, 'mountain', 'none');
  setTile({ q: 3, r: -4 }, 'mountain', 'none');
  // Western crag range running north-south
  setTile({ q: -6, r: -1 }, 'mountain', 'none');
  setTile({ q: -6, r: 0 }, 'mountain', 'none');
  setTile({ q: -7, r: 1 }, 'mountain', 'none');
  setTile({ q: -7, r: 2 }, 'mountain', 'none');
  setTile({ q: -6, r: 2 }, 'mountain', 'none');
  setTile({ q: -7, r: 3 }, 'mountain', 'none');
  setTile({ q: -8, r: 3 }, 'mountain', 'none');
  // Southern ridge beyond the marshlands
  setTile({ q: 0, r: 5 }, 'mountain', 'none');
  setTile({ q: 1, r: 4 }, 'mountain', 'none');
  setTile({ q: 1, r: 5 }, 'mountain', 'none');
  setTile({ q: -1, r: 6 }, 'mountain', 'none');

  // Riverside marshlands along the lower river bend
  setTile({ q: -1, r: 3 }, 'marsh', 'none');
  setTile({ q: -1, r: 4 }, 'marsh', 'none');
  setTile({ q: -3, r: 3 }, 'marsh', 'none');

  // Secondary resource cluster further out (for expansion & new settlements)
  setTile({ q: 5, r: 1 }, 'plains', 'farm');
  setTile({ q: 2, r: 4 }, 'forest', 'lumber_camp');
  setTile({ q: -4, r: 4 }, 'hills', 'quarry');
  setTile({ q: -5, r: 0 }, 'forest', 'lumber_camp');
  setTile({ q: 4, r: -5 }, 'hills', 'quarry');
  setTile({ q: -2, r: -5 }, 'plains', 'farm');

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

  return {
    tiles,
    cities: [capital],
  };
}
