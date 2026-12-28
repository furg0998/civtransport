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
    const sim=new GameSimulation(42,undefined,{discovery:'all'});sim.state.playerMoney=10000;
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
    const sim=new GameSimulation(42,undefined,{discovery:'all'});sim.state.playerMoney=1000;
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
  const sim=new GameSimulation(42,undefined,{discovery:'all'});sim.state.playerMoney=10000;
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
  const s=new GameSimulation(42,15,{discovery:'all',geography:'legacy'});const template=s.state.cities[0];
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
import {shouldDepart,estimateWaterwayTrip,companyFinancials} from '../src/index.js';
describe('07g loading and economics',()=>{
  it('supports full/percentage/default and timeout without departing empty',()=>{
    const {s,farm,W1}=relayFixture();
    s.getTile(farm)!.stockpile.food=3;
    const v=s.buyVehicle('donkey',farm).vehicle!;
    expect(s.assignOrder(v.id,{origin:farm,destination:W1,cargo:'food',repeat:false,loading:{mode:'full',timeoutSeconds:4}}).ok).toBe(true);
    s.step(2);expect(v.state).toBe('loading');expect(v.cargoAmount).toBe(3);
    s.step(5);expect(v.state).not.toBe('loading');waitIdle(s,v);expect(s.getTile(W1)!.stockpile.food).toBe(3);
    const l=[newCargoLot(s.state,'stone',50,farm,null,0,false)];
    expect(shouldDepart({mode:'full'},'barge',l,['stone','food'],0)).toBe(true);
    expect(shouldDepart({mode:'percent',percent:75},'barge',[{...l[0],units:38}],['stone'],0)).toBe(true);
    expect(shouldDepart({mode:'full',timeoutSeconds:2},'barge',[],['stone'],10)).toBe(false);
    expect(shouldDepart(undefined,'barge',[{...l[0],units:1}],['stone'],0)).toBe(true);
  });
  it('estimates mixed directional water costs and exposes negative economics',()=>{
    for(const d of [2,10,25]){
      const down=estimateWaterwayTrip({distance:d,direction:'downstream',cargos:[{cargo:'food',units:20},{cargo:'stone',units:40}]})!;
      const up=estimateWaterwayTrip({distance:d,direction:'upstream',cargos:[{cargo:'food',units:20},{cargo:'stone',units:40}]})!;
      expect(down.units).toBe(60);expect(down.weight).toBe(200);
      expect(down.outboundSeconds).toBeLessThan(up.outboundSeconds);
      expect(down.capital).toBe(700);expect(down.profit).toBe(down.revenue-down.costs);
    }
    const loss=estimateWaterwayTrip({distance:25,direction:'upstream',cargos:[{cargo:'mail',supplyPerMonth:1}],feederCosts:100,feederCapital:400})!;
    expect(loss.profit).toBeLessThan(0);expect(loss.paybackMonths).toBeNull();
  });
  it('preserves new-map freshwater city eligibility over 120 months',()=>{
    for(const seed of [42,43,44]){
      const sim=new GameSimulation(seed,undefined,{discovery:'all'});sim.step(120*12);
      for(const city of sim.state.cities)expect(nearFreshwater(sim.state.tiles,city.center)).toBe(true);
      expect(companyFinancials(sim.state).netCashChange).toBe(0);
    }
  });
});
import {isRoadMaskAllowed,isRoadMaskComplete} from '../src/index.js';
describe('additional water acceptance fixtures',()=>{
  it('checks every rotated straight and bent bank sector and full-water tiles',()=>{
    for(let rot=0;rot<6;rot++)for(const separation of [2,3,4]){
      const d=(x:number)=>(x+rot)%6;
      const tile=makeTile({q:0,r:0});tile.terrain='river';
      tile.water={kind:'river',mask:(1<<d(0))|(1<<d(separation)),freshwater:true};
      expect(isRoadMaskComplete(tile,(1<<d(1))|(1<<d(5)))).toBe(true);
      expect(isRoadMaskComplete(tile,1<<d(1))).toBe(false);
      expect(isRoadMaskAllowed(tile,(1<<d(0))|(1<<d(5)))).toBe(false);
      expect(isRoadMaskAllowed(tile,(1<<d(1))|(1<<d(5))|(1<<d(0)))).toBe(false);
      if(separation>=3)expect(isRoadMaskAllowed(tile,(1<<d(1))|(1<<d(2)))).toBe(false);
    }
    for(const kind of ['lake','sea'] as const){
      const t=makeTile({q:0,r:0});t.water={kind,mask:63,freshwater:kind==='lake'};expect(isRoadMaskAllowed(t,1)).toBe(false);
    }
  });
  it('partially unloads shared wharf storage, retries safely and preserves load',()=>{
    const {s,farm,W1,W2,W3,B}=relayFixture();
    const source=s.getTile(W1)!,dest=s.getTile(W3)!;
    source.stockpile.food=20;source.stockpile.wood=20;
    s.state.stationCargoLots[hexKey(source)]={food:[newCargoLot(s.state,'food',20,farm,null,0,false)],wood:[newCargoLot(s.state,'wood',20,{q:2,r:2},null,0,false)]};
    dest.stockpile.stone=110;s.state.stationCargoLots[hexKey(dest)]={stone:[newCargoLot(s.state,'stone',110,{q:3,r:2},null,0,false)]};
    const v=s.buyVehicle('barge',W1).vehicle!;
    expect(s.assignBargeOrder(v.id,{stops:[{wharf:W1,load:['food','wood'],unload:[]},{wharf:W3,load:[],unload:['food','wood']}],repeat:false}).ok).toBe(true);
    for(let i=0;i<3000&&v.blockedReason!=='Wharf storage full';i++)s.step(.1);
    expect(v.blockedReason).toBe('Wharf storage full');expect(v.cargoAmount).toBe(30);
    expect(Object.values(dest.stockpile).reduce((n,x)=>n+x,0)).toBe(120);
    const feeder=s.buyVehicle('horse_cart',W3).vehicle!;
    expect(s.assignOrder(feeder.id,{origin:W3,destination:B,cargo:'stone',repeat:true}).ok).toBe(true);
    waitIdle(s,v);expect(v.cargoAmount).toBe(0);expect(dest.stockpile.food+dest.stockpile.wood).toBe(40);
    expect(s.state.metrics.totalUnitsDelivered.food).toBe(0);expect(s.state.metrics.totalUnitsDelivered.wood).toBe(0);
  });
});
describe('runtime barge policy and current traces',()=>{
  it('waits for partial supply then departs on timeout, with both current speeds',()=>{
    const {s,W1,W3,farm}=relayFixture();
    const a=s.getTile(W1)!;a.stockpile.food=3;s.state.stationCargoLots[hexKey(a)]={food:[newCargoLot(s.state,'food',3,farm,null,0,false)]};
    const boat=s.buyVehicle('barge',W1).vehicle!;
    expect(s.assignBargeOrder(boat.id,{stops:[{wharf:W1,load:['food'],unload:[]},{wharf:W3,load:[],unload:['food']}],repeat:true,loading:{mode:'percent',percent:80,timeoutSeconds:4}}).ok).toBe(true);
    s.step(5);expect(boat.state).toBe('loading');expect(boat.cargoAmount).toBe(3);
    let down=0,up=0;
    for(let i=0;i<2000;i++){s.step(.025);if(boat.nextPos){if(boat.nextPos.q>boat.pos.q)down=Math.max(down,boat.actualSpeed);else if(boat.nextPos.q<boat.pos.q)up=Math.max(up,boat.actualSpeed);}if(up>0&&down>0)break;}
    expect(down).toBeCloseTo(1.4*.3*1.2);expect(up).toBeCloseTo(1.4*.3*.8);expect(boat.stamina).toBe(1);
  });
  it('rejects mismatched destination-bound Mail and forged lots at pickup',()=>{
    const {s,A,B,W1,W3}=relayFixture();
    const tile=s.getTile(W1)!;tile.stockpile.mail=4;
    const lot=newCargoLot(s.state,'mail',4,A,'a',0,false);lot.finalCity=B;s.state.stationCargoLots[hexKey(tile)]={mail:[lot]};
    const boat=s.buyVehicle('barge',W1).vehicle!;
    const stops=[{wharf:W1,load:['mail' as const],unload:[]},{wharf:W3,load:[],unload:['mail' as const]}];
    expect(s.assignBargeOrder(boat.id,{stops,repeat:false,finalCity:A}).ok).toBe(false);
    const snapshot=structuredClone(lot);lot.sourceCityId='forged';
    expect(s.assignBargeOrder(boat.id,{stops,repeat:false,finalCity:B}).ok).toBe(false);
    Object.assign(lot,snapshot);
    expect(s.assignBargeOrder(boat.id,{stops,repeat:false,finalCity:B}).ok).toBe(true);
    expect(tile.stockpile.mail).toBe(4);
  });
});
it('founds actual eligible settlements when growth preconditions are met',()=>{
  for(const seed of [41,42,43]){
    const sim=new GameSimulation(seed,undefined,{discovery:'all'});const capital=sim.state.cities[0];
    capital.population=60;capital.housingCapacity=120;capital.wealth=500;capital.settlerProgress=100;
    capital.foodDeliveredThisMonth=20;capital.foodResilienceMonths=4;
    sim.step(12);
    expect(sim.state.cities.length).toBe(1);
    expect(sim.state.expeditions.some(g=>g.kind==='settler')).toBe(true);
    sim.step(60);
    expect(sim.state.cities.length).toBeGreaterThan(1);
    expect(sim.state.cities.every(c=>nearFreshwater(sim.state.tiles,c.center))).toBe(true);
  }
});

describe('owner feedback: credited revenue and effective cargo age',()=>{
  it('credits all three carriers only upon city delivery, freezes wharf dwell, ages barge at half speed',()=>{
    const {s,farm,W1,W3,B}=relayFixture();
    const feeder=s.buyVehicle('donkey',farm).vehicle!;
    expect(s.assignOrder(feeder.id,{origin:farm,destination:W1,cargo:'food',repeat:false}).ok).toBe(true);
    waitIdle(s,feeder);
    const staged=s.state.stationCargoLots[hexKey(W1)].food![0];
    const ageBefore=staged.transitAgeSeconds!,wallBefore=s.state.elapsedSeconds;
    s.step(60);expect(staged.transitAgeSeconds).toBe(ageBefore);
    expect(s.state.elapsedSeconds-wallBefore).toBeCloseTo(60);
    expect(feeder.totalEarned).toBe(0);
    const boat=s.buyVehicle('barge',W1).vehicle!;
    expect(s.assignBargeOrder(boat.id,{stops:[{wharf:W1,load:['food'],unload:[]},{wharf:W3,load:[],unload:['food']}],repeat:false,loading:{mode:'full',timeoutSeconds:5}}).ok).toBe(true);
    for(let i=0;i<3000&&!(boat.state==='loading'&&boat.cargoAmount>0);i++)s.step(.025);
    expect(boat.cargoAmount).toBe(10);
    const cargo=boat.cargoLots[0];expect(cargo.transitAgeSeconds).toBe(ageBefore);
    s.step(1);expect(boat.state).toBe('loading');expect(cargo.transitAgeSeconds).toBe(ageBefore);
    for(let i=0;i<1000&&!boat.nextPos;i++)s.step(.025);
    expect(boat.nextPos).not.toBeNull();
    const beforeMove=cargo.transitAgeSeconds!;
    s.step(1);expect(cargo.transitAgeSeconds!-beforeMove).toBeCloseTo(.5);
    waitIdle(s,boat);
    const relay=s.state.stationCargoLots[hexKey(W3)].food![0];
    expect(relay.carriedHexes[feeder.id]).toBeCloseTo(1);
    expect(relay.carriedHexes[boat.id]).toBeCloseTo(4);
    expect(s.state.metrics.totalRevenue).toBe(0);expect(boat.totalEarned).toBe(0);
    const ageAfterBoat=relay.transitAgeSeconds!;
    s.step(60);expect(relay.transitAgeSeconds).toBe(ageAfterBoat);
    const last=s.buyVehicle('donkey',W3).vehicle!;
    expect(s.assignOrder(last.id,{origin:W3,destination:B,cargo:'food',repeat:false}).ok).toBe(true);
    waitIdle(s,last);
    const rec=s.state.cargoHistory[0];
    expect(rec.lots[0].carriedHexes[last.id]).toBeCloseTo(1);
    expect(rec.settlement![0].wallElapsed!-rec.settlement![0].elapsed!).toBeGreaterThan(120);
    expect(rec.credits).toHaveLength(3);
    for(const v of [feeder,boat,last]){
      expect(v.totalEarned).toBeGreaterThan(0);
      expect(rec.credits.find(c=>c.vehicleId===v.id)?.amount).toBe(v.totalEarned);
    }
    expect(boat.totalEarned).toBeGreaterThan(feeder.totalEarned);
    expect(s.state.vehicles.reduce((n,v)=>n+v.totalEarned,0)).toBe(rec.payout);
    expect(s.state.metrics.totalRevenue).toBe(rec.payout);
    expect(s.state.recentEvents.find(e=>e.kind==='delivery')?.transport?.credits).toEqual(rec.credits);
    s.step(30);expect(s.state.metrics.totalRevenue).toBe(rec.payout);
    expect(companyFinancials(s.state).netCashChange).toBe(s.state.playerMoney-10000);
  });
  it('estimated loading waits affect cycle, not effective age; barge ageing is shared with runtime',()=>{
    const e=estimateWaterwayTrip({distance:10,direction:'downstream',cargos:[{cargo:'food',supplyPerMonth:5}],feederSeconds:20,feederLoadedSeconds:7})!;
    const f=estimateWaterwayTrip({distance:10,direction:'downstream',cargos:[{cargo:'food',supplyPerMonth:5}],feederSeconds:20,feederLoadedSeconds:7,loading:{mode:'full',timeoutSeconds:8}})!;
    expect(f.waitSeconds).toBeGreaterThan(0);expect(f.cycleSeconds).toBeGreaterThan(e.cycleSeconds);
    expect(e.effectiveAgeSeconds).toBeCloseTo(e.outboundSeconds*.5+7);
    expect(f.effectiveAgeSeconds).toBe(e.effectiveAgeSeconds);expect(f.revenue).toBe(e.revenue);
  });
});

describe('clone barge with multi-stop orders',()=>{
  it('copies each stop, filter, loading policy and Mail destination with no original hold or route progress',()=>{
    const {s,A,B,W1,W2,W3,farm}=relayFixture();
    const source=s.getTile(W1)!;
    const mail=newCargoLot(s.state,'mail',4,A,'a',0,false);mail.finalCity=B;
    source.stockpile.food=10;source.stockpile.mail=4;
    s.state.stationCargoLots[hexKey(W1)]={food:[newCargoLot(s.state,'food',10,farm,null,0,false)],mail:[mail]};
    const v=s.buyVehicle('barge',W1).vehicle!;
    expect(s.assignBargeOrder(v.id,{stops:[{wharf:W1,load:['food','mail'],unload:[]},{wharf:W2,load:['wood'],unload:[]},{wharf:W3,load:[],unload:['food','wood','mail']}],repeat:true,finalCity:B,loading:{mode:'full',timeoutSeconds:1}}).ok).toBe(true);
    for(let i=0;i<4000&&!(v.cargoAmount&&v.nextPos&&v.edgeProgress>.2);i++)s.step(.025);
    expect(v.cargoAmount).toBe(14);expect(v.nextPos).not.toBeNull();
    const snapshot=structuredClone(v),money=s.state.playerMoney,spent=s.state.metrics.totalVehicleSpent;
    const clone=s.cloneVehicle(v.id).vehicle!;
    expect(clone.pos).toEqual(s.dockWater(W1));expect(clone.bargeStopIndex).toBe(0);
    expect(clone.bargeOrder).toEqual(v.bargeOrder);expect(clone.bargeOrder).not.toBe(v.bargeOrder);
    expect(clone.bargeOrder!.stops[0].wharf).not.toBe(v.bargeOrder!.stops[0].wharf);
    expect(clone.bargeOrder!.stops[0].load).not.toBe(v.bargeOrder!.stops[0].load);
    expect(clone.bargeOrder!.loading).not.toBe(v.bargeOrder!.loading);expect(clone.bargeOrder!.finalCity).not.toBe(v.bargeOrder!.finalCity);
    expect(clone).toMatchObject({cargoAmount:0,cargoLots:[],stamina:1,recovering:false,edgeProgress:0,tripsCompleted:0,totalEarned:0});
    expect(s.state.playerMoney).toBe(money-500);expect(s.state.metrics.totalVehicleSpent).toBe(spent+500);
    expect(v).toEqual(snapshot);
    expect(s.assignBargeOrder(clone.id,{stops:[{wharf:W2,load:['wood'],unload:[]},{wharf:W3,load:[],unload:['wood']}],repeat:false}).ok).toBe(true);
    expect(v.bargeOrder).toEqual(snapshot.bargeOrder);
  });
  it('rejects a removed dock without spending or adding a vehicle',()=>{
    const {s,W1,W3}=relayFixture();const v=s.buyVehicle('barge',W1).vehicle!;
    expect(s.assignOrder(v.id,{origin:W1,destination:W3,cargo:'food',repeat:true}).ok).toBe(true);
    s.getTile(W3)!.building='none';
    const snapshot=structuredClone(s.state);expect(s.cloneVehicle(v.id).ok).toBe(false);expect(s.state).toEqual(snapshot);
  });
});

import {wharfThroughput, WHARF_CARGOS} from '../src/index.js';
describe('actual wharf throughput, pausing and selling barges',()=>{
  it('counts accepted land and water transfers by cargo, rolls the completed month, and excludes blocked units',()=>{
    const {s,farm,W1,W3,B}=relayFixture();
    const source=s.getTile(W1)!,dest=s.getTile(W3)!;
    const feeder=s.buyVehicle('donkey',farm).vehicle!;
    expect(s.assignOrder(feeder.id,{origin:farm,destination:W1,cargo:'food',repeat:false}).ok).toBe(true);
    waitIdle(s,feeder);
    const initial=wharfThroughput(s.state,W1)!;
    expect(initial.stock).toBe(10);expect(initial.current).toMatchObject({incoming:10,outgoing:0,net:10});
    source.stockpile.wood=20;s.state.stationCargoLots[hexKey(W1)].wood=[newCargoLot(s.state,'wood',20,farm,null,0,false)];
    dest.stockpile.stone=115;s.state.stationCargoLots[hexKey(W3)]={stone:[newCargoLot(s.state,'stone',115,farm,null,0,false)]};
    const v=s.buyVehicle('barge',W1).vehicle!;
    expect(s.assignBargeOrder(v.id,{stops:[{wharf:W1,load:['food','wood'],unload:[]},{wharf:W3,load:[],unload:['food','wood']}],repeat:false}).ok).toBe(true);
    for(let i=0;i<5000&&v.blockedReason!=='Wharf storage full';i++)s.step(.025);
    expect(v.blockedReason).toBe('Wharf storage full');expect(v.cargoAmount).toBe(25);
    const total=(coord:HexCoord,direction:'incoming'|'outgoing')=>{const f=wharfThroughput(s.state,coord)!;return f.current[direction]+(f.last?.[direction]??0);};
    expect(total(W1,'outgoing')).toBe(30);expect(total(W3,'incoming')).toBe(5);
    // Actual accepted units only; blocked retries and paused ticks do not count.
    const flow=structuredClone(s.state.wharfFlows[hexKey(W3)]),age=v.cargoLots[0].transitAgeSeconds;
    s.setVehiclePaused(v.id,true);s.step(1);expect(v.cargoLots[0].transitAgeSeconds).toBe(age);
    expect(s.state.wharfFlows[hexKey(W3)]).toEqual(flow);
    expect(s.sellVehicle(v.id).ok).toBe(false);
    s.setVehiclePaused(v.id,false);
    const cart=s.buyVehicle('horse_cart',W3).vehicle!;
    expect(s.assignOrder(cart.id,{origin:W3,destination:B,cargo:'stone',repeat:true}).ok).toBe(true);waitIdle(s,v);
    expect(dest.stockpile.food+dest.stockpile.wood).toBe(30);expect(v.cargoAmount).toBe(0);
    expect(s.state.wharfFlows[hexKey(W3)].current.incoming.food+s.state.wharfFlows[hexKey(W3)].current.incoming.wood+s.state.wharfFlows[hexKey(W3)].last!.incoming.food+s.state.wharfFlows[hexKey(W3)].last!.incoming.wood).toBe(30);
    const before=s.state.playerMoney;expect(s.sellVehicle(v.id)).toMatchObject({ok:true,proceeds:250});expect(s.state.playerMoney).toBe(before+250);
    s.setVehiclePaused(cart.id,true);const month=structuredClone(s.state.wharfFlows[hexKey(W3)].current);
    const time=12-(s.state.elapsedSeconds%12)+.025;s.step(time);
    expect(s.state.wharfFlows[hexKey(W3)].last).toEqual(month);
    expect(wharfThroughput(s.state,W3)!.current).toMatchObject({incoming:0,outgoing:0,net:0});
    expect(wharfThroughput(s.state,farm)).toBeNull();
    expect(WHARF_CARGOS.map(c=>wharfThroughput(s.state,W3)!.stockByCargo[c])).toEqual(WHARF_CARGOS.map(c=>c==='food'?10:c==='wood'?20:c==='stone'?dest.stockpile.stone:0));
  });
  it('pauses a travelling barge in place and resumes the same directed journey',()=>{
    const {s,W1,W3,farm}=relayFixture();const a=s.getTile(W1)!;
    a.stockpile.food=3;s.state.stationCargoLots[hexKey(W1)]={food:[newCargoLot(s.state,'food',3,farm,null,0,false)]};
    const v=s.buyVehicle('barge',W1).vehicle!;expect(s.assignOrder(v.id,{origin:W1,destination:W3,cargo:'food',repeat:false}).ok).toBe(true);
    for(let i=0;i<5000&&!(v.cargoAmount&&v.edgeProgress>.1);i++)s.step(.025);
    expect(v.cargoAmount).toBe(3);const prior=structuredClone(v);
    s.setVehiclePaused(v.id,true);s.step(12);
    expect(v.pos).toEqual(prior.pos);expect(v.edgeProgress).toBe(prior.edgeProgress);expect(v.bargeOrder).toEqual(prior.bargeOrder);
    expect(v.cargoLots[0].transitAgeSeconds!-prior.cargoLots[0].transitAgeSeconds!).toBeCloseTo(6);
    expect(v.operating.upkeep.assessed).toBeGreaterThan(prior.operating.upkeep.assessed);
    s.setVehiclePaused(v.id,false);waitIdle(s,v);expect(s.getTile(W3)!.stockpile.food).toBe(3);
  });
});
