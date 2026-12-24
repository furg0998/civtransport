import { addEdge, DIRECTION_NAMES } from './hex.js';
import { MOUNTAIN_TOPOLOGY } from './mountainTopology.generated.js';
import type { HexTile } from './types.js';

type TerrainPosition = Pick<HexTile, 'q' | 'r' | 'terrain'>;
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
  const topology = mountainTopology(tile);
  if (!topology || canAddRoadEdge(tile, direction)) return undefined;
  if (!(topology.access as readonly number[]).includes(direction))
    return `Blocked: cliff on ${DIRECTION_NAMES[direction]} edge`;
  return 'Blocked: no mountain pass for that connection';
}
