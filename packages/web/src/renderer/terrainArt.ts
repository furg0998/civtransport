import {
  hasEdge,
  hexKey,
  hexNeighbor,
  type City,
  type HexTile,
  type TerrainType,
} from '@civtransport/sim';
import {
  ELEVATION_PX,
  getRoadCurveControl,
  hexCorners,
  hexEdgeMidpoint,
  hexToWorld,
  type Point2D,
} from './geometry.js';

interface TerrainPalette {
  top: string;
  bottom: string;
  skirt: string;
  stroke: string;
}

const PALETTES: Record<TerrainType, TerrainPalette> = {
  plains: {
    top: '#91be68',
    bottom: '#76a44e',
    skirt: '#58783c',
    stroke: 'rgba(65, 92, 42, 0.22)',
  },
  forest: {
    top: '#75a356',
    bottom: '#5c8a41',
    skirt: '#446830',
    stroke: 'rgba(46, 72, 32, 0.24)',
  },
  hills: {
    top: '#a8b06c',
    bottom: '#8a9252',
    skirt: '#696c3f',
    stroke: 'rgba(84, 86, 48, 0.28)',
  },
  mountain: {
    top: '#8a9096',
    bottom: '#6d747a',
    skirt: '#51575e',
    stroke: 'rgba(54, 60, 66, 0.34)',
  },
  marsh: {
    top: '#6b8563',
    bottom: '#526b4f',
    skirt: '#3d523c',
    stroke: 'rgba(44, 64, 46, 0.28)',
  },
  river: {
    top: '#5ca4c7',
    bottom: '#4185aa',
    skirt: '#2e6585',
    stroke: 'rgba(35, 86, 115, 0.3)',
  },
};

function seededRand(seed: number, idx: number): number {
  const x = Math.sin(seed * 12.9898 + idx * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function drawHexBase(
  ctx: CanvasRenderingContext2D,
  tile: HexTile,
  timeSec: number
): void {
  const center = hexToWorld(tile.q, tile.r, tile.elevation);
  const corners = hexCorners(center.x, center.y);
  const pal = PALETTES[tile.terrain];

  // 2.5D Elevation skirt on lower 3 edges (c1 -> c2 -> c3 -> c4)
  const skirtDepth = Math.max(6, tile.elevation * ELEVATION_PX + 7);
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  ctx.lineTo(corners[1].x, corners[1].y);
  ctx.lineTo(corners[2].x, corners[2].y);
  ctx.lineTo(corners[3].x, corners[3].y);
  ctx.lineTo(corners[3].x, corners[3].y + skirtDepth);
  ctx.lineTo(corners[2].x, corners[2].y + skirtDepth);
  ctx.lineTo(corners[1].x, corners[1].y + skirtDepth);
  ctx.lineTo(corners[0].x, corners[0].y + skirtDepth);
  ctx.closePath();
  ctx.fillStyle = pal.skirt;
  ctx.fill();

  // Top hex face with warm directional sunlight gradient
  const grad = ctx.createLinearGradient(
    center.x - 30,
    center.y - 35,
    center.x + 30,
    center.y + 35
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

  // Subtle terrain surface details
  if (tile.terrain === 'plains' && tile.building === 'none') {
    ctx.fillStyle = 'rgba(255, 246, 196, 0.25)';
    for (let i = 0; i < 4; i++) {
      const ox = (seededRand(tile.decorSeed, i) - 0.5) * 44;
      const oy = (seededRand(tile.decorSeed, i + 10) - 0.5) * 28;
      ctx.beginPath();
      ctx.arc(center.x + ox, center.y + oy, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tile.terrain === 'river') {
    // Gentle animated water shimmer
    ctx.strokeStyle = 'rgba(220, 245, 255, 0.35)';
    ctx.lineWidth = 1.4;
    const waveOffset = Math.sin(timeSec * 1.8 + tile.q + tile.r) * 4;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(center.x - 14 + waveOffset * 0.5, center.y + i * 9);
      ctx.quadraticCurveTo(
        center.x + waveOffset,
        center.y + i * 9 - 2.5,
        center.x + 14 + waveOffset * 0.5,
        center.y + i * 9
      );
      ctx.stroke();
    }
  } else if (tile.terrain === 'marsh') {
    // Dark peat pools & reeds
    ctx.fillStyle = 'rgba(42, 68, 56, 0.45)';
    ctx.beginPath();
    ctx.ellipse(center.x - 8, center.y + 4, 13, 6, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(center.x + 11, center.y - 5, 9, 4.5, 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (tile.terrain === 'hills') {
    // Rounded sunlit rolling hillock
    ctx.fillStyle = 'rgba(130, 140, 74, 0.55)';
    ctx.beginPath();
    ctx.ellipse(center.x - 4, center.y + 2, 22, 11, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(186, 196, 122, 0.35)';
    ctx.beginPath();
    ctx.ellipse(center.x + 8, center.y - 2, 14, 7, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }
}

export function drawHexRoads(
  ctx: CanvasRenderingContext2D,
  tile: HexTile,
  tiles: Map<string, HexTile>
): void {
  if (tile.roadMask === 0) return;
  const center = hexToWorld(tile.q, tile.r, tile.elevation);

  const isCobble = tile.roadSurface === 'cobble';
  const isBridge = tile.roadSurface === 'bridge';

  const drawPass = (stroke: string, width: number, dashed = false) => {
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (dashed) ctx.setLineDash([4, 4]);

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
    drawPass('#6e4a29', 7, true);
  } else if (isCobble) {
    drawPass('#494e54', 11.5);
    drawPass('#a3abb2', 8);
    drawPass('#cfd6dc', 5, true);
  } else {
    // Classic Settlers warm sandy dirt track
    drawPass('#755939', 10.5);
    drawPass('#c9ab7a', 7);
    drawPass('#dfd0a8', 2.4);
  }

  // Smooth central hub dot so junctions look unified
  ctx.beginPath();
  ctx.arc(center.x, center.y, isCobble ? 4.2 : 3.6, 0, Math.PI * 2);
  ctx.fillStyle = isBridge ? '#9c7046' : isCobble ? '#a3abb2' : '#c9ab7a';
  ctx.fill();
}

function drawPineTree(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1): void {
  // Ground shadow
  ctx.fillStyle = 'rgba(28, 46, 22, 0.32)';
  ctx.beginPath();
  ctx.ellipse(x + 3 * scale, y + 2 * scale, 6 * scale, 3 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Trunk
  ctx.fillStyle = '#5c3d24';
  ctx.fillRect(x - 1.3 * scale, y - 4 * scale, 2.6 * scale, 5 * scale);

  // Layered pine canopy
  ctx.fillStyle = '#2d5c2c';
  ctx.beginPath();
  ctx.moveTo(x, y - 18 * scale);
  ctx.lineTo(x + 7 * scale, y - 3 * scale);
  ctx.lineTo(x - 7 * scale, y - 3 * scale);
  ctx.closePath();
  ctx.fill();

  // Sunlit right highlight
  ctx.fillStyle = '#3f7a38';
  ctx.beginPath();
  ctx.moveTo(x, y - 18 * scale);
  ctx.lineTo(x + 6.5 * scale, y - 4 * scale);
  ctx.lineTo(x, y - 5 * scale);
  ctx.closePath();
  ctx.fill();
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
  cities: City[]
): void {
  const center = hexToWorld(tile.q, tile.r, tile.elevation);
  const { x, y } = center;

  // Snow-capped mountain peaks
  if (tile.terrain === 'mountain') {
    const drawPeak = (px: number, py: number, w: number, h: number) => {
      // Shaded left slope
      ctx.fillStyle = '#616a73';
      ctx.beginPath();
      ctx.moveTo(px, py - h);
      ctx.lineTo(px - w, py);
      ctx.lineTo(px, py + 3);
      ctx.closePath();
      ctx.fill();
      // Sunlit right slope
      ctx.fillStyle = '#828d96';
      ctx.beginPath();
      ctx.moveTo(px, py - h);
      ctx.lineTo(px + w, py);
      ctx.lineTo(px, py + 3);
      ctx.closePath();
      ctx.fill();
      // Year-round snow cap
      ctx.fillStyle = '#f2f6fa';
      ctx.beginPath();
      ctx.moveTo(px, py - h);
      ctx.lineTo(px + w * 0.42, py - h * 0.56);
      ctx.lineTo(px + w * 0.1, py - h * 0.64);
      ctx.lineTo(px - w * 0.12, py - h * 0.52);
      ctx.lineTo(px - w * 0.4, py - h * 0.58);
      ctx.closePath();
      ctx.fill();
    };
    drawPeak(x - 14, y - 2, 16, 26);
    drawPeak(x + 12, y + 3, 15, 22);
    drawPeak(x + 1, y - 1, 18, 33);
    return;
  }

  // Forest trees (skip center if road or building occupies center)
  if (tile.terrain === 'forest') {
    const treeOffsets = [
      { ox: -22, oy: -6, s: 0.9 },
      { ox: 20, oy: -8, s: 0.85 },
      { ox: -16, oy: 12, s: 0.95 },
      { ox: 18, oy: 11, s: 0.9 },
      { ox: 0, oy: -16, s: 0.88 },
    ];
    if (tile.building === 'none' && tile.roadMask === 0) {
      treeOffsets.push({ ox: -3, oy: 3, s: 1.05 });
    }
    for (const t of treeOffsets) {
      drawPineTree(ctx, x + t.ox, y + t.oy, t.s);
    }
  }

  // Buildings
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

function drawResourceBadge(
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
