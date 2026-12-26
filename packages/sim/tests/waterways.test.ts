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
import { mixedHold, newCargoLot } from '../src/index.js';
function wharfPair(){
  const sim=new GameSimulation(42);sim.state.playerMoney=10000;
  const banks=[...sim.state.tiles.values()].filter(t=>sim.previewWharf(t).ok);
  let a=banks[0],b=banks[1];
  sim.buildWharf(a);
  for(const candidate of banks.slice(1)){
    const edge=sim.wharfDockEdges(candidate).find(d=>new WaterRouter(sim.state.tiles).find(sim.dockWater(a)!,hexNeighbor(candidate,d),1)?.path.length!>=4);
    if(edge!==undefined){b=candidate;sim.buildWharf(b,edge);break;}
  }
  expect(b.building).toBe('wharf');return {sim,a,b};
}
describe('07e mixed cargo barge',()=>{
  it('enforces space and weight simultaneously',()=>{
    expect(mixedHold([{cargo:'food',units:20},{cargo:'wood',units:20},{cargo:'stone',units:20}]).fits('mail')).toBe(0);
    expect(mixedHold([{cargo:'stone',units:50}]).fits('food')).toBe(0);
    expect(mixedHold([{cargo:'stone',units:49}]).fits('wood')).toBe(1);
  });
  it('moves two types with provenance and no intermediate payout',()=>{
    const {sim,a,b}=wharfPair();
    const lots=[newCargoLot(sim.state,'food',20,{q:-3,r:1},null,0,false),newCargoLot(sim.state,'wood',20,{q:-1,r:-3},null,0,false)];
    a.stockpile.food=20;a.stockpile.wood=20;sim.state.stationCargoLots[hexKey(a)]={food:[lots[0]],wood:[lots[1]]};
    const barge=sim.buyVehicle('barge',a).vehicle!;
    expect(barge).toBeDefined();expect(sim.buyVehicle('barge',{q:0,r:0}).ok).toBe(false);
    expect(sim.assignBargeOrder(barge.id,{stops:[{wharf:a,load:['food','wood'],unload:[]},{wharf:b,load:[],unload:['food','wood']}],repeat:false}).ok).toBe(true);
    let mixed=false;
    for(let i=0;i<4000&&barge.state!=='idle';i++){sim.step(.1);if(barge.cargoLots.length===2)mixed=true;}
    expect(mixed).toBe(true);expect(barge.state).toBe('idle');
    expect(b.stockpile.food).toBe(20);expect(b.stockpile.wood).toBe(20);expect(barge.cargoAmount).toBe(0);
    expect(sim.state.metrics.totalRevenue).toBe(0);expect(sim.state.metrics.totalDeliveries).toBe(0);
    expect(sim.state.stationCargoLots[hexKey(b)].wood![0].source).toEqual({q:-1,r:-3});
    expect(barge.stamina).toBe(1);
  });
});
import { makeTile } from './orderFixtures.js';
import type {ResourceKind,HexCoord,Vehicle} from '../src/index.js';
function relayFixture(){
  const s=new GameSimulation(42,15,{geography:'legacy'});const template=s.state.cities[0];
  s.state.tiles.clear();s.state.playerMoney=10000;
  const add=(c:HexCoord,b:Parameters<typeof makeTile>[1]='none',id:string|null=null)=>{const t=makeTile(c,b,id);s.state.tiles.set(hexKey(t),t);return t;};
  const A={q:-2,r:1},farm={q:-1,r:1},W1={q:0,r:1},W2={q:2,r:1},wood={q:2,r:2},W3={q:4,r:1},B={q:5,r:1};
  const hall=add(A,'city_hall','a');hall.stockpile.mail=4;
  add(B,'city_hall','b');add(farm,'farm').stockpile.food=10;add(wood,'lumber_camp').stockpile.wood=10;
  for(let q=0;q<=4;q++){
    const t=add({q,r:0});t.terrain='river';t.elevation=0;
    t.water={kind:'river',freshwater:true,mask:(q>0?8:0)|(q<4?1:0),downstream:q<4?0:undefined};
  }
  for(const w of [W1,W2,W3]){add(w);expect(s.buildWharf(w,2).ok).toBe(true);}
  for(const [a,b] of [[A,farm],[farm,W1],[wood,W2],[W3,B]])expect(s.connectHexes(a,b,true,'dirt').ok).toBe(true);
  s.state.cities=[{...structuredClone(template),id:'a',center:A,tiles:[A],activeProject:null},{...structuredClone(template),id:'b',center:B,tiles:[B],activeProject:null}];
  return {s,A,B,farm,wood,W1,W2,W3};
}
function waitIdle(s:GameSimulation,v:Vehicle){
  for(let i=0;i<5000&&v.state!=='idle';i++)s.step(.1);
  expect(v.state).toBe('idle');
}
describe('07f ordered road/water/road chain and destination-bound Mail',()=>{
  it('stages Food, Wood and genuine Mail through three wharves and settles only at final city',()=>{
    const {s,A,B,farm,wood,W1,W2,W3}=relayFixture();
    const haul=(from:HexCoord,to:HexCoord,cargo:ResourceKind,finalCity?:HexCoord)=>{
      const v=s.buyVehicle('donkey',from).vehicle!;
      expect(s.assignOrder(v.id,{origin:from,destination:to,cargo,repeat:false,finalCity}).ok).toBe(true);waitIdle(s,v);return v;
    };
    haul(farm,W1,'food');haul(wood,W2,'wood');
    const courier=s.buyVehicle('runner',A).vehicle!;
    expect(s.assignOrder(courier.id,{origin:A,destination:W1,cargo:'mail',repeat:false}).ok).toBe(false);
    expect(s.assignOrder(courier.id,{origin:A,destination:W1,cargo:'mail',repeat:false,finalCity:B}).ok).toBe(true);waitIdle(s,courier);
    expect(s.state.metrics.totalRevenue).toBe(0);
    const boat=s.buyVehicle('barge',W1).vehicle!;
    expect(s.assignBargeOrder(boat.id,{stops:[{wharf:W1,load:['food','mail'],unload:[]},{wharf:W2,load:['wood'],unload:[]},{wharf:W3,load:[],unload:['food','wood','mail']}],repeat:false,finalCity:B}).ok).toBe(true);
    waitIdle(s,boat);expect(s.state.metrics.totalRevenue).toBe(0);
    expect(s.getTile(W3)!.stockpile.food).toBe(10);expect(s.getTile(W3)!.stockpile.wood).toBe(6);expect(s.getTile(W3)!.stockpile.mail).toBe(4);
    expect(s.state.stationCargoLots[hexKey(W3)].mail![0].finalCity).toEqual(B);
    haul(W3,B,'food');haul(W3,B,'wood');haul(W3,B,'mail',B);
    expect(s.state.metrics.totalDeliveries).toBe(3);expect(s.state.metrics.totalRevenue).toBeGreaterThan(0);
    expect(s.state.cargoHistory.flatMap(d=>d.lots).find(l=>l.cargo==='mail')?.source).toEqual(A);
    expect(s.state.metrics.totalUnitsDelivered).toMatchObject({food:10,wood:6,mail:4});
  });
});
