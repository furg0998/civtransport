import type { HexTile } from '@civtransport/sim';
import { hexToWorld } from './geometry.js';
import type { TileSystem } from './tileSystem.js';

export const CACHE_MAX_ZOOM = 0.85;
const MAX_DIMENSION = 4096;
const MAX_PIXELS = 6_000_000;
const PAD = 96;

/** Only static terrain/road inputs. Building animation, stockpile, time,
 * vehicles, selection and camera changes must not invalidate this layer. */
export function terrainCacheKey(tiles: readonly HexTile[]): string {
  return tiles.map(t => [t.q,t.r,t.terrain,t.elevation,t.decorSeed,t.roadMask,t.roadSurface,t.water?.kind,t.water?.mask,t.water?.downstream,t.water?.freshwater].join(':')).join('|');
}

export interface TerrainBounds { left:number; top:number; width:number; height:number }
export function terrainCacheBounds(tiles: readonly HexTile[]): TerrainBounds | null {
  if (!tiles.length) return null;
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for (const tile of tiles) {
    const p=hexToWorld(tile.q,tile.r,tile.elevation);
    minX=Math.min(minX,p.x);minY=Math.min(minY,p.y);
    maxX=Math.max(maxX,p.x);maxY=Math.max(maxY,p.y);
  }
  const left=Math.floor(minX-PAD),top=Math.floor(minY-PAD);
  const width=Math.ceil(maxX+PAD)-left,height=Math.ceil(maxY+PAD)-top;
  if (width>MAX_DIMENSION || height>MAX_DIMENSION || width*height>MAX_PIXELS) return null;
  return {left,top,width,height};
}

/**
 * Bounded, native-resolution static terrain canvas. It is reused across
 * camera pans/overview zooms and rebuilt only when world geometry/art changes.
 * The entire layer is painted in global painter order: no tile/chunk clipping
 * of overlapping peaks. Oversized maps and legacy/fallback tiles use the
 * existing viewport-culled direct renderer. No dynamic UI/vehicle cache.
 */
export class TerrainLayerCache {
  private layer: HTMLCanvasElement | null = null;
  private bounds: TerrainBounds | null = null;
  private key: string | null = null;
  constructor(private readonly enabled = true) {}

  invalidate(): void {
    this.key=null;this.layer=null;this.bounds=null;
  }

  draw(
    target: CanvasRenderingContext2D,
    zoom: number,
    tiles: readonly HexTile[],
    tileMap: Map<string,HexTile>,
    art: TileSystem,
  ): 'off'|'hit'|'rebuild'|'oversize' {
    if (!this.enabled || !art.ready || zoom>CACHE_MAX_ZOOM) return 'off';
    const bounds=terrainCacheBounds(tiles);
    if (!bounds) return 'oversize';
    const key=terrainCacheKey(tiles);
    // Cache only terrain currently covered by the static atlas. Legacy river
    // and marsh animation and malformed input still render normally.
    let status: 'hit'|'rebuild'='hit';
    if (!this.layer || this.key!==key) {
      const plans=tiles.map(tile=>art.plan(tile,tileMap));
      if (plans.some(p=>!p.template)) {
        this.invalidate();
        return 'off';
      }
      const layer=this.layer ?? document.createElement('canvas');
      layer.width=bounds.width;layer.height=bounds.height;
      const ctx=layer.getContext('2d');
      if (!ctx) return 'off';
      ctx.imageSmoothingEnabled=false;
      ctx.translate(-bounds.left,-bounds.top);
      for(let i=0;i<tiles.length;i++){
        art.drawGround(ctx,tiles[i],tileMap);
        art.drawTile(ctx,tiles[i],plans[i]);
      }
      for(let i=0;i<tiles.length;i++)art.drawSeams(ctx,tiles[i],plans[i],tileMap);
      this.layer=layer;this.bounds=bounds;this.key=key;status='rebuild';
    }
    target.imageSmoothingEnabled=false;
    target.drawImage(this.layer,this.bounds!.left,this.bounds!.top);
    return status;
  }
}
