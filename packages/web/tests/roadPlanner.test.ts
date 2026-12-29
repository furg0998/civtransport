import { describe, expect, it } from 'vitest';
import { GameSimulation, directionBetween, hexKey, type HexCoord } from '@civtransport/sim';
import { RoadPlanner } from '../src/ui/roadPlanner.js';
import { roadDraftGeometry } from '../src/renderer/roadDraftGeometry.js';
import { TileSystem } from '../src/renderer/tileSystem.js';

const route = [{ q: 3, r: -2 }, { q: 4, r: -2 }, { q: 5, r: -2 }];
const roads = (s: GameSimulation) => [...s.state.tiles.values()].map(t => [t.roadMask, t.roadSurface, t.roadOwner]);
const setup = () => {
  const sim = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'}), planner = new RoadPlanner(sim);
  planner.setSurface('trail');
  planner.start(route[0]);
  return { sim, planner };
};

describe('Prompt 02 road planning interactions', () => {
  it('click, hover, append, undo and cancel never mutate the simulation', () => {
    const { sim, planner } = setup();
    const before = roads(sim), money = sim.state.playerMoney;
    expect(planner.candidate(route[1])?.ok).toBe(true);
    expect(planner.append(route[1]).ok).toBe(true);
    const candidate = planner.candidate(route[2])!;
    expect(candidate.tiles.get(hexKey(route[1]))?.roadMask).toBe(9);
    expect(planner.append(route[2]).ok).toBe(true);
    expect(planner.path).toEqual(route);
    planner.undo();
    expect(planner.path).toEqual(route.slice(0, 2));
    expect(planner.append(route[2]).ok).toBe(true);
    planner.cancel();
    expect(planner.anchor).toBeNull();
    expect(roads(sim)).toEqual(before);
    expect(sim.state.playerMoney).toBe(money);
  });

  it('keeps the draft on disconnected clicks and permits a winding mountain pass', () => {
    const { planner } = setup();
    expect(planner.append(route[2]).ok).toBe(false);
    expect(planner.path).toEqual(route.slice(0, 1));
    expect(planner.append(route[1]).ok).toBe(true);
    expect(planner.append({ q: 4, r: -3 }).ok).toBe(true);
    expect(planner.path).toEqual([...route.slice(0, 2),{ q: 4, r: -3 }]);
  });

  it('only builds the selected chain, not the hovered candidate, for the exact displayed amount', () => {
    const { sim, planner } = setup();
    planner.append(route[1]);
    const quote = planner.quote(), money = sim.state.playerMoney;
    expect(planner.candidate(route[2])!.cost).toBeGreaterThan(quote.cost);
    expect(planner.confirm(quote.cost)).toEqual({ ok: true, cost: quote.cost });
    expect(sim.state.playerMoney).toBe(money - quote.cost);
    expect(sim.getTile(route[2])?.roadMask).toBe(0);
    expect(planner.path).toEqual([]);
  });

  it('keeps an unaffordable draft inspectable but confirm cannot spend or build', () => {
    const { sim, planner } = setup();
    sim.state.playerMoney = 1;
    const before = roads(sim);
    expect(planner.append(route[1]).ok).toBe(true);
    expect(planner.append(route[2]).ok).toBe(true);
    expect(planner.quote().ok).toBe(false);
    expect(planner.confirm(planner.quote().cost).ok).toBe(false);
    expect(planner.path).toEqual(route);
    expect(roads(sim)).toEqual(before);
    expect(sim.state.playerMoney).toBe(1);
  });

  it('rejects changed quotes and charges nothing for already connected links', () => {
    const { sim, planner } = setup();
    route.slice(1).forEach(c => planner.append(c));
    const quote = planner.quote();
    sim.connectHexes(route[0], route[1], true, 'trail');
    const before = roads(sim), money = sim.state.playerMoney;
    expect(planner.confirm(quote.cost).ok).toBe(false);
    expect(roads(sim)).toEqual(before);
    expect(sim.state.playerMoney).toBe(money);
    const newQuote = planner.quote();
    expect(planner.confirm(newQuote.cost).ok).toBe(true);
    planner.start(route[0]); route.slice(1).forEach(c => planner.append(c));
    expect(planner.quote().cost).toBe(0);
    expect(planner.confirm(0).ok).toBe(true);
    expect(sim.state.playerMoney).toBe(money - newQuote.cost);
  });

  for (const native of [true, false]) {
    it(`${native ? 'native' : 'fallback'}: hovered complete mountain pass preview uses identical paths and physical ports to the committed network`, () => {
      const { sim, planner } = setup();
      const art = new TileSystem(false);
      if (native) art.stats.assetState = 'ready';
      planner.append(route[1]);
      const candidate = planner.candidate(route[2])!;
      const preview = roadDraftGeometry(art, sim.state.tiles, route, candidate);
      expect(preview).toHaveLength(2);
      expect(preview[0].points.at(-1)).toEqual(preview[1].points[0]);
      expect(preview[0].ownership).toBe('new');
      planner.append(route[2]);
      expect(planner.confirm(candidate.cost).ok).toBe(true);
      for (let i = 1; i < route.length; i++) {
        const a = sim.getTile(route[i - 1])!, b = sim.getTile(route[i])!, d = directionBetween(a,b);
        expect(preview[i - 1].points).toEqual(art.edgePath(a,b,d,sim.state.tiles));
        expect(preview[i - 1].ports).toEqual([art.edgePort(a,d),art.edgePort(b,(d+3)%6)]);
      }
    });
  }

  it('renders public links separately from newly proposed links', () => {
    const { sim, planner } = setup();
    sim.connectHexes(route[0], route[1], true, 'trail');
    planner.append(route[1]); planner.append(route[2]);
    const links = roadDraftGeometry(new TileSystem(false), sim.state.tiles, route, planner.quote());
    expect(links.map(l => l.ownership)).toEqual(['public','new']);
  });
});
