import { describe, expect, it } from 'vitest';
import { GameSimulation, hexKey, hexNeighbor, hasEdge, oppositeDir, directionBetween, type HexCoord } from '../src/index.js';

const route = [{ q: 3, r: -2 }, { q: 4, r: -2 }, { q: 5, r: -2 }];
const snapshot = (s: GameSimulation) => ({
  funds: s.state.playerMoney,
  metrics: { ...s.state.metrics },
  roads: Array.from(s.state.tiles, ([key, t]) => [key, t.roadMask, t.roadSurface, t.roadOwner]),
  projects: s.state.cities.map(c => c.activeProject),
  vehicles: JSON.stringify(s.state.vehicles),
});

describe('Prompt 02 atomic road route', () => {
  it('quotes sequential construction on copies, then commits exactly the quote and reciprocal masks', () => {
    const s = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'}), sequential = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});
    expect(s.getTile(route[1])?.terrain).toBe('mountain');
    const before = snapshot(s);
    const quote = s.previewRoadRoute(route, 'trail');
    expect(quote.valid && quote.ok).toBe(true);
    expect(quote.tiles.get(hexKey(route[1]))?.roadMask).toBe((1 << 0) | (1 << 3));
    expect(snapshot(s)).toEqual(before);
    const costs = route.slice(1).map((b, i) => sequential.connectHexes(route[i], b, false, 'trail'));
    expect(costs.every(c => c.ok)).toBe(true);
    expect(quote.cost).toBe(costs.reduce((sum, c) => sum + c.cost!, 0));
    expect(s.buildRoadRoute(route, 'trail', quote.cost)).toEqual({ ok: true, cost: quote.cost });
    expect(snapshot(s)).toEqual(snapshot(sequential));
    expect(s.state.playerMoney).toBe(before.funds - quote.cost);
    expect(s.state.metrics.totalInfrastructureSpent).toBe(before.metrics.totalInfrastructureSpent + quote.cost);
    for (let i = 1; i < route.length; i++) {
      const a = s.getTile(route[i-1])!, b = s.getTile(route[i])!, d = directionBetween(a, b);
      expect(hasEdge(a.roadMask, d) && hasEdge(b.roadMask, oppositeDir(d))).toBe(true);
    }
  });

  it('blocks unaffordable whole route, even if the first link is affordable', () => {
    const s = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});
    const first = s.previewRoadRoute(route.slice(0, 2), 'trail');
    s.state.playerMoney = first.cost;
    const before = snapshot(s);
    const quote = s.previewRoadRoute(route, 'trail');
    expect(quote.valid).toBe(true);
    expect(quote.ok).toBe(false);
    expect(quote.cost).toBeGreaterThan(first.cost);
    expect(s.buildRoadRoute(route, 'trail', quote.cost).ok).toBe(false);
    expect(snapshot(s)).toEqual(before);
  });

  it('does not charge for duplicate links in a draft or already connected roads', () => {
    const s = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});
    const base = s.previewRoadRoute(route, 'trail');
    const repeated = [...route, route[1], route[2], route[1], route[0]];
    expect(s.previewRoadRoute(repeated, 'trail').cost).toBe(base.cost);
    expect(s.buildRoadRoute(repeated, 'trail', base.cost).ok).toBe(true);
    const before = snapshot(s);
    expect(s.buildRoadRoute(route, 'trail', 0)).toEqual({ ok: true, cost: 0 });
    expect(snapshot(s)).toEqual(before);
  });

  it('rejects disconnected, out-of-bounds, cliff and incompatible accumulated mountain masks without partial roads', () => {
    const s = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'}), before = snapshot(s);
    const badPaths: HexCoord[][] = [
      [route[0], route[2]],
      [route[0], route[1], { q: 99, r: 99 }],
      [...route, route[1], hexNeighbor(route[1], 5)],
      [route[0], route[1], hexNeighbor(route[1], 2)],
    ];
    for (const path of badPaths) {
      expect(s.previewRoadRoute(path, 'trail').valid).toBe(false);
      expect(s.buildRoadRoute(path, 'trail', 0).ok).toBe(false);
      expect(snapshot(s)).toEqual(before);
    }
  });

  it('preserves public ownership and existing surface; re-quotes if city construction changes the price', () => {
    const s = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});
    const quote = s.previewRoadRoute(route, 'trail');
    expect(s.connectHexes(route[0], route[1], true, 'trail').ok).toBe(true);
    const before = snapshot(s);
    const next = s.previewRoadRoute(route, 'trail');
    expect(next.cost).toBeLessThan(quote.cost);
    expect(s.buildRoadRoute(route, 'trail', quote.cost).ok).toBe(false);
    expect(snapshot(s)).toEqual(before);
    expect(s.buildRoadRoute(route, 'trail', next.cost).ok).toBe(true);
    expect(s.getTile(route[0])?.roadOwner).toBe('public');
    expect(s.getTile(route[1])?.roadOwner).toBe('public');
    expect(s.getTile(route[1])?.roadSurface).toBe('trail');
    expect(s.getTile(route[2])?.roadOwner).toBe('player');
  });

  it('does not turn existing dirt into trail when extending a public road on plains', () => {
    const s = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});
    const b = [...s.state.tiles.values()].find(t => t.terrain === 'plains' && t.roadMask === 0 &&
      [0, 3].every(d => {
        const n = s.getTile(hexNeighbor(t, d));
        return n?.terrain === 'plains' && n.roadMask === 0;
      }))!;
    const a = hexNeighbor(b, 3), c = hexNeighbor(b, 0);
    expect(s.connectHexes(a, b, true, 'dirt').ok).toBe(true);
    const quote = s.previewRoadRoute([a,b,c], 'trail');
    expect(quote.ok).toBe(true);
    expect(s.buildRoadRoute([a,b,c], 'trail', quote.cost).ok).toBe(true);
    expect(s.getTile(b)?.roadSurface).toBe('dirt');
    expect(s.getTile(b)?.roadOwner).toBe('public');
    expect(s.getTile(c)?.roadSurface).toBe('trail');
    expect(s.getTile(c)?.roadOwner).toBe('player');
  });

  it('does not bypass locked cobblestone tech or new-tile terrain restriction', () => {
    const s = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'}), before = snapshot(s);
    expect(s.previewRoadRoute(route, 'cobble').valid).toBe(false);
    expect(s.buildRoadRoute(route, 'cobble', 0).ok).toBe(false);
    expect(s.previewRoadRoute(route, 'dirt').valid).toBe(false);
    expect(s.buildRoadRoute(route, 'dirt', 0).ok).toBe(false);
    expect(snapshot(s)).toEqual(before);
  });

  it('builds automatic bridge surfaces with the same cost as single-edge construction', () => {
    const s = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'}), sequential = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});
    const river = [...s.state.tiles.values()].find(t => t.terrain === 'river' && t.roadMask === 0 &&
      [0, 1, 2, 3, 4, 5].some(d => {
        const n = s.getTile(hexNeighbor(t, d));
        return n?.terrain === 'plains' && n.roadMask === 0;
      }))!;
    const n = [0, 1, 2, 3, 4, 5].map(d => s.getTile(hexNeighbor(river, d))).find(t => t?.terrain === 'plains' && t.roadMask === 0)!;
    const chain = [n, river];
    const quote = s.previewRoadRoute(chain, 'trail');
    expect(quote.ok).toBe(true);
    expect(quote.tiles.get(hexKey(river))?.roadSurface).toBe('bridge');
    expect(s.buildRoadRoute(chain, 'trail', quote.cost).ok).toBe(true);
    expect(sequential.connectHexes(n, river, false, 'trail').ok).toBe(true);
    expect(snapshot(s)).toEqual(snapshot(sequential));
  });
});
