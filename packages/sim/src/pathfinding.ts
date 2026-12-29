import {
  hasEdge,
  directionBetween,
  hexDistance,
  hexEquals,
  hexKey,
  hexNeighbor,
  oppositeDir,
  type HexCoord,
} from './hex.js';
import { ROAD_DEFS, TERRAIN_DEFS, VEHICLE_DEFS } from './config.js';
import { isRoadMaskComplete } from './terrainAccess.js';
import type { HexTile, PlayerTechId, VehicleKind } from './types.js';

export function canVehicleEnterTile(
  tile: HexTile,
  vehicleKind: VehicleKind
): boolean {
  if(vehicleKind==='barge'||vehicleKind==='sailboat')return false;
  if (!isRoadMaskComplete(tile, tile.roadMask)) return false;
  const vDef = VEHICLE_DEFS[vehicleKind];
  const tDef = TERRAIN_DEFS[tile.terrain];
  if (tile.roadMask === 0 && tile.building === 'none') {
    return false;
  }
  if(tile.roadSurface==='bridge'){
    if(tile.bridgeGrade==='foot'&&(vDef.needsWideRoadOnRough||vDef.requiresCobblestone))return false;
    if(tile.bridgeGrade==='reinforced')return true;
  }
  if (vDef.requiresCobblestone && tile.roadSurface !== 'cobble') {
    return false;
  }
  if (vDef.needsWideRoadOnRough) {
    if (tile.roadSurface === 'trail') {
      return false;
    }
    if (!tDef.cartAllowedOnDirt && tile.roadSurface !== 'cobble') {
      return false;
    }
  }
  return true;
}

export function edgeTraversalCost(
  fromTile: HexTile,
  toTile: HexTile,
  vehicleKind: VehicleKind,
  playerTechs: PlayerTechId[]
): number {
  const tDef = TERRAIN_DEFS[toTile.terrain];
  const vDef = VEHICLE_DEFS[vehicleKind];
  let cost = tDef.moveCost;

  const speedMod = vDef.terrainSpeedMod[toTile.terrain] ?? 1.0;
  cost = cost / speedMod;

  if (toTile.roadSurface !== 'none') {
    const rDef = ROAD_DEFS[toTile.roadSurface];
    let surfaceSpeed = rDef.speedMultiplier;
    if (toTile.roadSurface === 'bridge' && playerTechs.includes('timber_bridges')) {
      surfaceSpeed *= 1.2;
    }
    cost = cost / surfaceSpeed;
  }

  // Slight hill climb penalty when going up elevation
  if (toTile.elevation > fromTile.elevation) {
    cost *= 1.15;
  }

  const direction=directionBetween(fromTile,toTile);
  const integrity=fromTile.roadIntegrity?.[direction]??toTile.roadIntegrity?.[oppositeDir(direction)]??100;
  return cost/Math.max(.25,integrity/100);
}

export interface RouteResult {
  path: HexCoord[];
  cost: number;
}

/**
 * A* pathfinding over the 6-bit hex road connectivity graph.
 */
export function findRoadRoute(
  tiles: Map<string, HexTile>,
  origin: HexCoord,
  destination: HexCoord,
  vehicleKind: VehicleKind,
  playerTechs: PlayerTechId[],
  known: (coord: HexCoord) => boolean = () => true
): RouteResult | null {
  if (!known(origin) || !known(destination)) return null;
  if (hexEquals(origin, destination)) {
    const tile = tiles.get(hexKey(origin));
    if (!tile || !canVehicleEnterTile(tile, vehicleKind)) return null;
    return { path: [{ ...origin }], cost: 0 };
  }

  const startKey = hexKey(origin);
  const goalKey = hexKey(destination);
  const startTile = tiles.get(startKey);
  const goalTile = tiles.get(goalKey);
  if (!startTile || !goalTile) return null;
  if (!canVehicleEnterTile(startTile, vehicleKind) || !canVehicleEnterTile(goalTile, vehicleKind)) {
    return null;
  }

  const openSet = new Set<string>([startKey]);
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>([[startKey, 0]]);
  // Admissible lower-bound factor: min edge cost is Pack Horse on cobbled plains (1.0 / 1.1 * 0.72 ≈ 0.6545)
  const MIN_EDGE_COST = 0.6;
  const fScore = new Map<string, number>([[startKey, hexDistance(origin, destination) * MIN_EDGE_COST]]);

  while (openSet.size > 0) {
    let currentKey = '';
    let bestF = Infinity;
    for (const k of openSet) {
      const f = fScore.get(k) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        currentKey = k;
      }
    }

    if (currentKey === goalKey) {
      const path: HexCoord[] = [];
      let curr: string | undefined = currentKey;
      while (curr) {
        const t = tiles.get(curr)!;
        path.push({ q: t.q, r: t.r });
        curr = cameFrom.get(curr);
      }
      path.reverse();
      return { path, cost: gScore.get(goalKey) ?? 0 };
    }

    openSet.delete(currentKey);
    const currentTile = tiles.get(currentKey)!;

    for (let dir = 0; dir < 6; dir++) {
      if (!hasEdge(currentTile.roadMask, dir)) continue;
      const nextCoord = hexNeighbor(currentTile, dir);
      const nextKey = hexKey(nextCoord);
      const nextTile = tiles.get(nextKey);
      if (!nextTile || !known(nextCoord)) continue;
      if (!hasEdge(nextTile.roadMask, oppositeDir(dir))) continue;
      if (!canVehicleEnterTile(nextTile, vehicleKind)) continue;
      if(currentTile.water?.kind==='river'&&nextTile.water?.kind==='river')continue;

      const tentativeG =
        (gScore.get(currentKey) ?? Infinity) +
        edgeTraversalCost(currentTile, nextTile, vehicleKind, playerTechs);

      if (tentativeG < (gScore.get(nextKey) ?? Infinity)) {
        cameFrom.set(nextKey, currentKey);
        gScore.set(nextKey, tentativeG);
        fScore.set(nextKey, tentativeG + hexDistance(nextCoord, destination) * MIN_EDGE_COST);
        openSet.add(nextKey);
      }
    }
  }

  return null;
}
