export interface HexCoord {
  q: number;
  r: number;
}

/**
 * Six canonical neighbor directions for pointy-top axial hexes.
 * 0: E, 1: NE, 2: NW, 3: W, 4: SW, 5: SE
 */
export const HEX_DIRECTIONS: readonly HexCoord[] = [
  { q: 1, r: 0 },   // 0: E
  { q: 1, r: -1 },  // 1: NE
  { q: 0, r: -1 },  // 2: NW
  { q: -1, r: 0 },  // 3: W
  { q: -1, r: 1 },  // 4: SW
  { q: 0, r: 1 },   // 5: SE
] as const;

export const DIRECTION_NAMES = ['E', 'NE', 'NW', 'W', 'SW', 'SE'] as const;

export function hexKey(coord: HexCoord): string {
  return `${coord.q},${coord.r}`;
}

export function parseHexKey(key: string): HexCoord {
  const [q, r] = key.split(',').map(Number);
  return { q, r };
}

export function hexEquals(a: HexCoord, b: HexCoord): boolean {
  return a.q === b.q && a.r === b.r;
}

export function hexNeighbor(coord: HexCoord, dir: number): HexCoord {
  const d = HEX_DIRECTIONS[((dir % 6) + 6) % 6];
  return { q: coord.q + d.q, r: coord.r + d.r };
}

export function oppositeDir(dir: number): number {
  return (dir + 3) % 6;
}

export function directionBetween(from: HexCoord, to: HexCoord): number {
  const dq = to.q - from.q;
  const dr = to.r - from.r;
  for (let i = 0; i < 6; i++) {
    if (HEX_DIRECTIONS[i].q === dq && HEX_DIRECTIONS[i].r === dr) {
      return i;
    }
  }
  return -1;
}

export function hexDistance(a: HexCoord, b: HexCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  const ds = -dq - dr;
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
}

export function hexNeighbors(coord: HexCoord): HexCoord[] {
  return HEX_DIRECTIONS.map((d) => ({ q: coord.q + d.q, r: coord.r + d.r }));
}

export function hasEdge(mask: number, dir: number): boolean {
  return (mask & (1 << dir)) !== 0;
}

export function addEdge(mask: number, dir: number): number {
  return mask | (1 << dir);
}

export function countEdges(mask: number): number {
  let count = 0;
  for (let i = 0; i < 6; i++) {
    if ((mask & (1 << i)) !== 0) count++;
  }
  return count;
}

export function listEdges(mask: number): number[] {
  const dirs: number[] = [];
  for (let i = 0; i < 6; i++) {
    if ((mask & (1 << i)) !== 0) dirs.push(i);
  }
  return dirs;
}

/** Iterate a complete axial disk in generated-map order (q, then r). */
export function* hexDisk(center:HexCoord,radius:number):Generator<HexCoord> {
  for(let dq=-radius;dq<=radius;dq++){
    for(let dr=Math.max(-radius,-dq-radius);dr<=Math.min(radius,-dq+radius);dr++){
      yield {q:center.q+dq,r:center.r+dr};
    }
  }
}
