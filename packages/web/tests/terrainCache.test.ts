import { describe, expect, it } from 'vitest';
import { GameSimulation } from '@civtransport/sim';
import { terrainCacheBounds, terrainCacheKey, CACHE_MAX_ZOOM } from '../src/renderer/terrainCache.js';

describe('static terrain layer cache inputs',()=>{
  it('invalidates for changes that affect artwork, not time or dynamic buildings',()=>{
    const sim=new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'}),tiles=[...sim.state.tiles.values()];
    const t=sim.getTile({q:0,r:0})!;
    const original=terrainCacheKey(tiles);
    t.stockpile.food=20;t.building='station';sim.state.elapsedSeconds=5;
    expect(terrainCacheKey(tiles)).toBe(original);
    const road=sim.getTile({q:1,r:0})!;
    expect(sim.connectHexes(t,road).ok).toBe(true);
    const connected=terrainCacheKey(tiles);expect(connected).not.toBe(original);
    road.roadSurface='cobble';const upgraded=terrainCacheKey(tiles);
    expect(upgraded).not.toBe(connected);
    road.elevation++;expect(terrainCacheKey(tiles)).not.toBe(upgraded);
    const elevated=terrainCacheKey(tiles);road.terrain='forest';expect(terrainCacheKey(tiles)).not.toBe(elevated);
  });
  it('bounds the complete 721-tile world and rejects oversized worlds',()=>{
    const sim=new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'}),tiles=[...sim.state.tiles.values()];
    const bounds=terrainCacheBounds(tiles)!;
    expect(bounds.width*bounds.height).toBeLessThan(6_000_000);
    expect(bounds.width).toBeGreaterThan(1600);
    expect(terrainCacheBounds([...new GameSimulation(42,100,{discovery:'all',geography:'legacy'}).state.tiles.values()])).toBeNull();
    expect(CACHE_MAX_ZOOM).toBeGreaterThan(.45);
  });
});
