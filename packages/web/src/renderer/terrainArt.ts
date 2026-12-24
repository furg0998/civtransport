import {
  hasEdge,
  hexKey,
  hexNeighbor,
  type City,
  type HexTile,
  type TerrainType,
} from '@civtransport/sim';
import type { BuildingPlacement } from './buildingArt.js';
import {
  ART_SCALE,
  ELEVATION_PX,
  HEX_RADIUS,
  SQRT3,
  getRoadCurveControl,
  getRoadHub,
  hexCorners,
  hexEdgeMidpoint,
  hexToWorld,
  type Point2D,
} from './geometry.js';

interface TerrainPalette {
  top: string;
  bottom: string;
  skirtLight: string;
  skirtMid: string;
  skirtDark: string;
  rimHighlight: string;
  stroke: string;
}

const PALETTES: Record<TerrainType, TerrainPalette> = {
  plains: {
    top: '#95c46b',
    bottom: '#76a44e',
    skirtLight: '#6b8f48',
    skirtMid: '#58783c',
    skirtDark: '#476330',
    rimHighlight: 'rgba(230, 246, 178, 0.34)',
    stroke: 'rgba(65, 92, 42, 0.22)',
  },
  forest: {
    top: '#75a356',
    bottom: '#59873e',
    skirtLight: '#527a3a',
    skirtMid: '#43662f',
    skirtDark: '#355224',
    rimHighlight: 'rgba(198, 228, 148, 0.26)',
    stroke: 'rgba(46, 72, 32, 0.24)',
  },
  hills: {
    top: '#aeb670',
    bottom: '#8a9250',
    skirtLight: '#82864d',
    skirtMid: '#6b6e3f',
    skirtDark: '#555832',
    rimHighlight: 'rgba(238, 240, 176, 0.36)',
    stroke: 'rgba(84, 86, 48, 0.28)',
  },
  mountain: {
    top: '#8c9399',
    bottom: '#697178',
    skirtLight: '#6e767d',
    skirtMid: '#555d64',
    skirtDark: '#41484f',
    rimHighlight: 'rgba(218, 226, 232, 0.38)',
    stroke: 'rgba(50, 56, 63, 0.36)',
  },
  marsh: {
    top: '#6b8662',
    bottom: '#4f694b',
    skirtLight: '#4c6549',
    skirtMid: '#3d533c',
    skirtDark: '#2f4230',
    rimHighlight: 'rgba(176, 206, 160, 0.22)',
    stroke: 'rgba(44, 64, 46, 0.28)',
  },
  // River hexes are grassy-sand floodplain banks; the water itself is a slender channel
  river: {
    top: '#a9c37c',
    bottom: '#8aa862',
    skirtLight: '#7f9a5a',
    skirtMid: '#6c844c',
    skirtDark: '#5a6f3f',
    rimHighlight: 'rgba(232, 240, 196, 0.32)',
    stroke: 'rgba(52, 72, 34, 0.32)',
  },
};

/** Road stroke widths shrink a little less than terrain art so road tiers stay legible. */
const ROAD_WIDTH_SCALE = Math.min(1, ART_SCALE * 1.15);

/**
 * Draws art authored at ART_REFERENCE_RADIUS around (cx, cy) at the current hex scale.
 * Only local offsets are scaled; geometry-derived world points must not be drawn inside.
 */
function withArtScale(ctx: CanvasRenderingContext2D, cx: number, cy: number, draw: () => void): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(ART_SCALE, ART_SCALE);
  ctx.translate(-cx, -cy);
  draw();
  ctx.restore();
}

/** Labels shrink less than terrain art so they stay readable at normal zoom. */
const LABEL_SCALE = 0.8;

/** Inside withArtScale: restore world scale around (x, y), optionally applying an extra scale. */
function withUnscaledLabel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  draw: () => void,
  extraScale = 1
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(extraScale / ART_SCALE, extraScale / ART_SCALE);
  ctx.translate(-x, -y);
  draw();
  ctx.restore();
}

export type MountainVariant =
  | 'alpine_horn'
  | 'twin_crags'
  | 'stepped_slate'
  | 'pine_scree'
  | 'glacial_spires';

export const MOUNTAIN_VARIANTS: readonly MountainVariant[] = [
  'alpine_horn',
  'twin_crags',
  'stepped_slate',
  'pine_scree',
  'glacial_spires',
];

/**
 * Deterministic proper 5-coloring of the axial hex grid so adjacent mountain
 * tiles never repeat the same silhouette archetype.
 */
export function getMountainVariant(
  tile: Pick<HexTile, 'q' | 'r' | 'decorSeed'>
): MountainVariant {
  const idx = (((tile.q * 2 + tile.r) % 5) + 5) % 5;
  return MOUNTAIN_VARIANTS[idx];
}

function seededRand(seed: number, idx: number): number {
  const x = Math.sin(seed * 12.9898 + idx * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function drawBoulder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  mossy = false
): void {
  // Ground shadow
  ctx.fillStyle = 'rgba(26, 32, 28, 0.28)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.25, y + r * 0.35, r * 1.15, r * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shaded left rock body
  ctx.fillStyle = mossy ? '#5e6b58' : '#58616a';
  ctx.beginPath();
  ctx.moveTo(x - r, y + r * 0.2);
  ctx.lineTo(x - r * 0.55, y - r * 0.65);
  ctx.lineTo(x + r * 0.2, y - r * 0.8);
  ctx.lineTo(x + r, y + r * 0.15);
  ctx.lineTo(x + r * 0.3, y + r * 0.55);
  ctx.lineTo(x - r * 0.5, y + r * 0.5);
  ctx.closePath();
  ctx.fill();

  // Sunlit right-top facet
  ctx.fillStyle = mossy ? '#859678' : '#8c969f';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.15, y - r * 0.7);
  ctx.lineTo(x + r * 0.2, y - r * 0.8);
  ctx.lineTo(x + r, y + r * 0.15);
  ctx.lineTo(x + r * 0.25, y + r * 0.35);
  ctx.lineTo(x - r * 0.1, y - r * 0.1);
  ctx.closePath();
  ctx.fill();

  // Crisp highlight rim
  ctx.fillStyle = mossy ? 'rgba(210, 224, 178, 0.45)' : 'rgba(232, 238, 242, 0.42)';
  ctx.beginPath();
  ctx.moveTo(x + r * 0.1, y - r * 0.72);
  ctx.lineTo(x + r * 0.65, y - r * 0.25);
  ctx.lineTo(x + r * 0.15, y - r * 0.2);
  ctx.closePath();
  ctx.fill();
}

function drawGrassTuft(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale = 1,
  color = 'rgba(72, 112, 42, 0.52)'
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.05 * scale;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - 2.6 * scale, y - 4.2 * scale);
  ctx.moveTo(x, y);
  ctx.lineTo(x + 0.4 * scale, y - 5.2 * scale);
  ctx.moveTo(x, y);
  ctx.lineTo(x + 3.0 * scale, y - 3.8 * scale);
  ctx.stroke();
}

export function drawHexBase(
  ctx: CanvasRenderingContext2D,
  tile: HexTile,
  timeSec: number,
  tiles: Map<string, HexTile>
): void {
  const center = hexToWorld(tile.q, tile.r, tile.elevation);
  const corners = hexCorners(center.x, center.y);
  const pal = PALETTES[tile.terrain];

  // Faceted 3-face 2.5D elevation skirt on lower 3 edges (c0->c1, c1->c2, c2->c3)
  const skirtDepth = Math.max(6 * ART_SCALE, tile.elevation * ELEVATION_PX + 7 * ART_SCALE);
  const skirtFaces: Array<[number, number, string]> = [
    [0, 1, pal.skirtLight],
    [1, 2, pal.skirtMid],
    [2, 3, pal.skirtDark],
  ];
  for (const [a, b, fill] of skirtFaces) {
    ctx.beginPath();
    ctx.moveTo(corners[a].x, corners[a].y);
    ctx.lineTo(corners[b].x, corners[b].y);
    ctx.lineTo(corners[b].x, corners[b].y + skirtDepth);
    ctx.lineTo(corners[a].x, corners[a].y + skirtDepth);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  // Subtle vertical crease lines between skirt bevel faces
  ctx.strokeStyle = 'rgba(20, 26, 22, 0.2)';
  ctx.lineWidth = 0.8;
  for (const idx of [1, 2]) {
    ctx.beginPath();
    ctx.moveTo(corners[idx].x, corners[idx].y);
    ctx.lineTo(corners[idx].x, corners[idx].y + skirtDepth);
    ctx.stroke();
  }

  // Top hex face with warm directional sunlight gradient
  const grad = ctx.createLinearGradient(
    center.x - 30 * ART_SCALE,
    center.y - 35 * ART_SCALE,
    center.x + 30 * ART_SCALE,
    center.y + 35 * ART_SCALE
  );
  grad.addColorStop(0, pal.top);
  grad.addColorStop(1, pal.bottom);

  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 6; i++) {
    ctx.lineTo(corners[i].x, corners[i].y);
  }
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = pal.stroke;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Warm upper-rim bevel highlight on northern edges (c3 -> c4 -> c5 -> c0)
  ctx.beginPath();
  ctx.moveTo(corners[3].x, corners[3].y);
  ctx.lineTo(corners[4].x, corners[4].y);
  ctx.lineTo(corners[5].x, corners[5].y);
  ctx.lineTo(corners[0].x, corners[0].y);
  ctx.strokeStyle = pal.rimHighlight;
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Terrain surface details (authored at reference radius)
  withArtScale(ctx, center.x, center.y, () => drawHexSurfaceDetails(ctx, tile, center, timeSec, tiles));
}

function drawHexSurfaceDetails(
  ctx: CanvasRenderingContext2D,
  tile: HexTile,
  center: Point2D,
  timeSec: number,
  tiles: Map<string, HexTile>
): void {
  if (tile.terrain === 'plains' && tile.building === 'none') {
    // Soft meadow grass tufts
    for (let i = 0; i < 3; i++) {
      const ox = (seededRand(tile.decorSeed, i + 20) - 0.5) * 48;
      const oy = (seededRand(tile.decorSeed, i + 30) - 0.5) * 28;
      drawGrassTuft(ctx, center.x + ox, center.y + oy, 0.85, 'rgba(74, 114, 44, 0.42)');
    }
    // Delicate wildflower specks
    const flowerColors = [
      'rgba(255, 248, 206, 0.65)',
      'rgba(252, 224, 116, 0.6)',
      'rgba(244, 220, 236, 0.5)',
    ];
    for (let i = 0; i < 4; i++) {
      const ox = (seededRand(tile.decorSeed, i) - 0.5) * 46;
      const oy = (seededRand(tile.decorSeed, i + 10) - 0.5) * 28;
      ctx.fillStyle = flowerColors[i % flowerColors.length];
      ctx.beginPath();
      ctx.arc(center.x + ox, center.y + oy, 1.35, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tile.terrain === 'forest') {
    // Dappled mossy woodland floor patches
    for (let i = 0; i < 3; i++) {
      const ox = (seededRand(tile.decorSeed, i + 40) - 0.5) * 40;
      const oy = (seededRand(tile.decorSeed, i + 50) - 0.5) * 24;
      ctx.fillStyle = 'rgba(42, 70, 32, 0.22)';
      ctx.beginPath();
      ctx.ellipse(center.x + ox, center.y + oy, 12, 6, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tile.terrain === 'river') {
    drawRiverChannel(ctx, tile, center, timeSec, tiles);
  } else if (tile.terrain === 'marsh') {
    // Organic reflective peat pools
    const drawPool = (px: number, py: number, rx: number, ry: number, rot: number) => {
      // Wet muddy shoreline rim
      ctx.fillStyle = 'rgba(66, 86, 58, 0.55)';
      ctx.beginPath();
      ctx.ellipse(px, py, rx + 2.2, ry + 1.4, rot, 0, Math.PI * 2);
      ctx.fill();
      // Deep bog water
      ctx.fillStyle = '#2d4b44';
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
      // Sky reflection sheen
      ctx.fillStyle = 'rgba(132, 178, 172, 0.34)';
      ctx.beginPath();
      ctx.ellipse(px + rx * 0.16, py - ry * 0.15, rx * 0.58, ry * 0.45, rot, 0, Math.PI * 2);
      ctx.fill();
    };
    const flip = seededRand(tile.decorSeed, 1) > 0.5 ? 1 : -1;
    drawPool(center.x - 10 * flip, center.y + 5, 14, 6.8, -0.22 * flip);
    drawPool(center.x + 12 * flip, center.y - 6, 10.5, 5.2, 0.25 * flip);
    drawPool(center.x + 4 * flip, center.y + 13, 8, 3.8, 0.08 * flip);

    // Mossy hummock tufts
    for (let i = 0; i < 3; i++) {
      const ox = (seededRand(tile.decorSeed, i + 12) - 0.5) * 44;
      const oy = (seededRand(tile.decorSeed, i + 22) - 0.5) * 24;
      ctx.fillStyle = 'rgba(116, 146, 88, 0.48)';
      ctx.beginPath();
      ctx.ellipse(center.x + ox, center.y + oy, 5.5, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tile.terrain === 'hills') {
    // Layered sunlit rolling hillocks (Settlers meadow-ochre style)
    const flip = seededRand(tile.decorSeed, 2) > 0.5 ? 1 : -1;
    const drawHillock = (hx: number, hy: number, rx: number, ry: number) => {
      // Soft blended base shadow
      ctx.fillStyle = 'rgba(72, 78, 38, 0.22)';
      ctx.beginPath();
      ctx.ellipse(hx + 1.5, hy + 1.5, rx * 1.03, ry * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();

      // Hill mound with warm sunlit gradient & soft curved base
      const hGrad = ctx.createLinearGradient(hx - rx * 0.4, hy - ry, hx + rx * 0.5, hy + ry * 0.25);
      hGrad.addColorStop(0, '#c7cf84');
      hGrad.addColorStop(0.55, '#a0aa5f');
      hGrad.addColorStop(1, 'rgba(130, 138, 74, 0.85)');
      ctx.fillStyle = hGrad;
      ctx.beginPath();
      ctx.ellipse(hx, hy, rx, ry, 0, Math.PI, Math.PI * 2);
      ctx.quadraticCurveTo(hx, hy + ry * 0.22, hx - rx, hy);
      ctx.closePath();
      ctx.fill();

      // Sunlit crest rim
      ctx.strokeStyle = 'rgba(240, 244, 180, 0.38)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(hx, hy, rx * 0.86, ry * 0.84, 0, Math.PI * 1.16, Math.PI * 1.86);
      ctx.stroke();
    };

    if (tile.building === 'none' && tile.roadMask === 0) {
      drawHillock(center.x - 10 * flip, center.y + 3, 23, 12.5);
      drawHillock(center.x + 13 * flip, center.y - 3, 17, 9.5);
      drawHillock(center.x + 2 * flip, center.y + 10, 16, 7.5);
      drawBoulder(ctx, center.x - 20 * flip, center.y + 9, 3.4, true);
      if (seededRand(tile.decorSeed, 5) > 0.4) {
        drawBoulder(ctx, center.x + 21 * flip, center.y + 6, 2.7, true);
      }
      drawGrassTuft(ctx, center.x - 4 * flip, center.y - 7, 0.8, 'rgba(92, 102, 46, 0.46)');
    } else {
      // Keep center flatter so roads & quarries sit cleanly
      drawHillock(center.x - 16 * flip, center.y - 8, 14, 8.5);
      drawHillock(center.x + 16 * flip, center.y + 9, 13, 7.5);
    }
  } else if (tile.terrain === 'mountain') {
    // Textured rocky granite plinth & wider scree apron grounding the massif
    const rockGrad = ctx.createRadialGradient(
      center.x,
      center.y + 2,
      6,
      center.x,
      center.y + 2,
      40
    );
    rockGrad.addColorStop(0, 'rgba(48, 54, 62, 0.45)');
    rockGrad.addColorStop(0.7, 'rgba(68, 74, 82, 0.25)');
    rockGrad.addColorStop(1, 'rgba(84, 90, 96, 0)');
    ctx.fillStyle = rockGrad;
    ctx.beginPath();
    ctx.ellipse(center.x, center.y + 3, 40, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Scattered warm-grey gravel/scree flecks around base
    for (let i = 0; i < 8; i++) {
      const ox = (seededRand(tile.decorSeed, i + 60) - 0.5) * 64;
      const oy = (seededRand(tile.decorSeed, i + 70) - 0.5) * 34;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(182, 190, 196, 0.36)' : 'rgba(58, 64, 72, 0.38)';
      ctx.beginPath();
      ctx.ellipse(center.x + ox, center.y + oy, 4.8, 2.3, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Slender river channel: water ribbons from the hex centre to each edge shared with another
 * river hex (or off the map edge at the river mouth/source). Called inside withArtScale, so it
 * temporarily restores world scale for geometry-derived points.
 */
function drawRiverChannel(
  ctx: CanvasRenderingContext2D,
  tile: HexTile,
  center: Point2D,
  timeSec: number,
  tiles: Map<string, HexTile>
): void {
  withUnscaledLabel(ctx, center.x, center.y, () => {
    const dirs: number[] = [];
    let offMap = -1;
    for (let dir = 0; dir < 6; dir++) {
      const n = tiles.get(hexKey(hexNeighbor(tile, dir)));
      if (n && n.terrain === 'river') dirs.push(dir);
      else if (!n) offMap = dir;
    }
    if (dirs.length === 1) {
      // River source/mouth at the map edge: continue straight out if possible
      const straight = (dirs[0] + 3) % 6;
      dirs.push(tiles.has(hexKey(hexNeighbor(tile, straight))) && offMap >= 0 ? offMap : straight);
    }

    const hexWidth = HEX_RADIUS * SQRT3;
    const channel = hexWidth * 0.34;
    const strokeChannel = (color: string, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      // Butt caps end exactly on the shared edge (perpendicular to it), so neighbouring river
      // hexes join seamlessly instead of overlapping round caps.
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'round';
      if (dirs.length === 0) {
        ctx.beginPath();
        ctx.ellipse(center.x, center.y, width * 0.6, width * 0.6 * 0.78, 0, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        return;
      }
      if (dirs.length === 2) {
        // Smooth meander: curve between the two shared edges with the hex centre as control
        // point, so tangents line up with the neighbouring river hexes (C1 across edges).
        const a = hexEdgeMidpoint(center.x, center.y, dirs[0]);
        const b = hexEdgeMidpoint(center.x, center.y, dirs[1]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(center.x, center.y, b.x, b.y);
        ctx.stroke();
        return;
      }
      for (const dir of dirs) {
        const edge = hexEdgeMidpoint(center.x, center.y, dir);
        ctx.beginPath();
        ctx.moveTo(center.x, center.y);
        ctx.lineTo(edge.x, edge.y);
        ctx.stroke();
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(center.x, center.y, width / 2, 0, Math.PI * 2);
      ctx.fill();
    };

    ctx.save();
    strokeChannel('rgba(206, 190, 138, 0.85)', channel + 6 * ART_SCALE); // sandy bank
    strokeChannel('#3f83a8', channel);
    strokeChannel('#5da6c9', channel * 0.55);

    // Gentle animated ripples drifting along the channel
    const phase = timeSec * 0.9 + tile.q * 0.7 + tile.r * 1.1;
    ctx.strokeStyle = 'rgba(232, 248, 255, 0.55)';
    ctx.lineWidth = 1;
    ctx.lineCap = 'round';
    for (const dir of dirs) {
      const edge = hexEdgeMidpoint(center.x, center.y, dir);
      const t = (phase + dir * 0.37) % 1;
      const px = center.x + (edge.x - center.x) * t;
      const py = center.y + (edge.y - center.y) * t;
      ctx.beginPath();
      ctx.moveTo(px - 2.5 * ART_SCALE * 2, py);
      ctx.quadraticCurveTo(px, py - 1.6, px + 2.5 * ART_SCALE * 2, py);
      ctx.stroke();
    }
    const glintAlpha = 0.25 + 0.25 * Math.sin(timeSec * 2.6 + tile.decorSeed);
    ctx.fillStyle = `rgba(245, 253, 255, ${glintAlpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(center.x + 2, center.y - 1.5, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

export function drawHexRoads(
  ctx: CanvasRenderingContext2D,
  tile: HexTile,
  tiles: Map<string, HexTile>
): void {
  if (tile.roadMask === 0) return;
  // Mountain tiles render their winding foothill/saddle pass over the peaks in drawMountainPassOverlay
  if (tile.terrain === 'mountain') return;
  const center = hexToWorld(tile.q, tile.r, tile.elevation);

  const isTrail = tile.roadSurface === 'trail';
  const isCobble = tile.roadSurface === 'cobble';
  const isBridge = tile.roadSurface === 'bridge';

  const drawPass = (stroke: string, width: number, dash?: number[]) => {
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width * ROAD_WIDTH_SCALE;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (dash) ctx.setLineDash(dash.map((d) => d * ROAD_WIDTH_SCALE));

    for (let dir = 0; dir < 6; dir++) {
      if (!hasEdge(tile.roadMask, dir)) continue;
      const nCoord = hexNeighbor(tile, dir);
      const nTile = tiles.get(hexKey(nCoord));
      const edgeSelf = hexEdgeMidpoint(center.x, center.y, dir);
      let join: Point2D = edgeSelf;
      if (nTile) {
        const nCenter = hexToWorld(nTile.q, nTile.r, nTile.elevation);
        const edgeOther = hexEdgeMidpoint(nCenter.x, nCenter.y, (dir + 3) % 6);
        join = {
          x: (edgeSelf.x + edgeOther.x) * 0.5,
          y: (edgeSelf.y + edgeOther.y) * 0.5,
        };
      }
      const ctrl = getRoadCurveControl(tile, center.x, center.y, join, dir);
      ctx.beginPath();
      ctx.moveTo(center.x, center.y);
      ctx.quadraticCurveTo(ctrl.x, ctrl.y, join.x, join.y);
      ctx.stroke();
    }
    ctx.restore();
  };

  if (isBridge) {
    drawPass('#4a321d', 13);
    drawPass('#9c7046', 9.5);
    drawPass('#6e4a29', 7, [4, 4]);
  } else if (isCobble) {
    // Broad stone-curbed Cobblestone Road (fastest, all vehicles)
    drawPass('#3d444b', 14.5);
    drawPass('#8c969f', 11.2);
    drawPass('#c5ced6', 7.4, [4.5, 3.5]);
    drawPass('#e2e8ee', 1.8, [3, 6]);
  } else if (isTrail) {
    // Narrow worn Donkey Trail (footpath / pack-animal track)
    drawPass('#6a543a', 5.8);
    drawPass('#c6ae84', 3.4);
    drawPass('#e4d5b4', 1.5, [2.5, 4.5]);
  } else {
    // Classic Settlers medium-width sandy Dirt Road
    drawPass('#755939', 10.5);
    drawPass('#c9ab7a', 7);
    drawPass('#dfd0a8', 2.4);
  }

  // Smooth central hub dot so junctions look unified
  ctx.beginPath();
  ctx.arc(
    center.x,
    center.y,
    (isCobble ? 5.6 : isTrail ? 2.1 : 3.6) * ROAD_WIDTH_SCALE,
    0,
    Math.PI * 2
  );
  ctx.fillStyle = isBridge
    ? '#9c7046'
    : isCobble
      ? '#8c969f'
      : isTrail
        ? '#c6ae84'
        : '#c9ab7a';
  ctx.fill();
}

// Pines are the most numerous terrain feature on the larger map, so each variant is rasterized
// once into mip-levelled sprites and stamped with drawImage instead of ~11 path fills per tree.
const PINE_SPRITE_LEVELS = [1.5, 3, 6];
const PINE_BOUNDS = { minX: -8, minY: -21, maxX: 10, maxY: 5.5 };
const pineSprites = new Map<string, HTMLCanvasElement | null>();

function getPineSprite(alpine: boolean, res: number): HTMLCanvasElement | null {
  const key = `${alpine ? 'a' : 'p'}${res}`;
  if (pineSprites.has(key)) return pineSprites.get(key) ?? null;
  let sprite: HTMLCanvasElement | null = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil((PINE_BOUNDS.maxX - PINE_BOUNDS.minX) * res);
    canvas.height = Math.ceil((PINE_BOUNDS.maxY - PINE_BOUNDS.minY) * res);
    const sctx = canvas.getContext('2d');
    if (sctx) {
      sctx.scale(res, res);
      sctx.translate(-PINE_BOUNDS.minX, -PINE_BOUNDS.minY);
      drawPineTreeVector(sctx, 0, 0, 1, alpine);
      sprite = canvas;
    }
  }
  pineSprites.set(key, sprite);
  return sprite;
}

function drawPineTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale = 1,
  alpine = false
): void {
  const m = ctx.getTransform();
  const pxPerUnit = Math.hypot(m.a, m.b) * scale;
  const res =
    PINE_SPRITE_LEVELS.find((level) => level >= pxPerUnit) ??
    PINE_SPRITE_LEVELS[PINE_SPRITE_LEVELS.length - 1];
  const sprite = getPineSprite(alpine, res);
  if (!sprite) {
    drawPineTreeVector(ctx, x, y, scale, alpine);
    return;
  }
  ctx.drawImage(
    sprite,
    x + PINE_BOUNDS.minX * scale,
    y + PINE_BOUNDS.minY * scale,
    (PINE_BOUNDS.maxX - PINE_BOUNDS.minX) * scale,
    (PINE_BOUNDS.maxY - PINE_BOUNDS.minY) * scale
  );
}

function drawPineTreeVector(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  alpine: boolean
): void {
  const s = scale;
  // Ground shadow
  ctx.fillStyle = 'rgba(24, 40, 20, 0.32)';
  ctx.beginPath();
  ctx.ellipse(x + 2.8 * s, y + 2 * s, 6.2 * s, 2.9 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Trunk
  ctx.fillStyle = '#5a3b22';
  ctx.fillRect(x - 1.3 * s, y - 4.2 * s, 2.6 * s, 5.2 * s);

  const darkGreen = alpine ? '#21482c' : '#265329';
  const midGreen = alpine ? '#2d5e37' : '#336b32';
  const lightGreen = alpine ? '#447b47' : '#4a8a3e';

  // 3 stacked conical pine tiers for classic Settlers fullness
  const tiers = [
    { topY: -10.5, botY: -3.2, halfW: 7.4 },
    { topY: -15.2, botY: -8.0, halfW: 5.9 },
    { topY: -20.2, botY: -13.2, halfW: 4.1 },
  ];

  for (const t of tiers) {
    // Full shaded silhouette
    ctx.fillStyle = darkGreen;
    ctx.beginPath();
    ctx.moveTo(x, y + t.topY * s);
    ctx.lineTo(x + t.halfW * s, y + t.botY * s);
    ctx.lineTo(x, y + (t.botY + 1.2) * s);
    ctx.lineTo(x - t.halfW * s, y + t.botY * s);
    ctx.closePath();
    ctx.fill();

    // Sunlit right bough facet
    ctx.fillStyle = midGreen;
    ctx.beginPath();
    ctx.moveTo(x, y + t.topY * s);
    ctx.lineTo(x + t.halfW * s, y + t.botY * s);
    ctx.lineTo(x + 0.5 * s, y + (t.botY + 1.0) * s);
    ctx.closePath();
    ctx.fill();

    // Warm sunlit right rim
    ctx.fillStyle = lightGreen;
    ctx.beginPath();
    ctx.moveTo(x, y + t.topY * s);
    ctx.lineTo(x + t.halfW * 0.72 * s, y + (t.botY - 0.6) * s);
    ctx.lineTo(x + t.halfW * 0.18 * s, y + (t.botY - 0.4) * s);
    ctx.closePath();
    ctx.fill();
  }
}

function drawBroadleafTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale = 1
): void {
  const s = scale;
  // Ground shadow
  ctx.fillStyle = 'rgba(24, 42, 20, 0.3)';
  ctx.beginPath();
  ctx.ellipse(x + 3 * s, y + 2 * s, 6.8 * s, 3.1 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Trunk
  ctx.fillStyle = '#634329';
  ctx.fillRect(x - 1.5 * s, y - 5.5 * s, 3 * s, 6.5 * s);

  // Shaded lower crown
  ctx.fillStyle = '#33662b';
  ctx.beginPath();
  ctx.arc(x - 2.6 * s, y - 9.5 * s, 5.2 * s, 0, Math.PI * 2);
  ctx.arc(x + 2.8 * s, y - 9.2 * s, 4.9 * s, 0, Math.PI * 2);
  ctx.arc(x, y - 12.6 * s, 5.5 * s, 0, Math.PI * 2);
  ctx.fill();

  // Midtone foliage
  ctx.fillStyle = '#4b8638';
  ctx.beginPath();
  ctx.arc(x + 1.2 * s, y - 10.6 * s, 4.8 * s, 0, Math.PI * 2);
  ctx.arc(x - 1.5 * s, y - 12.4 * s, 4.4 * s, 0, Math.PI * 2);
  ctx.fill();

  // Warm sunlit upper-right crown highlight
  ctx.fillStyle = '#6aa84a';
  ctx.beginPath();
  ctx.arc(x + 2.0 * s, y - 13.4 * s, 3.2 * s, 0, Math.PI * 2);
  ctx.fill();
}

interface PeakStyle {
  shadowRock: string;
  deepShadowRock: string;
  litRock: string;
  ridgeHighlight: string;
  snowShadow: string;
  snowLit: string;
  snowRatio: number; // 0 = no snow, 0.45 = deep alpine snowcap
  mossBase?: string;
}

function drawFacetedPeak(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  w: number,
  h: number,
  style: PeakStyle,
  ridgeShift = 0.06,
  seed = 1
): void {
  const apexX = px + w * ridgeShift;
  const apexY = py - h;
  const leftKneeX = px - w * 0.56;
  const leftKneeY = py - h * 0.42;
  const rightKneeX = px + w * 0.54;
  const rightKneeY = py - h * 0.46;
  const baseMidX = px + w * (ridgeShift * 0.4);
  const baseMidY = py + 3.5;

  // Soft cast shadow behind/beneath peak
  ctx.fillStyle = 'rgba(26, 32, 40, 0.28)';
  ctx.beginPath();
  ctx.ellipse(px + 2, py + 3.5, w * 0.96, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shaded left slope (cool slate-blue)
  ctx.fillStyle = style.shadowRock;
  ctx.beginPath();
  ctx.moveTo(apexX, apexY);
  ctx.lineTo(leftKneeX, leftKneeY);
  ctx.lineTo(px - w, py + 0.5);
  ctx.lineTo(baseMidX, baseMidY);
  ctx.closePath();
  ctx.fill();

  // Deeper shadow sub-facet on lower-left gully
  ctx.fillStyle = style.deepShadowRock;
  ctx.beginPath();
  ctx.moveTo(apexX, apexY);
  ctx.lineTo(px - w * 0.26, py - h * 0.28);
  ctx.lineTo(px - w * 0.62, py + 1.5);
  ctx.lineTo(baseMidX, baseMidY);
  ctx.closePath();
  ctx.fill();

  // Sunlit right slope (warm granite)
  ctx.fillStyle = style.litRock;
  ctx.beginPath();
  ctx.moveTo(apexX, apexY);
  ctx.lineTo(rightKneeX, rightKneeY);
  ctx.lineTo(px + w, py + 0.5);
  ctx.lineTo(baseMidX, baseMidY);
  ctx.closePath();
  ctx.fill();

  // Warm sunlit highlight bevel along the sunlit ridge spine
  ctx.fillStyle = style.ridgeHighlight;
  ctx.beginPath();
  ctx.moveTo(apexX, apexY);
  ctx.lineTo(px + w * 0.34, py - h * 0.42);
  ctx.lineTo(px + w * 0.14, py - h * 0.16);
  ctx.lineTo(baseMidX, baseMidY - 2);
  ctx.closePath();
  ctx.fill();

  // Optional mossy/lichen lower flank for timberline peaks
  if (style.mossBase) {
    ctx.fillStyle = style.mossBase;
    ctx.beginPath();
    ctx.moveTo(px - w * 0.92, py + 0.5);
    ctx.lineTo(px - w * 0.52, py - h * 0.24);
    ctx.lineTo(px - w * 0.14, py - h * 0.12);
    ctx.lineTo(px + w * 0.46, py - h * 0.22);
    ctx.lineTo(px + w * 0.92, py + 0.5);
    ctx.lineTo(baseMidX, baseMidY);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle dark rock-crack / ridge striation lines
  ctx.strokeStyle = 'rgba(34, 40, 48, 0.34)';
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.moveTo(apexX, apexY + 2);
  ctx.lineTo(baseMidX - 0.5, baseMidY - 1);
  ctx.moveTo(leftKneeX + 3, leftKneeY + 2);
  ctx.lineTo(px - w * 0.45, py - 1);
  ctx.moveTo(rightKneeX - 2, rightKneeY + 3);
  ctx.lineTo(px + w * 0.48, py - 1);
  ctx.stroke();

  // Sculpted 2-tone snow cap (cool icy-blue shaded left + bright sunlit right)
  if (style.snowRatio > 0.05) {
    const sr = style.snowRatio;
    const jitter = (seededRand(seed, 3) - 0.5) * 0.06;
    const leftEdgeX = apexX + (leftKneeX - apexX) * (sr * 1.45);
    const leftEdgeY = apexY + (leftKneeY - apexY) * (sr * 1.45);
    const rightEdgeX = apexX + (rightKneeX - apexX) * (sr * 1.5);
    const rightEdgeY = apexY + (rightKneeY - apexY) * (sr * 1.5);
    const spineMidX = apexX + (baseMidX - apexX) * (sr * 1.15);
    const spineMidY = apexY + (baseMidY - apexY) * (sr * 1.15);

    // Shaded left snow
    ctx.fillStyle = style.snowShadow;
    ctx.beginPath();
    ctx.moveTo(apexX, apexY);
    ctx.lineTo(leftEdgeX, leftEdgeY);
    ctx.lineTo(apexX - w * (0.18 + jitter), apexY + h * (sr * 0.85));
    ctx.lineTo(spineMidX, spineMidY);
    ctx.closePath();
    ctx.fill();

    // Sunlit right snow
    ctx.fillStyle = style.snowLit;
    ctx.beginPath();
    ctx.moveTo(apexX, apexY);
    ctx.lineTo(rightEdgeX, rightEdgeY);
    ctx.lineTo(apexX + w * (0.24 - jitter), apexY + h * (sr * 0.92));
    ctx.lineTo(apexX + w * 0.08, apexY + h * (sr * 0.72));
    ctx.lineTo(spineMidX, spineMidY);
    ctx.closePath();
    ctx.fill();
  }

  // Crisp subtle silhouette outline for readability at all zoom levels
  ctx.strokeStyle = 'rgba(38, 44, 52, 0.42)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(px - w, py + 0.5);
  ctx.lineTo(leftKneeX, leftKneeY);
  ctx.lineTo(apexX, apexY);
  ctx.lineTo(rightKneeX, rightKneeY);
  ctx.lineTo(px + w, py + 0.5);
  ctx.stroke();
}

function drawMountainMassif(
  ctx: CanvasRenderingContext2D,
  tile: HexTile,
  x: number,
  y: number
): void {
  const variant = getMountainVariant(tile);
  const s = tile.decorSeed;
  const hJitter = 0.93 + seededRand(s, 11) * 0.14;
  const hasRoad = tile.roadMask !== 0;
  // When a road traverses a mountain tile, gently lift/compact the central peak so the pass reads clearly
  const passShiftY = hasRoad ? -6 : 0;
  const passScale = hasRoad ? 0.84 : 1;

  const alpineStyle: PeakStyle = {
    shadowRock: '#596573',
    deepShadowRock: '#46505c',
    litRock: '#899299',
    ridgeHighlight: '#a5adb2',
    snowShadow: '#cfe0ee',
    snowLit: '#f8fbff',
    snowRatio: 0.42,
  };

  switch (variant) {
    case 'alpine_horn': {
      // Dramatic Matterhorn-like central snow-capped alpine peak with flanking spurs
      drawFacetedPeak(
        ctx,
        x - 21,
        y + 1 + passShiftY,
        17 * passScale,
        26 * hJitter * passScale,
        { ...alpineStyle, snowRatio: 0.34 },
        -0.08,
        s + 1
      );
      drawFacetedPeak(
        ctx,
        x + 20,
        y + 3 + passShiftY,
        17 * passScale,
        24 * hJitter * passScale,
        { ...alpineStyle, snowRatio: 0.3 },
        0.1,
        s + 2
      );
      drawFacetedPeak(
        ctx,
        x + 1,
        y + 6 + passShiftY,
        25 * passScale,
        46 * hJitter * passScale,
        alpineStyle,
        0.05,
        s
      );
      if (!hasRoad) {
        drawBoulder(ctx, x - 24, y + 12, 3.8);
        drawBoulder(ctx, x + 23, y + 11, 3.2);
        drawPineTree(ctx, x - 14, y + 14, 0.58, true);
        drawPineTree(ctx, x + 15, y + 14, 0.54, true);
      }
      break;
    }

    case 'twin_crags': {
      // Two asymmetric rocky crags split by a rugged high mountain saddle
      const cragStyle: PeakStyle = {
        shadowRock: '#5a6066',
        deepShadowRock: '#464b52',
        litRock: '#918c82',
        ridgeHighlight: '#b0a99c',
        snowShadow: '#d3dfea',
        snowLit: '#f5f8fb',
        snowRatio: 0.28,
      };
      // Central rocky saddle bridge
      ctx.fillStyle = '#686d73';
      ctx.beginPath();
      ctx.moveTo(x - 18, y - 3 + passShiftY);
      ctx.quadraticCurveTo(x, y - 15 * passScale + passShiftY, x + 18, y - 1 + passShiftY);
      ctx.lineTo(x + 18, y + 9 + passShiftY);
      ctx.lineTo(x - 18, y + 9 + passShiftY);
      ctx.closePath();
      ctx.fill();
      // Snow patch nestled in the saddle
      ctx.fillStyle = '#e7eff6';
      ctx.beginPath();
      ctx.moveTo(x - 9 * passScale, y - 7 * passScale + passShiftY);
      ctx.quadraticCurveTo(x, y - 12 * passScale + passShiftY, x + 9 * passScale, y - 6 * passScale + passShiftY);
      ctx.quadraticCurveTo(x, y - 4 * passScale + passShiftY, x - 9 * passScale, y - 7 * passScale + passShiftY);
      ctx.closePath();
      ctx.fill();

      // Taller left-back crag
      drawFacetedPeak(
        ctx,
        x - 14,
        y + 5 + passShiftY,
        21 * passScale,
        39 * hJitter * passScale,
        cragStyle,
        -0.12,
        s + 3
      );
      // Sharper right-front crag
      drawFacetedPeak(
        ctx,
        x + 15,
        y + 8 + passShiftY,
        20 * passScale,
        34 * hJitter * passScale,
        { ...cragStyle, snowRatio: 0.24 },
        0.14,
        s + 4
      );
      if (!hasRoad) {
        drawBoulder(ctx, x - 2, y + 14, 3.9);
        drawBoulder(ctx, x + 8, y + 16, 2.8);
        drawBoulder(ctx, x - 25, y + 10, 3.0);
      }
      break;
    }

    case 'stepped_slate': {
      // Rugged asymmetric stratified slate ridge with stepped geological cliff shelves
      const sy = y + 6 + passShiftY;
      const sc = passScale;
      const h = 36 * hJitter * sc;

      // Ground shadow
      ctx.fillStyle = 'rgba(24, 30, 38, 0.3)';
      ctx.beginPath();
      ctx.ellipse(x + 1, sy + 5, 35 * sc, 9 * sc, 0, 0, Math.PI * 2);
      ctx.fill();

      // Flanking western crag spur anchoring the slate ridge
      drawFacetedPeak(
        ctx,
        x - 21 * sc,
        sy + 1,
        15 * sc,
        22 * hJitter * sc,
        {
          shadowRock: '#4c5662',
          deepShadowRock: '#3d4550',
          litRock: '#737f8c',
          ridgeHighlight: '#909ca8',
          snowShadow: '#cad9e6',
          snowLit: '#edf4fa',
          snowRatio: 0.22,
        },
        -0.15,
        s + 12
      );

      // 3 asymmetric stepped slate tiers (offset right-to-left like natural tilted strata)
      const tiers = [
        { cx: x + 2 * sc, yBot: sy + 3, yTop: sy - h * 0.38, wL: 31 * sc, wR: 29 * sc, topL: 24 * sc, topR: 23 * sc, snowH: 3.2 },
        { cx: x + 4 * sc, yBot: sy - h * 0.33, yTop: sy - h * 0.72, wL: 23 * sc, wR: 22 * sc, topL: 16 * sc, topR: 18 * sc, snowH: 3.8 },
        { cx: x + 5 * sc, yBot: sy - h * 0.67, yTop: sy - h, wL: 15 * sc, wR: 16 * sc, topL: 9 * sc, topR: 12 * sc, snowH: 4.5 },
      ];

      for (let i = 0; i < tiers.length; i++) {
        const t = tiers[i];
        const ridgeX = t.cx - 2.5 * sc;

        // Shaded left slate cliff
        ctx.fillStyle = i === 0 ? '#4b5663' : i === 1 ? '#556170' : '#5f6d7d';
        ctx.beginPath();
        ctx.moveTo(t.cx - t.wL, t.yBot);
        ctx.lineTo(t.cx - t.topL, t.yTop);
        ctx.lineTo(ridgeX, t.yTop + 2.4);
        ctx.lineTo(ridgeX, t.yBot + 2.4);
        ctx.closePath();
        ctx.fill();

        // Sunlit right slate cliff
        ctx.fillStyle = i === 0 ? '#74818e' : i === 1 ? '#83919e' : '#94a2ae';
        ctx.beginPath();
        ctx.moveTo(ridgeX, t.yTop + 2.4);
        ctx.lineTo(t.cx + t.topR, t.yTop - 1.2);
        ctx.lineTo(t.cx + t.wR, t.yBot);
        ctx.lineTo(ridgeX, t.yBot + 2.4);
        ctx.closePath();
        ctx.fill();

        // Crisp vertical geological fracture lines
        ctx.strokeStyle = 'rgba(28, 34, 42, 0.36)';
        ctx.lineWidth = 0.85;
        for (let k = -2; k <= 2; k++) {
          const fx = t.cx + k * (t.topL * 0.42);
          ctx.beginPath();
          ctx.moveTo(fx, t.yTop + 2);
          ctx.lineTo(fx + k * 1.1, t.yBot);
          ctx.stroke();
        }

        // Sunlit slanted stratum shelf top
        ctx.fillStyle = '#b4bec6';
        ctx.beginPath();
        ctx.moveTo(t.cx - t.topL, t.yTop);
        ctx.lineTo(t.cx - t.topL * 0.35, t.yTop - 3.6);
        ctx.lineTo(t.cx + t.topR * 0.55, t.yTop - 4.2);
        ctx.lineTo(t.cx + t.topR, t.yTop - 1.2);
        ctx.lineTo(ridgeX, t.yTop + 2.4);
        ctx.closePath();
        ctx.fill();

        // Sculpted windswept snow drift along each ledge shelf
        ctx.fillStyle = i === 2 ? '#f6faff' : '#dfeaf4';
        ctx.beginPath();
        ctx.moveTo(t.cx - t.topL * 0.85, t.yTop - 0.5);
        ctx.lineTo(t.cx - t.topL * 0.28, t.yTop - t.snowH);
        ctx.lineTo(t.cx + t.topR * 0.48, t.yTop - t.snowH * 1.08);
        ctx.lineTo(t.cx + t.topR * 0.9, t.yTop - 1.4);
        ctx.lineTo(ridgeX, t.yTop + 1.8);
        ctx.closePath();
        ctx.fill();
      }

      // Jagged summit crag crowning the right edge of the ridge
      drawFacetedPeak(
        ctx,
        x + 8 * sc,
        sy - h + 3,
        10.5 * sc,
        13 * sc,
        { ...alpineStyle, snowRatio: 0.52 },
        0.14,
        s + 5
      );
      if (!hasRoad) {
        drawBoulder(ctx, x - 24, sy + 8, 3.8);
        drawBoulder(ctx, x + 22, sy + 8, 3.3);
        drawPineTree(ctx, x - 14, sy + 11, 0.5, true);
      }
      break;
    }

    case 'pine_scree': {
      // Timberline granite crag with mossy lower shoulders, scree fan, and lush pine foothills
      const timberStyle: PeakStyle = {
        shadowRock: '#636869',
        deepShadowRock: '#4d5254',
        litRock: '#9a9486',
        ridgeHighlight: '#b7b09e',
        snowShadow: '#d8e3ec',
        snowLit: '#f6f9fb',
        snowRatio: 0.25,
        mossBase: 'rgba(104, 126, 78, 0.48)',
      };
      drawFacetedPeak(
        ctx,
        x - 17,
        y + 3 + passShiftY,
        18 * passScale,
        28 * hJitter * passScale,
        { ...timberStyle, snowRatio: 0.16 },
        -0.1,
        s + 6
      );
      drawFacetedPeak(
        ctx,
        x + 5,
        y + 5 + passShiftY,
        24 * passScale,
        39 * hJitter * passScale,
        timberStyle,
        0.08,
        s + 7
      );
      // Warm gravel scree fan spilling down the front-right flank
      ctx.fillStyle = 'rgba(148, 144, 132, 0.55)';
      ctx.beginPath();
      ctx.moveTo(x + 9, y - 5 + passShiftY);
      ctx.lineTo(x + 29, y + 9 + passShiftY);
      ctx.lineTo(x + 5, y + 13 + passShiftY);
      ctx.closePath();
      ctx.fill();

      drawBoulder(ctx, x + 17, y + 10 + passShiftY, 3.5);
      drawBoulder(ctx, x + 24, y + 12 + passShiftY, 2.5);

      if (!hasRoad) {
        // Lush alpine conifer skirt ringing the lower foothills
        drawPineTree(ctx, x - 25, y + 8, 0.64, true);
        drawPineTree(ctx, x - 15, y + 14, 0.68, true);
        drawPineTree(ctx, x - 3, y + 15, 0.6, true);
        drawPineTree(ctx, x + 11, y + 14, 0.62, true);
        drawPineTree(ctx, x + 24, y + 6, 0.58, true);
      } else {
        drawPineTree(ctx, x - 24, y - 1, 0.56, true);
        drawPineTree(ctx, x + 23, y, 0.54, true);
      }
      break;
    }

    case 'glacial_spires': {
      // High-alpine cluster of 3 sharp needles with gleaming glacial snowpack & icy couloir
      const glacialStyle: PeakStyle = {
        shadowRock: '#4c5c6e',
        deepShadowRock: '#3b4858',
        litRock: '#7a8c9e',
        ridgeHighlight: '#9eb0c0',
        snowShadow: '#bdd5e8',
        snowLit: '#f9fcff',
        snowRatio: 0.56,
      };
      // Back-left needle
      drawFacetedPeak(
        ctx,
        x - 18,
        y + 3 + passShiftY,
        16 * passScale,
        36 * hJitter * passScale,
        glacialStyle,
        -0.08,
        s + 8
      );
      // Back-right needle
      drawFacetedPeak(
        ctx,
        x + 17,
        y + 4 + passShiftY,
        16 * passScale,
        33 * hJitter * passScale,
        glacialStyle,
        0.1,
        s + 9
      );
      // Tallest central crystalline spire
      drawFacetedPeak(
        ctx,
        x,
        y + 6 + passShiftY,
        22 * passScale,
        47 * hJitter * passScale,
        { ...glacialStyle, snowRatio: 0.6 },
        0.04,
        s + 10
      );

      // Sculpted glacial icefall / snow couloir wedged between front rock buttresses
      ctx.fillStyle = '#c5dced';
      ctx.beginPath();
      ctx.moveTo(x - 11 * passScale, y + 4 + passShiftY);
      ctx.lineTo(x - 3 * passScale, y - 5 * passScale + passShiftY);
      ctx.lineTo(x + 6 * passScale, y - 3 * passScale + passShiftY);
      ctx.lineTo(x + 13 * passScale, y + 6 + passShiftY);
      ctx.lineTo(x + 3 * passScale, y + 11 + passShiftY);
      ctx.lineTo(x - 6 * passScale, y + 9 + passShiftY);
      ctx.closePath();
      ctx.fill();

      // Sunlit right glacier face
      ctx.fillStyle = '#f4f9ff';
      ctx.beginPath();
      ctx.moveTo(x - 2 * passScale, y - 4 * passScale + passShiftY);
      ctx.lineTo(x + 6 * passScale, y - 3 * passScale + passShiftY);
      ctx.lineTo(x + 13 * passScale, y + 6 + passShiftY);
      ctx.lineTo(x + 3 * passScale, y + 10 + passShiftY);
      ctx.closePath();
      ctx.fill();

      // Subtle icy-blue glacier crevasse lines
      ctx.strokeStyle = 'rgba(92, 134, 168, 0.45)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(x - 5 * passScale, y + 3 + passShiftY);
      ctx.lineTo(x + 3 * passScale, y + 5 + passShiftY);
      ctx.moveTo(x - 1 * passScale, y + 7 + passShiftY);
      ctx.lineTo(x + 7 * passScale, y + 8 + passShiftY);
      ctx.stroke();

      if (!hasRoad) {
        drawBoulder(ctx, x - 21, y + 11, 3.3);
        drawBoulder(ctx, x + 21, y + 11, 3.0);
      }
      break;
    }
  }

}

/**
 * Draws a clearly visible winding mountain pass / donkey footpath weaving
 * around and between the mountain peaks so players immediately see that
 * pack animals (or wide stone switchbacks) can traverse the mountain tile.
 */
function drawMountainPassOverlay(
  ctx: CanvasRenderingContext2D,
  tile: HexTile,
  x: number,
  y: number,
  tiles: Map<string, HexTile>
): void {
  const isCobble = tile.roadSurface === 'cobble';
  // Pass saddle hub matches sampleVehicleWorldPos via shared getRoadHub + getRoadCurveControl
  const hub = getRoadHub(tile);
  const passX = hub.x;
  const passY = hub.y;

  const drawPassStroke = (stroke: string, width: number, dash?: number[]) => {
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width * ROAD_WIDTH_SCALE;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (dash) ctx.setLineDash(dash.map((d) => d * ROAD_WIDTH_SCALE));

    for (let dir = 0; dir < 6; dir++) {
      if (!hasEdge(tile.roadMask, dir)) continue;
      const nCoord = hexNeighbor(tile, dir);
      const nTile = tiles.get(hexKey(nCoord));
      const edgeSelf = hexEdgeMidpoint(x, y, dir);
      let join: Point2D = edgeSelf;
      if (nTile) {
        const nCenter = hexToWorld(nTile.q, nTile.r, nTile.elevation);
        const edgeOther = hexEdgeMidpoint(nCenter.x, nCenter.y, (dir + 3) % 6);
        join = {
          x: (edgeSelf.x + edgeOther.x) * 0.5,
          y: (edgeSelf.y + edgeOther.y) * 0.5,
        };
      }
      const ctrl = getRoadCurveControl(tile, passX, passY, join, dir);
      ctx.beginPath();
      ctx.moveTo(passX, passY);
      ctx.quadraticCurveTo(ctrl.x, ctrl.y, join.x, join.y);
      ctx.stroke();
    }
    ctx.restore();
  };

  if (isCobble) {
    // Engineered stone-walled mountain causeway
    drawPassStroke('#3b4249', 11.5);
    drawPassStroke('#939da6', 8.2);
    drawPassStroke('#d0d8e0', 4.8, [4, 3.5]);
  } else {
    // Charming narrow sandy donkey trail weaving around the peaks
    drawPassStroke('#5b462e', 6.2);
    drawPassStroke('#d4ba8b', 3.6);
    drawPassStroke('#efe2c4', 1.6, [2.5, 4]);
  }

  // Smooth central pass hub so junctions look unified
  ctx.beginPath();
  ctx.arc(passX, passY, (isCobble ? 4.4 : 2.3) * ROAD_WIDTH_SCALE, 0, Math.PI * 2);
  ctx.fillStyle = isCobble ? '#939da6' : '#d4ba8b';
  ctx.fill();

  // Tiny wooden switchback stake / stone cairn beside the mountain pass
  const mx = passX + 6 * ART_SCALE;
  const my = passY - 2 * ART_SCALE;
  withArtScale(ctx, mx, my, () => drawPassMarker(ctx, mx, my, isCobble));
}

function drawPassMarker(ctx: CanvasRenderingContext2D, mx: number, my: number, isCobble: boolean): void {
  if (isCobble) {
    ctx.fillStyle = '#bcc5ce';
    ctx.fillRect(mx - 2, my - 2.5, 4, 3.5);
    ctx.strokeStyle = '#3f474f';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(mx - 2, my - 2.5, 4, 3.5);
  } else {
    ctx.strokeStyle = '#5c3c22';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(mx, my + 1);
    ctx.lineTo(mx, my - 4.5);
    ctx.stroke();
    ctx.fillStyle = '#e7d5a8';
    ctx.beginPath();
    ctx.arc(mx, my - 4.5, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMarshReeds(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  timeSec: number,
  seed: number
): void {
  const sway = Math.sin(timeSec * 1.6 + seed * 0.13) * 1.6;
  const clusters = [
    { ox: -18, oy: -4 },
    { ox: 16, oy: 6 },
    { ox: -4, oy: -12 },
    { ox: 4, oy: 12 },
  ];
  for (let c = 0; c < clusters.length; c++) {
    const cx = x + clusters[c].ox + (seededRand(seed, c + 80) - 0.5) * 6;
    const cy = y + clusters[c].oy + (seededRand(seed, c + 90) - 0.5) * 4;
    ctx.strokeStyle = '#486b3a';
    ctx.lineWidth = 1.15;
    ctx.lineCap = 'round';
    for (let b = -1; b <= 1; b++) {
      const h = 7 + ((c + b + 3) % 3) * 2.2;
      const tipX = cx + b * 2.6 + sway * (0.7 + b * 0.15);
      const tipY = cy - h;
      ctx.beginPath();
      ctx.moveTo(cx + b * 1.6, cy);
      ctx.quadraticCurveTo(cx + b * 2.0 + sway * 0.4, cy - h * 0.5, tipX, tipY);
      ctx.stroke();

      // Tiny brown cattail head on center stalk
      if (b === 0) {
        ctx.strokeStyle = '#5c3c24';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(tipX - sway * 0.12, tipY + 1.2);
        ctx.lineTo(tipX - sway * 0.25, tipY + 4.2);
        ctx.stroke();
        ctx.strokeStyle = '#486b3a';
        ctx.lineWidth = 1.15;
      }
    }
  }
}

function drawHouse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale = 1,
  roofColor = '#b94e38'
): void {
  const s = scale;
  // Shadow
  ctx.fillStyle = 'rgba(30, 38, 22, 0.32)';
  ctx.beginPath();
  ctx.ellipse(x + 4 * s, y + 4 * s, 14 * s, 6 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Walls (half-timbered cream plaster)
  ctx.fillStyle = '#e8dcc3';
  ctx.fillRect(x - 10 * s, y - 9 * s, 20 * s, 12 * s);
  ctx.fillStyle = '#cbbca0';
  ctx.fillRect(x - 10 * s, y - 9 * s, 7 * s, 12 * s);

  // Timber beams & door
  ctx.strokeStyle = '#593d28';
  ctx.lineWidth = 1.2 * s;
  ctx.strokeRect(x - 10 * s, y - 9 * s, 20 * s, 12 * s);
  ctx.fillStyle = '#613f26';
  ctx.fillRect(x - 2 * s, y - 3 * s, 4 * s, 6 * s);

  // Warm lit window
  ctx.fillStyle = '#ffd978';
  ctx.fillRect(x + 4 * s, y - 6 * s, 3 * s, 3 * s);

  // Pitched terracotta roof
  ctx.fillStyle = roofColor;
  ctx.beginPath();
  ctx.moveTo(x - 13 * s, y - 8 * s);
  ctx.lineTo(x, y - 19 * s);
  ctx.lineTo(x + 13 * s, y - 8 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#6e2a1d';
  ctx.lineWidth = 1 * s;
  ctx.stroke();
}

export function drawHexFeatureAndBuilding(
  ctx: CanvasRenderingContext2D,
  tile: HexTile,
  timeSec: number,
  cities: City[],
  tiles: Map<string, HexTile>,
  skipTerrainArt = false,
  skipBuildingArt = false,
): void {
  const center = hexToWorld(tile.q, tile.r, tile.elevation);
  const { x, y } = center;

  // Multi-variant Settlers-style mountain massifs
  if (tile.terrain === 'mountain' && !skipTerrainArt) {
    withArtScale(ctx, x, y, () => drawMountainMassif(ctx, tile, x, y));
    if (tile.roadMask !== 0) drawMountainPassOverlay(ctx, tile, x, y, tiles);
    return;
  }

  if (skipTerrainArt && (tile.building === 'none' || skipBuildingArt)) return;
  withArtScale(ctx, x, y, () => drawFeatureAndBuildingArt(ctx, tile, x, y, timeSec, cities, skipTerrainArt, skipBuildingArt));
}

function drawFeatureAndBuildingArt(
  ctx: CanvasRenderingContext2D,
  tile: HexTile,
  x: number,
  y: number,
  timeSec: number,
  cities: City[],
  skipTerrainArt = false,
  skipBuildingArt = false
): void {

  // Swaying marsh reeds & cattails
  if (!skipTerrainArt && tile.terrain === 'marsh' && tile.building === 'none') {
    drawMarshReeds(ctx, x, y, timeSec, tile.decorSeed);
  }

  // Forest trees with organic deterministic placement & mixed conifers / broadleaf
  if (!skipTerrainArt && tile.terrain === 'forest') {
    const baseSlots = [
      { ox: -22, oy: -7, s: 0.9 },
      { ox: 20, oy: -9, s: 0.86 },
      { ox: -17, oy: 12, s: 0.94 },
      { ox: 18, oy: 11, s: 0.9 },
      { ox: 1, oy: -16, s: 0.88 },
      { ox: -27, oy: 3, s: 0.78 },
    ];
    if (tile.building === 'none' && tile.roadMask === 0) {
      baseSlots.push({ ox: -4, oy: 3, s: 1.04 });
      baseSlots.push({ ox: 9, oy: -1, s: 0.86 });
    }
    // Sort back-to-front by Y so overlapping trees stack cleanly
    const trees = baseSlots
      .map((slot, i) => {
        const jx = (seededRand(tile.decorSeed, i + 100) - 0.5) * 6;
        const jy = (seededRand(tile.decorSeed, i + 120) - 0.5) * 4.5;
        const js = slot.s * (0.88 + seededRand(tile.decorSeed, i + 140) * 0.24);
        const broadleaf = seededRand(tile.decorSeed, i + 160) > 0.76;
        return { x: x + slot.ox + jx, y: y + slot.oy + jy, s: js, broadleaf };
      })
      .sort((a, b) => a.y - b.y);

    for (const t of trees) {
      if (t.broadleaf) {
        drawBroadleafTree(ctx, t.x, t.y, t.s);
      } else {
        drawPineTree(ctx, t.x, t.y, t.s);
      }
    }
  }

  // Buildings (legacy fallback only, when a native pixel sprite is available).
  if (skipBuildingArt) return;
  switch (tile.building) {
    case 'city_hall': {
      drawHouse(ctx, x, y + 2, 1.35, '#a83c2c');
      // Town hall tower + waving banner
      ctx.fillStyle = '#d9ccb2';
      ctx.fillRect(x - 5, y - 34, 10, 14);
      ctx.fillStyle = '#8f3023';
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 34);
      ctx.lineTo(x, y - 43);
      ctx.lineTo(x + 7, y - 34);
      ctx.closePath();
      ctx.fill();
      // Tiny animated pennant
      const wave = Math.sin(timeSec * 3.5) * 2;
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath();
      ctx.moveTo(x, y - 43);
      ctx.lineTo(x + 9, y - 41 + wave);
      ctx.lineTo(x, y - 38);
      ctx.closePath();
      ctx.fill();

      // City label pill
      const city = cities.find((c) => c.id === tile.cityId);
      if (city) {
        drawCityBanner(ctx, x, y + 24, city);
      }
      break;
    }

    case 'house': {
      drawHouse(ctx, x - 6, y + 2, 0.85, '#c2573d');
      drawHouse(ctx, x + 10, y + 6, 0.72, '#b04d35');
      break;
    }

    case 'workshop': {
      drawHouse(ctx, x, y + 3, 1.08, '#5a6d7e');
      // Chimney
      ctx.fillStyle = '#6c7278';
      ctx.fillRect(x + 7, y - 22, 4, 10);
      break;
    }

    case 'farm': {
      // Golden wheat field stripes
      ctx.fillStyle = '#d8b44c';
      ctx.beginPath();
      ctx.ellipse(x - 6, y + 5, 22, 11, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b58f32';
      ctx.lineWidth = 1.2;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(x - 22, y + 5 + i * 3.2);
        ctx.lineTo(x + 10, y + 3 + i * 3.2);
        ctx.stroke();
      }
      // Small timber barn
      drawHouse(ctx, x + 11, y - 5, 0.78, '#9e5332');
      drawResourceBadge(ctx, x, y - 25, 'Food', Math.floor(tile.stockpile.food), '#d9a441');
      break;
    }

    case 'lumber_camp': {
      drawHouse(ctx, x - 4, y - 2, 0.76, '#6e4a2b');
      // Stacked timber logs
      ctx.fillStyle = '#8f5d38';
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(x + 6, y + 2 + i * 3.5, 13, 2.8);
      }
      drawResourceBadge(ctx, x, y - 24, 'Wood', Math.floor(tile.stockpile.wood), '#8f5d38');
      break;
    }

    case 'quarry': {
      // Cut-stone terraced pit
      ctx.fillStyle = '#676e75';
      ctx.beginPath();
      ctx.ellipse(x, y + 4, 21, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9aa3ab';
      ctx.beginPath();
      ctx.ellipse(x - 2, y + 2, 15, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cut stone blocks
      ctx.fillStyle = '#cfd5db';
      ctx.fillRect(x - 10, y - 2, 7, 5);
      ctx.fillRect(x - 1, y - 4, 8, 5);
      ctx.fillRect(x + 6, y + 1, 7, 5);
      drawResourceBadge(ctx, x, y - 23, 'Stone', Math.floor(tile.stockpile.stone), '#7d8892');
      break;
    }

    case 'station': {
      // Timber loading depot with striped awning
      ctx.fillStyle = 'rgba(20, 26, 18, 0.3)';
      ctx.beginPath();
      ctx.ellipse(x + 2, y + 5, 15, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d4c3a3';
      ctx.fillRect(x - 11, y - 7, 22, 10);
      ctx.fillStyle = '#3c6e8f';
      ctx.beginPath();
      ctx.moveTo(x - 13, y - 7);
      ctx.lineTo(x + 13, y - 7);
      ctx.lineTo(x + 10, y - 14);
      ctx.lineTo(x - 10, y - 14);
      ctx.closePath();
      ctx.fill();
      // Cargo crates
      ctx.fillStyle = '#a67442';
      ctx.fillRect(x - 14, y - 1, 5, 5);
      ctx.fillRect(x + 10, y - 1, 5, 5);
      break;
    }
  }
}

/** Keep the existing live stockpile/population overlays, positioned outside
 * the actual pixel-art silhouette rather than the old vector dimensions. */
export function drawPixelBuildingLabels(ctx: CanvasRenderingContext2D, tile: HexTile, placement: BuildingPlacement, cities: City[]): void {
  const {x,y}=placement.position, [,top,,bottom]=placement.variant.bounds;
  const labelY=y+top-9;
  switch (placement.kind) {
    case 'farm': withArtScale(ctx,x,labelY,()=>drawResourceBadge(ctx,x,labelY,'Food',Math.floor(tile.stockpile.food),'#d9a441')); break;
    case 'lumber_camp': withArtScale(ctx,x,labelY,()=>drawResourceBadge(ctx,x,labelY,'Wood',Math.floor(tile.stockpile.wood),'#8f5d38')); break;
    case 'quarry': withArtScale(ctx,x,labelY,()=>drawResourceBadge(ctx,x,labelY,'Stone',Math.floor(tile.stockpile.stone),'#7d8892')); break;
    case 'city_hall': {
      const city=cities.find(c=>c.id===tile.cityId);
      if(city) {
        const bannerY=y+bottom+29;
        withArtScale(ctx,x,bannerY,()=>drawCityBanner(ctx,x,bannerY,city));
      }
      break;
    }
  }
}

function drawResourceBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  amount: number,
  color: string
): void {
  withUnscaledLabel(ctx, x, y, () => drawResourceBadgeUnscaled(ctx, x, y, label, amount, color), LABEL_SCALE);
}

function drawResourceBadgeUnscaled(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  amount: number,
  color: string
): void {
  const text = `${label}: ${amount}`;
  ctx.save();
  ctx.font = '600 10px system-ui, -apple-system, sans-serif';
  const w = ctx.measureText(text).width + 14;
  ctx.fillStyle = 'rgba(28, 25, 21, 0.8)';
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 9, w, 16, 8);
  ctx.fill();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x - w / 2 + 6, y - 1, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f6f1e6';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x - w / 2 + 11, y - 0.5);
  ctx.restore();
}

function drawCityBanner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  city: City
): void {
  withUnscaledLabel(ctx, x, y, () => drawCityBannerUnscaled(ctx, x, y, city), LABEL_SCALE);
}

function drawCityBannerUnscaled(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  city: City
): void {
  const title = `${city.name}  •  Pop ${Math.round(city.population)}`;
  ctx.save();
  ctx.font = '700 11px system-ui, -apple-system, sans-serif';
  const w = ctx.measureText(title).width + 16;
  ctx.fillStyle = 'rgba(34, 24, 18, 0.86)';
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 10, w, 20, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232, 198, 122, 0.65)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#f9eed5';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, x, y);
  ctx.restore();
}
