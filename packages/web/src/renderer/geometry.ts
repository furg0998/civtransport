import { HEX_DIRECTIONS, type HexCoord, type HexTile } from '@civtransport/sim';

/**
 * Oblique 2.5D pointy-top hex metrics (early Settlers feel).
 * Vertical foreshortening (Y_SCALE = 0.78) gives depth without full 3D complexity.
 *
 * Terrain/building art offsets are authored against ART_REFERENCE_RADIUS and drawn through
 * ART_SCALE, so changing HEX_RADIUS rescales features, roads and elevation proportionally.
 */
export const ART_REFERENCE_RADIUS = 52;
export const HEX_RADIUS = 30;
export const ART_SCALE = HEX_RADIUS / ART_REFERENCE_RADIUS;
export const HEX_Y_SCALE = 0.78;
export const ELEVATION_PX = 9 * ART_SCALE;
export const SQRT3 = Math.sqrt(3);

export interface Point2D {
  x: number;
  y: number;
}

export function hexToWorld(q: number, r: number, elevation = 1): Point2D {
  const x = HEX_RADIUS * SQRT3 * (q + r / 2);
  const baseY = HEX_RADIUS * 1.5 * r * HEX_Y_SCALE;
  const y = baseY - elevation * ELEVATION_PX;
  return { x, y };
}

export function hexCorners(cx: number, cy: number, radius = HEX_RADIUS): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push({
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle) * HEX_Y_SCALE,
    });
  }
  return pts;
}

/**
 * Direction index 0..5 -> midpoint of the shared hex edge between this hex and neighbor(dir).
 * Pointy-top corners:
 *  c0: -30° (NE-E), c1: 30° (SE-E), c2: 90° (S), c3: 150° (SW-W), c4: 210° (NW-W), c5: 270° (N)
 * Neighbors:
 *  0: E (+1,0)  -> edge c0-c1 (0°)
 *  1: NE (+1,-1)-> edge c5-c0 (-60°)
 *  2: NW (0,-1) -> edge c4-c5 (-120°)
 *  3: W (-1,0)  -> edge c3-c4 (180°)
 *  4: SW (-1,+1)-> edge c2-c3 (120°)
 *  5: SE (0,+1) -> edge c1-c2 (60°)
 */
const DIR_ANGLES_DEG = [0, -60, -120, 180, 120, 60];

export function hexEdgeMidpoint(cx: number, cy: number, dir: number): Point2D {
  const rad = (Math.PI / 180) * DIR_ANGLES_DEG[((dir % 6) + 6) % 6];
  const apothem = (HEX_RADIUS * SQRT3) / 2;
  return {
    x: cx + apothem * Math.cos(rad),
    y: cy + apothem * Math.sin(rad) * HEX_Y_SCALE,
  };
}

/**
 * Deterministic curved control point inside a tile so roads wind naturally
 * according to terrain (straight on plains, weaving in forests, switchbacks in mountains).
 */
export const MOUNTAIN_PASS_HUB_OFFSET_Y = 9 * ART_SCALE;

export function getRoadHub(tile: HexTile): Point2D {
  const p = hexToWorld(tile.q, tile.r, tile.elevation);
  return tile.terrain === 'mountain'
    ? { x: p.x, y: p.y + MOUNTAIN_PASS_HUB_OFFSET_Y }
    : p;
}

export function getRoadCurveControl(
  tile: HexTile,
  cx: number,
  cy: number,
  edgeMid: Point2D,
  dir: number
): Point2D {
  const mx = (cx + edgeMid.x) * 0.5;
  const my = (cy + edgeMid.y) * 0.5;

  const dx = edgeMid.x - cx;
  const dy = edgeMid.y - cy;
  const len = Math.hypot(dx, dy) || 1;
  // Perpendicular normal
  const nx = -dy / len;
  const ny = dx / len;

  const sign = ((tile.decorSeed + dir * 7) % 2 === 0 ? 1 : -1);
  let bend = 0;
  switch (tile.terrain) {
    case 'plains':
      bend = 3 * sign;
      break;
    case 'forest':
      bend = 9 * sign;
      break;
    case 'hills':
      bend = 11 * sign;
      break;
    case 'mountain': {
      // Hug the mountain shoulder into the lower-front foothill pass hub
      const tileCenterY = cy - MOUNTAIN_PASS_HUB_OFFSET_Y;
      const bendX =
        (edgeMid.y < tileCenterY
          ? edgeMid.x >= cx
            ? 10
            : -10
          : edgeMid.x >= cx
            ? 4
            : -4) * ART_SCALE;
      const bendY = (edgeMid.y < tileCenterY ? 7 : 5) * ART_SCALE;
      return { x: mx + bendX, y: my + bendY };
    }
    case 'marsh':
      bend = 8 * sign;
      break;
    case 'river':
      bend = 0; // Straight timber bridge
      break;
  }

  bend *= ART_SCALE;
  return {
    x: mx + nx * bend,
    y: my + ny * bend,
  };
}

export function evalQuadBezier(p0: Point2D, p1: Point2D, p2: Point2D, t: number): Point2D {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
  };
}

/**
 * Sample world position of a vehicle travelling from tileA to tileB with progress t in [0, 1].
 * First half (0..0.5) follows tileA's curved road to the shared edge;
 * second half (0.5..1) follows tileB's curved road from the shared edge to tileB's center.
 */
export function sampleVehicleWorldPos(
  tileA: HexTile,
  tileB: HexTile | null,
  dir: number,
  t: number
): Point2D {
  const pA = hexToWorld(tileA.q, tileA.r, tileA.elevation);
  const hubA = getRoadHub(tileA);
  if (!tileB || dir < 0) return hubA;

  const pB = hexToWorld(tileB.q, tileB.r, tileB.elevation);
  const hubB = getRoadHub(tileB);
  const edgeA = hexEdgeMidpoint(pA.x, pA.y, dir);
  const opp = (dir + 3) % 6;
  const edgeB = hexEdgeMidpoint(pB.x, pB.y, opp);
  // Shared visual join point averages slight elevation difference smoothly
  const join: Point2D = {
    x: (edgeA.x + edgeB.x) * 0.5,
    y: (edgeA.y + edgeB.y) * 0.5,
  };

  if (t <= 0.5) {
    const localT = t * 2;
    const ctrl = getRoadCurveControl(tileA, hubA.x, hubA.y, join, dir);
    return evalQuadBezier(hubA, ctrl, join, localT);
  } else {
    const localT = (t - 0.5) * 2;
    const ctrl = getRoadCurveControl(tileB, hubB.x, hubB.y, join, opp);
    return evalQuadBezier(join, ctrl, hubB, localT);
  }
}

export function pointInPolygon(px: number, py: number, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pickHexAtWorld(
  wx: number,
  wy: number,
  sortedTiles: HexTile[]
): HexCoord | null {
  // Iterate front-to-back (reverse painter's order) so elevated/foreground hexes win
  for (let i = sortedTiles.length - 1; i >= 0; i--) {
    const tile = sortedTiles[i];
    const center = hexToWorld(tile.q, tile.r, tile.elevation);
    const poly = hexCorners(center.x, center.y);
    if (pointInPolygon(wx, wy, poly)) {
      return { q: tile.q, r: tile.r };
    }
  }
  return null;
}

export function sortTilesForPainter(tiles: Iterable<HexTile>): HexTile[] {
  return Array.from(tiles).sort((a, b) => {
    const ya = a.r * 100 + a.q * 0.1;
    const yb = b.r * 100 + b.q * 0.1;
    return ya - yb;
  });
}

export { HEX_DIRECTIONS };
