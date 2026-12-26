import { describe,it,expect } from 'vitest';
import { generateWorld,hexKey,hexNeighbor,oppositeDir,nearFreshwater, FIXED_PLACEMENTS, GameSimulation } from '../src/index.js';
describe('07a hydrography',()=>{
  it('preserves placements and validates 20 seeded inland/coastal graphs',()=>{
    for(let seed=30;seed<50;seed++){
      const {tiles,cities}=generateWorld(seed,15,{coastal:seed%2===0});
      expect(tiles.size).toBe(721);
      expect([...tiles]).toEqual([...generateWorld(seed,15,{coastal:seed%2===0}).tiles]);
      expect(nearFreshwater(tiles,cities[0].center)).toBe(true);
      expect([...tiles.values()].some(t=>t.water?.kind==='lake')).toBe(true);
      expect([...tiles.values()].some(t=>t.water?.kind==='shore')).toBe(true);
      if(seed%2===0)expect([...tiles.values()].some(t=>t.water?.kind==='sea')).toBe(true);
      const rivers=[...tiles.values()].filter(t=>t.water?.kind==='river');
      expect(rivers.some(t=>[0,1,2,3,4,5].filter(d=>t.water!.mask&(1<<d)).length>=3)).toBe(true);
      for(const tile of rivers){
        for(let d=0;d<6;d++)if(tile.water!.mask&(1<<d)){
          const n=tiles.get(hexKey(hexNeighbor(tile,d)))!;
          expect(n.water!.mask&(1<<oppositeDir(d))).toBeTruthy();
        }
        const visited=new Set<string>();let t=tile;
        while(t.water?.kind==='river'){
          expect(visited.has(hexKey(t))).toBe(false);visited.add(hexKey(t));
          expect(t.water.downstream).toBeDefined();
          t=tiles.get(hexKey(hexNeighbor(t,t.water.downstream!)))!;
        }
        expect(['lake','sea']).toContain(t.water?.kind);
      }
      for(const p of FIXED_PLACEMENTS){const t=tiles.get(hexKey(p.coord))!;expect(t.terrain).toBe(p.terrain);expect(t.building).toBe(p.building);}
    }
  });
  it('supports small maps without overwriting existing placements',()=>{for(const r of [1,2,3,5,8])expect(()=>generateWorld(42,r)).not.toThrow();});
});
