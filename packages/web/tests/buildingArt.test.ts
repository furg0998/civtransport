import { describe, expect, it } from 'vitest';
import { GameSimulation, type BuildingKind, type HexTile, hexKey } from '@civtransport/sim';
import { buildingOffset, buildingPlacement, buildingVariant } from '../src/renderer/buildingArt.js';
import { resolveTilePlan } from '../src/renderer/tileSystem.js';
import { hexToWorld } from '../src/renderer/geometry.js';
import manifest from '../../../artwork/00b/building_manifest.json';

const kinds: Exclude<BuildingKind,'none'>[] = ['house','city_hall','farm','lumber_camp','quarry','station','workshop'];
const sim = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});
function tile(kind: BuildingKind, roadMask=0): HexTile {
  return {...sim.getTile({q:0,r:0})!, q:-2,r:1,decorSeed:11,building:kind,roadMask,roadSurface:roadMask?'dirt':'none'};
}
const planFor=(t:HexTile)=>resolveTilePlan(t,new Map([[hexKey(t),t]]));

describe('native building atlas',()=>{
  it('covers all occupied kinds with unique in-bounds native cells and no empty-tile art',()=>{
    const rects = new Set<string>();
    for(const kind of kinds){
      const def=manifest.kinds[kind];
      expect(def.variants).toHaveLength(2);
      for(const v of def.variants){
        const [x,y,w,h]=v.rect;
        expect([w,h]).toEqual(manifest.cell);
        expect(x).toBeGreaterThanOrEqual(0);expect(y).toBeGreaterThanOrEqual(0);
        expect(x+w).toBeLessThanOrEqual(104);expect(y+h).toBeLessThanOrEqual(364);
        rects.add(v.rect.join(','));
      }
      const t=tile(kind),p=buildingPlacement(t,planFor(t))!;
      expect(p.kind).toBe(kind);expect(p.position).toEqual(hexToWorld(t.q,t.r,t.elevation));
      expect(buildingVariant(kind,t)).not.toEqual(buildingVariant(kind,{...t,decorSeed:t.decorSeed+1}));
    }
    expect(rects.size).toBe(14);
    const empty=tile('none');expect(buildingPlacement(empty,planFor(empty))).toBeNull();
  });
  it('uses the real road arms to favour a site away from the road, without changing tile state',()=>{
    for(const kind of kinds){
      const eastern=tile(kind,1);
      const saved=JSON.stringify(eastern);
      const eastOffset=buildingOffset(eastern,planFor(eastern));
      expect(eastOffset.x).toBeLessThanOrEqual(0);
      expect(Math.hypot(eastOffset.x,eastOffset.y)).toBeGreaterThan(6);
      expect(JSON.stringify(eastern)).toBe(saved);
      const west=tile(kind,1<<3);
      const westOffset=buildingOffset(west,planFor(west));
      expect(westOffset.x).toBeGreaterThanOrEqual(0);
      expect(Math.hypot(westOffset.x,westOffset.y)).toBeGreaterThan(6);
      const through=tile(kind,1|(1<<3));
      const offset=buildingOffset(through,planFor(through));
      expect(Math.abs(offset.y)).toBeGreaterThan(6);
      const upgraded={...through,roadSurface:'cobble' as const};
      expect(buildingPlacement(upgraded,planFor(upgraded))).toEqual(buildingPlacement(through,planFor(through)));
      const junction=tile(kind,63);
      const full=buildingPlacement(junction,planFor(junction))!;
      expect(Number.isFinite(full.position.x+full.position.y)).toBe(true);
      expect(full.variant).toEqual(buildingVariant(kind,junction));
    }
  });
  it('updates immediately when a city builds on an empty tile',()=>{
    const t=tile('none',1);
    const plan=planFor(t);
    expect(buildingPlacement(t,plan)).toBeNull();
    t.building='house';
    const original=buildingPlacement(t,plan);
    expect(original?.kind).toBe('house');
    t.stockpile={...t.stockpile,food:100};
    expect(buildingPlacement(t,plan)).toEqual(original);
    t.building='workshop';
    expect(buildingPlacement(t,plan)?.kind).toBe('workshop');
  });
});
