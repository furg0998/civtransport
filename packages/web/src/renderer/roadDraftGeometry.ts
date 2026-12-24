import {
  directionBetween, hasEdge, hexKey, oppositeDir,
  type HexCoord, type HexTile, type RoadRoutePreview,
} from '@civtransport/sim';
import { type Point2D } from './geometry.js';
import { TileSystem } from './tileSystem.js';

export interface DraftLink {
  points: Point2D[];
  ports: Point2D[];
  ownership: 'new' | 'public' | 'existing';
}

/** All segments are resolved against the SAME final masks (including the
 * hovered extension), so intermediate bends and junctions match construction. */
export function roadDraftGeometry(
  art: TileSystem, live: Map<string, HexTile>, path: readonly HexCoord[], quote: RoadRoutePreview,
): DraftLink[] {
  if (!quote.valid) return [];
  const projected = new Map(live);
  for (const [key, tile] of quote.tiles) projected.set(key, tile);
  const links: DraftLink[] = [];
  for (let i = 1; i < path.length; i++) {
    const ka = hexKey(path[i - 1]), kb = hexKey(path[i]);
    const a = projected.get(ka)!, b = projected.get(kb)!;
    const d = directionBetween(a, b);
    const la = live.get(ka)!, lb = live.get(kb)!;
    const existing = hasEdge(la.roadMask, d) && hasEdge(lb.roadMask, oppositeDir(d));
    links.push({
      points: art.edgePath(a, b, d, projected),
      ports: [art.edgePort(a, d), art.edgePort(b, oppositeDir(d))],
      ownership: existing ? (la.roadOwner === 'public' && lb.roadOwner === 'public' ? 'public' : 'existing') : 'new',
    });
  }
  return links;
}
