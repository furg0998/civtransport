import { describe, expect, it } from 'vitest';
import { hasEdge, hexNeighbor, oppositeDir } from '../src/index.js';
import { evidenceFixture, ROAD_CASES } from './evidenceFixture.js';

describe('Prompt 06 fixed visual evidence map', () => {
  it('reproduces all six real terrain/mask cases and reciprocal connections', () => {
    const a = evidenceFixture(), b = evidenceFixture();
    expect(a.state.tiles).toEqual(b.state.tiles);
    expect(a.state.playerMoney).toBe(b.state.playerMoney);
    for (const c of ROAD_CASES) {
      const tile = a.getTile(c)!;
      expect(tile.terrain).toBe(c.terrain);
      expect(tile.roadMask).toBe(c.mask);
      for (const d of c.dirs) {
        expect(hasEdge(a.getTile(hexNeighbor(c,d))!.roadMask, oppositeDir(d))).toBe(true);
      }
    }
  });
});
