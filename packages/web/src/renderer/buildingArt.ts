import { listEdges, type BuildingKind, type HexTile } from '@civtransport/sim';
import manifest from '../../../../artwork/00b/building_manifest.json';
import { hexEdgeMidpoint, hexToWorld, type Point2D } from './geometry.js';
import type { TileRenderPlan } from './tileSystem.js';

type OccupiedBuilding = Exclude<BuildingKind, 'none'|'wharf'>|'house_level2'|'warehouse';
function artKind(tile:HexTile):OccupiedBuilding {return tile.building==='house'&&tile.houseLevel===2?'house_level2':tile.building==='station'&&tile.warehouse?'warehouse':tile.building as OccupiedBuilding;}
type Rect = [number, number, number, number];
type Pixel = [number, number];
interface Variant { rect: Rect; bounds: Rect }
interface Definition { footprint: Pixel; variants: Variant[] }
interface BuildingCatalog {
  version: number; atlas: string; cell: Pixel; anchor: Pixel;
  kinds: Record<OccupiedBuilding, Definition>;
}
const catalog = manifest as unknown as BuildingCatalog;
const url = new URL('../../../../artwork/00b/atlases/buildings.png', import.meta.url).href;
export type BuildingAssetState = 'loading' | 'ready' | 'legacy' | 'error';

export interface BuildingPlacement {
  kind: OccupiedBuilding;
  variant: Variant;
  position: Point2D;
}

/** Stable across stockpile changes, road grades, redraws and save reloads. */
export function buildingVariant(kind: OccupiedBuilding, tile: Pick<HexTile, 'q'|'r'|'decorSeed'>): Variant {
  const variants = catalog.kinds[kind].variants;
  const index = tile.q * 3 + tile.r + tile.decorSeed;
  return variants[((index % variants.length) + variants.length) % variants.length];
}

function segmentDistance(p: Point2D, a: Point2D, b: Point2D, rx: number, ry: number): number {
  // Distance in an ellipse-normalised ground plane, not from the roof silhouette.
  const ax = (a.x-p.x)/rx, ay = (a.y-p.y)/ry;
  const bx = (b.x-p.x)/rx, by = (b.y-p.y)/ry;
  const dx = bx-ax, dy = by-ay;
  const t = Math.max(0, Math.min(1, -(ax*dx+ay*dy)/(dx*dx+dy*dy || 1)));
  return Math.hypot(ax+dx*t, ay+dy*t);
}

/** Choose a clear part of the tile, preferring the rear when clearance ties.
 * Existing road centerlines are read, never changed. Dense junctions may still
 * pass in front of or behind a projected roof; occupancy remains tile-based. */
export function buildingOffset(tile: HexTile, plan: TileRenderPlan): Point2D {
  if ((tile.building === 'none' || tile.building==='wharf') || tile.roadMask === 0) return { x: 0, y: 0 };
  const [rx, ry] = catalog.kinds[artKind(tile)].footprint;
  const x = 25-rx, y = 21-ry;
  const candidates = [
    {x:0,y:-y}, {x:x,y:-y*.85}, {x:-x,y:-y*.85},
    {x:x,y:0}, {x:-x,y:0}, {x:x,y:y*.85}, {x:-x,y:y*.85}, {x:0,y:y},
  ];
  const arms = listEdges(tile.roadMask).map(d => plan.arms[d] ?? [plan.hub, hexEdgeMidpoint(0,0,d)]);
  let best = candidates[0], bestScore = -Infinity;
  for (const p of candidates) {
    let score = Infinity;
    for (const arm of arms) for (let i=1; i<arm.length; i++) {
      score = Math.min(score, segmentDistance(p, arm[i-1], arm[i], rx+3, ry+3));
    }
    // Roofs reach towards the top of the screen; a small bias avoids unnecessary
    // shifts towards the front when two sites have comparable ground clearance.
    score -= (p.y+y)*.004;
    if (score > bestScore) { best=p; bestScore=score; }
  }
  return {x:Math.round(best.x),y:Math.round(best.y)};
}

export function buildingPlacement(tile: HexTile, plan: TileRenderPlan): BuildingPlacement | null {
  if (tile.building === 'none'||tile.building==='wharf') return null;
  const center=hexToWorld(tile.q,tile.r,tile.elevation), offset=buildingOffset(tile,plan);
  return {kind:artKind(tile),variant:buildingVariant(artKind(tile),tile),
    position:{x:center.x+offset.x,y:center.y+offset.y}};
}

export class BuildingAtlas {
  private image: HTMLImageElement | null = null;
  private placements = new WeakMap<HexTile,{plan:TileRenderPlan;key:string;placement:BuildingPlacement}>();
  public state: BuildingAssetState = 'loading';
  constructor(enabled: boolean) {
    if (!enabled) { this.state='legacy'; return; }
    const image = new Image();
    image.onload = () => { this.image=image; this.state='ready'; };
    image.onerror = () => { this.state='error'; console.warn('Building atlas unavailable; using legacy buildings'); };
    image.src = url;
  }
  public get ready(): boolean { return this.state === 'ready' && this.image !== null; }
  public placement(tile: HexTile, plan: TileRenderPlan): BuildingPlacement | null {
    if(tile.building==='none'||tile.building==='wharf') return null;
    const key=[artKind(tile),tile.q,tile.r,tile.elevation,tile.decorSeed,tile.roadMask].join(':');
    const cached=this.placements.get(tile);
    if(cached?.plan===plan && cached.key===key) return cached.placement;
    const placement=buildingPlacement(tile,plan)!;
    this.placements.set(tile,{plan,key,placement});
    return placement;
  }
  public draw(ctx: CanvasRenderingContext2D, placement: BuildingPlacement): void {
    if (!this.ready) return;
    const [sx,sy,w,h]=placement.variant.rect, [ax,ay]=catalog.anchor;
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(this.image!,sx,sy,w,h,placement.position.x-ax,placement.position.y-ay,w,h);
  }
}
