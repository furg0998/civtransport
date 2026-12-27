import { HEX_DIRECTIONS, listEdges, type HexCoord, type HexTile } from '@civtransport/sim';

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

/** Canonical local fallback arms. A two-port route shares an interior tangent
 * rather than two independently generated curves ending at a conspicuous dot.
 * At each edge the tangent follows the projected neighbour axis. */
export function legacyRoadArm(tile: HexTile, hub: Point2D, dir: number): Point2D[] {
  const edge = hexEdgeMidpoint(0, 0, dir);
  const ports = listEdges(tile.roadMask);
  const other = ports.length === 2 ? ports.find(d => d !== dir) : undefined;
  const length = Math.hypot(edge.x - hub.x, edge.y - hub.y);
  const control = getRoadCurveControl(tile, hub.x, hub.y, edge, dir);
  const unit = (x: number, y: number): Point2D => {
    const n = Math.hypot(x, y) || 1;
    return { x: x / n, y: y / n };
  };
  let tangent = unit(control.x - hub.x, control.y - hub.y);
  if (other !== undefined && ports.includes(dir)) {
    const opposite = hexEdgeMidpoint(0, 0, other);
    // One tangent line through the hub, pointing in opposite directions.
    const chord = unit(edge.x - opposite.x, edge.y - opposite.y);
    const bend = tile.terrain === 'forest' ? .30 : tile.terrain === 'hills' ? .42 :
      tile.terrain === 'mountain' ? .55 : tile.terrain === 'marsh' ? .25 : 0;
    const sign = tile.decorSeed % 2 === 0 ? 1 : -1;
    tangent = unit(chord.x - chord.y * bend * sign, chord.y + chord.x * bend * sign);
  }
  const radial = unit(edge.x, edge.y);
  const c1 = { x: hub.x + tangent.x * length / 3, y: hub.y + tangent.y * length / 3 };
  const c2 = { x: edge.x - radial.x * length / 3, y: edge.y - radial.y * length / 3 };
  return Array.from({ length: 25 }, (_, i) => {
    const t = i / 24, m = 1 - t;
    return {
      x: m*m*m*hub.x + 3*m*m*t*c1.x + 3*m*t*t*c2.x + t*t*t*edge.x,
      y: m*m*m*hub.y + 3*m*m*t*c1.y + 3*m*t*t*c2.y + t*t*t*edge.y,
    };
  });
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

/** Axial centres within a world-space rectangle, clipped to the finite map.
 * Work depends on viewport size, not the total area of an unexplored map. */
export function* hexCentresInBounds(radius:number,left:number,top:number,right:number,bottom:number):Generator<HexCoord> {
  const dx=HEX_RADIUS*SQRT3,dy=HEX_RADIUS*1.5*HEX_Y_SCALE;
  const r0=Math.max(-radius,Math.ceil(top/dy)),r1=Math.min(radius,Math.floor(bottom/dy));
  for(let r=r0;r<=r1;r++){
    const q0=Math.max(-radius,-r-radius,Math.ceil(left/dx-r/2));
    const q1=Math.min(radius,-r+radius,Math.floor(right/dx-r/2));
    for(let q=q0;q<=q1;q++)yield {q,r};
  }
}
