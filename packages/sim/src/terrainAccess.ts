import { addEdge, DIRECTION_NAMES, listEdges } from './hex.js';
import { MOUNTAIN_TOPOLOGY } from './mountainTopology.generated.js';
import type { HexTile } from './types.js';

type TerrainPosition = Pick<HexTile, 'q' | 'r' | 'terrain' | 'water'>;
type RoadTile = TerrainPosition & Pick<HexTile, 'roadMask'>;
export type MountainTopology = (typeof MOUNTAIN_TOPOLOGY)[number];
export { MOUNTAIN_TOPOLOGY };

/** The atlas and simulation use exactly this immutable, coordinate-stable variant. */
export function mountainTopology(tile: TerrainPosition): MountainTopology | undefined {
  if (tile.terrain !== 'mountain') return undefined;
  const length = MOUNTAIN_TOPOLOGY.length;
  return MOUNTAIN_TOPOLOGY[((tile.q - tile.r) % length + length) % length];
}

/**
 * A mountain can have an unbuilt pass, one authored access port, or one
 * complete authored two-port route. Shared access ports do NOT imply that
 * their union is a valid junction. Other terrain supports all six ports.
 */
export function isRoadMaskAllowed(tile: TerrainPosition, mask: number): boolean {
  if (!Number.isInteger(mask) || mask < 0 || mask > 63) return false;
  if(tile.water){
    const water=tile.water;
    if(water.kind==='lake'||water.kind==='sea')return mask===0;
    if(mask&water.mask)return false;
    if(water.kind==='river'&&mask){
      const ports=listEdges(water.mask), roads=listEdges(mask);
      // Only a two-arm channel has two unambiguous bank sectors.
      if(ports.length!==2 || roads.length>2)return false;
      const bank=(d:number)=>d>ports[0]&&d<ports[1]?0:1;
      if(roads.length===1)return [0,1,2,3,4,5].some(d=>d!==roads[0]&&!(water.mask&(1<<d))&&bank(d)!==bank(roads[0]));
      return bank(roads[0])!==bank(roads[1]);
    }
  }
  const topology = mountainTopology(tile);
  if (!topology || mask === 0) return true;
  return topology.access.some(d => mask === (1 << d)) ||
    topology.pairs.some(([a,b]) => mask === ((1 << a) | (1 << b)));
}

export function canAddRoadEdge(tile: RoadTile, direction: number): boolean {
  return Number.isInteger(direction) && direction >= 0 && direction < 6 &&
    isRoadMaskAllowed(tile, addEdge(tile.roadMask, direction));
}

export function mountainConnectionReason(tile: RoadTile, direction: number): string | undefined {
  if(tile.water&&!canAddRoadEdge(tile,direction))return 'Blocked: road must stay on dry land or cross between opposite river banks';
  const topology = mountainTopology(tile);
  if (!topology || canAddRoadEdge(tile, direction)) return undefined;
  if (!(topology.access as readonly number[]).includes(direction))
    return `Blocked: cliff on ${DIRECTION_NAMES[direction]} edge`;
  return 'Blocked: no mountain pass for that connection';
}

/** A one-bank arm may be quoted in a draft, but never purchased or traversed. */
export function isRoadMaskComplete(tile: TerrainPosition,mask:number):boolean {
  return isRoadMaskAllowed(tile,mask)&&(!mask||tile.water?.kind!=='river'||listEdges(mask).length===2);
}
