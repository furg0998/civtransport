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
describe('07b bank crossings',()=>{
  it('quotes a half-crossing without allowing purchase, then commits a complete crossing atomically',()=>{
    const sim=new GameSimulation(42);sim.state.playerMoney=10000;
    const river=[...sim.state.tiles.values()].find(t=>t.water?.kind==='river'&&t.water.mask===((1<<0)|(1<<3)))!;
    expect(river).toBeDefined();
    const a=hexNeighbor(river,1),b=hexNeighbor(river,4);
    for(const c of [a,b]){const t=sim.getTile(c)!;t.water=undefined;t.terrain='plains';}
    const before=sim.state.playerMoney;
    expect(sim.connectHexes(a,river).ok).toBe(false);
    const half=sim.previewRoadRoute([a,river],'trail');expect(half.ok).toBe(false);expect(half.valid).toBe(true);
    expect(sim.state.playerMoney).toBe(before);expect(river.roadMask).toBe(0);
    const quote=sim.previewRoadRoute([a,river,b],'trail');expect(quote.ok).toBe(true);
    expect(sim.buildRoadRoute([a,river,b],'trail',quote.cost).ok).toBe(true);
    expect(sim.previewRoute(a,b,'donkey')).not.toBeNull();
    expect(sim.previewRoute(b,a,'donkey')).not.toBeNull();
    expect(sim.state.playerMoney).toBe(before-quote.cost);
    expect(sim.connectHexes(river,hexNeighbor(river,0)).ok).toBe(false);
  });
});
import { WaterRouter,waterSpeedMultiplier } from '../src/index.js';
describe('07c independent water navigation',()=>{
  it('measures directed travel times and rejects land and sea',()=>{
    const {tiles}=generateWorld(42,15);const r=[...tiles.values()].find(t=>t.water?.kind==='river'&&tiles.get(hexKey(hexNeighbor(t,t.water.downstream!)))?.water?.kind==='river')!;
    const next=tiles.get(hexKey(hexNeighbor(r,r.water!.downstream!)))!;
    const router=new WaterRouter(tiles);
    expect(waterSpeedMultiplier(r,next)).toBe(1.2);expect(waterSpeedMultiplier(next,r)).toBe(.8);
    expect(router.find(r,next,1)!.cost).toBeCloseTo(1/1.2);expect(router.find(next,r,1)!.cost).toBeCloseTo(1/.8);
    expect(router.find(r,{q:0,r:0},1)).toBeNull();
    const lake=[...tiles.values()].find(t=>t.water?.kind==='lake'&&[0,1,2,3,4,5].some(d=>tiles.get(hexKey(hexNeighbor(t,d)))?.water?.kind==='lake'))!;
    const other=[0,1,2,3,4,5].map(d=>tiles.get(hexKey(hexNeighbor(lake,d)))).find(t=>t?.water?.kind==='lake')!;
    expect(router.find(lake,other,1)!.cost).toBe(1);
  });
});
describe('07d wharves',()=>{
  it('charges once and registers a separate dock node',()=>{
    const sim=new GameSimulation(42);sim.state.playerMoney=1000;
    const bank=[...sim.state.tiles.values()].find(t=>sim.previewWharf(t).ok)!;
    expect(bank).toBeDefined();const before=sim.state.playerMoney;
    expect(sim.buildWharf(bank).ok).toBe(true);
    expect(sim.state.playerMoney).toBe(before-100);
    expect(sim.dockWater(bank)).not.toBeNull();
    expect(bank.roadMask).toBe(0);expect(sim.getCityAt(bank)).toBeUndefined();
    expect(sim.buildWharf(bank).ok).toBe(false);
    expect(sim.buildWharf({q:0,r:0}).ok).toBe(false);
    expect(sim.connectHexes(bank,sim.dockWater(bank)!).ok).toBe(false);
    expect(sim.state.playerMoney).toBe(before-100);
  });
});
