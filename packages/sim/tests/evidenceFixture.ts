import { GameSimulation, hexNeighbor, type HexTile } from '../src/index.js';

/** Fixed seed-42 real map; fail explicitly if a future worldgen change moves a case. */
export const ROAD_CASES = [
  { name: 'plains', q: -3, r: 2, terrain: 'plains', dirs: [0, 3], mask: 9 },
  { name: 'forest', q: -1, r: -2, terrain: 'forest', dirs: [0, 3], mask: 9 },
  { name: 'hills', q: -4, r: -3, terrain: 'hills', dirs: [0, 3], mask: 9 },
  { name: 'mountain', q: 4, r: -2, terrain: 'mountain', dirs: [0, 3], mask: 9 },
  { name: 'three-way', q: 0, r: 3, terrain: 'plains', dirs: [0, 2, 4], mask: 21 },
  { name: 'six-way', q: -5, r: 6, terrain: 'plains', dirs: [0, 1, 2, 3, 4, 5], mask: 63 },
] as const satisfies readonly { name: string; q: number; r: number; terrain: HexTile['terrain']; dirs: readonly number[]; mask: number }[];

export const MOUNTAIN_ROUTE = [[0,0],[1,0],[2,-1],[3,-2],[4,-2],[5,-2],[5,-1],[6,-1],[7,-1],[8,-1]]
  .map(([q,r]) => ({q,r}));

export function evidenceFixture() {
  const sim = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});
  sim.state.playerMoney = 100000; // Evidence-only budget; normal construction and purchases still charge.
  for (let i = 1; i < MOUNTAIN_ROUTE.length; i++) {
    const result = sim.connectHexes(MOUNTAIN_ROUTE[i-1], MOUNTAIN_ROUTE[i], false, 'trail');
    if (!result.ok) throw Error('Mountain route: ' + JSON.stringify(result));
  }
  for (const c of ROAD_CASES) {
    const tile = sim.getTile(c);
    if (!tile || tile.terrain !== c.terrain) throw Error('Changed terrain at ' + c.name);
    if (c.name !== 'mountain') {
      for (const d of c.dirs) {
        const result = sim.connectHexes(c, hexNeighbor(c,d), false, 'trail');
        if (!result.ok) throw Error(c.name + ': ' + JSON.stringify(result));
      }
    }
    if (tile.roadMask !== c.mask) throw Error('Changed mask at ' + c.name);
  }
  return sim;
}
