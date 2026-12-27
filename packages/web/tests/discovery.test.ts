import { describe, expect, it } from 'vitest';
import { GameSimulation } from '@civtransport/sim';
import { RoadPlanner } from '../src/ui/roadPlanner.js';
import { describeOrderLocation } from '../src/ui/vehicleDetails.js';
import { wharfDetailsHtml } from '../src/ui/wharfDetails.js';
import { terrainCacheKey } from '../src/renderer/terrainCache.js';

describe('08a discovered UI projection',()=>{
  it('never adds unknown road targets to a draft or exposes location names',()=>{
    const sim=new GameSimulation(42),planner=new RoadPlanner(sim),hidden={q:6,r:0},known={q:5,r:0};
    planner.start(hidden);
    expect(planner.anchor).toBeNull();
    planner.start(known);
    const initial=planner.quote();
    expect(planner.candidate(hidden)).toMatchObject({ok:false,valid:false,cost:0,reason:'Undiscovered terrain'});
    expect(planner.append(hidden).ok).toBe(false);
    expect(planner.quote()).toEqual(initial);
    expect(describeOrderLocation(sim,hidden)).toBe('Undiscovered location');
    expect(wharfDetailsHtml(sim,hidden)).toBe('');
    sim.revealFromObservation(hidden,0);
    expect(describeOrderLocation(sim,hidden)).not.toBe('Undiscovered location');
  });

  it('projection and static cache key are invariant under hidden terrain changes; reveal changes the key',()=>{
    const s=new GameSimulation(42);
    const visible=()=>[...s.state.tiles.values()].flatMap(t=>{const k=s.getKnownTile(t);return k?[k]:[];});
    const before=terrainCacheKey(visible()),h={q:9,r:0},tile=s.getTile(h)!;
    tile.elevation=3;tile.terrain='mountain';tile.decorSeed=1234;tile.building='quarry';tile.stockpile.stone=52;
    expect(s.getKnownTile(h)).toBeUndefined();
    expect(terrainCacheKey(visible())).toBe(before);
    s.revealFromObservation(h,0);
    expect(terrainCacheKey(visible())).not.toBe(before);
    expect(s.getKnownTile(h)?.stockpile.stone).toBe(52);
  });
});
