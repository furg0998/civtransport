import {describe,it,expect} from 'vitest';
import {GameSimulation,SIM_CONFIG as C,hexKey,hexDistance,expeditionEdge,expeditionRoutes,nearFreshwater, type HexCoord} from '../src/index.js';
import {makeTile,until} from './orderFixtures.js';
const at=(q:number,r=0)=>({q,r});
function strip(road=false,full=false){
  const s=new GameSimulation(42,15,full?{discovery:'all'}:{}), c=s.state.cities[0];
  s.state.tiles.clear();s.state.discovered={};c.tiles=[at(0)];c.houseCount=2;c.population=26;c.wealth=100;c.housingCapacity=26;c.activeProject=null;
  s.state.populationLedger.initial=c.population;s.state.civActiveResearch=null;
  for(let q=0;q<=20;q++){const t=makeTile(at(q),q===0?'city_hall':'none',q===0?c.id:null);s.state.tiles.set(hexKey(t),t);}
  s.revealFromObservation(c.center,5);
  if(road)for(let q=0;q<5;q++)expect(s.connectHexes(at(q),at(q+1),true,'dirt').ok).toBe(true);
  return {s,c};
}
const population=(s:GameSimulation)=>s.state.cities.reduce((n,c)=>n+c.population,0)+s.state.expeditions.reduce((n,g)=>n+g.people,0);
function reconcile(s:GameSimulation){const l=s.state.populationLedger;expect(population(s)).toBeCloseTo(l.initial+l.births-l.deaths+l.legacyCreated,7);}
describe('08b autonomous adventurers',()=>{
  it('dispatches once, conserves population, observes only physically reached tiles and reserves home cost',()=>{
    const {s,c}=strip();s.step(12);expect(s.state.expeditions).toHaveLength(1);const g=s.state.expeditions[0];
    expect(g.people).toBe(5);expect(c.population).toBe(21);expect(g.status).toBe('outbound');reconcile(s);
    expect(s.state.discovered['6,0']).toBeUndefined();s.step(.5);expect(g.endurance).toBeLessThan(C.ADVENTURER_ENDURANCE);expect(g.endurance).toBeGreaterThan(0);
    until(s,()=>s.state.expeditionEvents.some(e=>e.action==='return'),100);
    const events=s.state.expeditionEvents.filter(e=>e.id===g.id);
    expect(events.filter(e=>e.action==='depart')).toHaveLength(1);expect(events.filter(e=>e.action==='return')).toHaveLength(1);
    for(const e of events.filter(e=>e.action==='advance'))expect(e.endurance+1e-8).toBeGreaterThanOrEqual(e.cost!+e.reserve!);
    for(const e of events.filter(e=>e.action==='observe'))for(const key of e.revealed!)expect(hexDistance(e.pos,s.state.tiles.get(key)!)).toBeLessThanOrEqual(1);
    reconcile(s);s.step(.1);reconcile(s);
  });
  it('aligned dirt road improves discovery reach; no unknown route or open-water traversal',()=>{
    const a=strip(),b=strip(true);
    for(const {s} of [a,b]){s.step(12);until(s,()=>s.state.expeditionEvents.some(e=>e.action==='return'),120);}
    const furthest=(s:GameSimulation)=>Math.max(...Object.keys(s.state.discovered).map(k=>s.state.tiles.get(k)!.q));
    expect(furthest(b.s)).toBeGreaterThan(furthest(a.s));
    expect(expeditionRoutes(a.s.state.tiles,at(0),a.s.isDiscovered).has('20,0')).toBe(false);
    const t=a.s.getTile(at(1))!;t.terrain='river';t.water={kind:'lake',mask:0,freshwater:true};
    expect(expeditionEdge(a.s.state.tiles,at(0),at(1),a.s.isDiscovered)).toBe(Infinity);
  });
  it('blocks unsafe departure and preserves interrupted traveller position until restored',()=>{
    const {s,c}=strip();c.population=15;c.housingCapacity=15;s.state.populationLedger.initial=15;s.step(12);expect(s.state.expeditions).toHaveLength(0);
    c.population=26;c.housingCapacity=26;s.state.populationLedger.initial+=11;s.simulateMonths(1);const g=s.state.expeditions[0];expect(g).toBeDefined();
    s.step(.5);const next=g.nextPos!,t=s.getTile(next)!;const original=structuredClone(t),progress=g.progress,endurance=g.endurance;
    t.terrain='river';t.water={kind:'lake',mask:0,freshwater:true};s.step(2);
    expect(g.status).toBe('stranded');expect(g.progress).toBe(progress);expect(g.endurance).toBe(endurance);
    Object.assign(t,original,{water:undefined});s.step(12.1);expect(g.status).not.toBe('stranded');reconcile(s);
  });
});
function settlers(){
  const {s,c}=strip(false,true);c.population=60;c.housingCapacity=100;c.wealth=200;c.foodResilienceMonths=4;c.foodDeliveredThisMonth=25;c.settlerProgress=100;s.state.populationLedger.initial=60;
  const lake=makeTile(at(6,-1));lake.terrain='river';lake.water={kind:'lake',mask:0,freshwater:true};s.state.tiles.set(hexKey(lake),lake);
  return {s,c};
}
describe('08c physical settlements',()=>{
  it('reserves and commits ten; child starts at ten only upon arrival, with consistent mail and food',()=>{
    const {s,c}=settlers();s.step(12);const g=s.state.expeditions[0];expect(g.kind).toBe('settler');expect(g.people).toBe(10);
    expect(s.state.cities).toHaveLength(1);expect(s.state.settlementReservations[hexKey(g.target!)]).toBe(g.id);reconcile(s);
    until(s,()=>s.state.cities.length===2,40);
    const child=s.state.cities[1];expect(child.population).toBe(10);expect(child.foodDemand).toBe(10*C.FOOD_PER_POP);
    expect(s.getTile(child.center)!.productionRate.mail).toBe(10*C.MAIL_PER_POP);expect(nearFreshwater(s.state.tiles,child.center)).toBe(true);
    expect(s.state.settlementReservations).toEqual({});expect(s.state.populationLedger.settlementCharges).toBe(g.settlementWealthCost);
    expect(s.state.populationLedger.settlementRefunds).toBe(0);reconcile(s);expect(c.population).toBeLessThan(60);
  });
  it('occupied target cancels and refunds once only after physical return',()=>{
    const {s,c}=settlers();s.step(12);const g=s.state.expeditions[0];s.step(3);
    expect(g.progress>0||g.pos.q>0).toBe(true);const target=g.target!;
    s.getTile(target)!.building='station';s.step(.1);
    expect(s.state.settlementReservations).toEqual({});expect(g.status).toBe('returning');
    expect(s.state.populationLedger.settlementRefunds).toBe(0);
    until(s,()=>s.state.expeditionEvents.some(e=>e.action==='return'&&e.id===g.id),40);
    expect(s.state.cities).toHaveLength(1);expect(s.state.populationLedger.settlementRefunds).toBe(g.settlementWealthCost);
    expect(s.state.expeditionEvents.filter(e=>e.action==='cancel'&&e.id===g.id)).toHaveLength(1);reconcile(s);
  });
  it('rejects inaccessible freshwater and insufficient wealth or residents',()=>{
    const a=settlers();a.s.getTile(at(2))!.terrain='river';a.s.getTile(at(2))!.water={kind:'lake',mask:0,freshwater:true};a.s.step(12);expect(a.s.state.expeditions).toHaveLength(0);
    const b=settlers();b.c.wealth=0;b.s.step(12);expect(b.s.state.expeditions).toHaveLength(0);
    const d=settlers();d.c.population=35;d.s.step(12);expect(d.s.state.expeditions).toHaveLength(0);
  });
  it('competing centres cannot reserve overlapping sites; concurrent parties conserve residents',()=>{
    const {s,c}=settlers();const other={...structuredClone(c),id:'city-other',center:at(13),tiles:[at(13)]};
    s.state.cities.push(other);s.getTile(other.center)!.building='city_hall';s.getTile(other.center)!.cityId=other.id;
    s.state.populationLedger.initial+=other.population;s.step(12);
    expect(s.state.expeditions.filter(g=>g.kind==='settler')).toHaveLength(1);
    expect(Object.keys(s.state.settlementReservations)).toHaveLength(1);reconcile(s);
    const normal=new GameSimulation(42);const capital=normal.state.cities[0];capital.population=65;capital.housingCapacity=100;capital.wealth=300;capital.foodDeliveredThisMonth=30;capital.foodResilienceMonths=5;capital.settlerProgress=100;normal.state.populationLedger.initial=65;
    normal.step(12);
    expect(normal.state.expeditions.some(g=>g.kind==='adventurer')).toBe(true);
    expect(normal.state.expeditions.some(g=>g.kind==='settler')).toBe(true);reconcile(normal);
  });
});

it('08d protects all three bridge-free starter trails across 20 hydrology seeds, preserving freshwater, lakes and branches',()=>{
  for(let seed=30;seed<50;seed++){
    const s=new GameSimulation(seed,15,{coastal:seed%2===0}),h=s.state.cities[0].center;
    const routes=expeditionRoutes(s.state.tiles,h,s.isDiscovered);
    for(const target of [at(-3,1),at(-1,-3),at(3,-2)]){
      const path=routes.get(hexKey(target))?.path;
      expect(path,`seed ${seed}: ${hexKey(target)}`).toBeDefined();
      expect(s.previewRoadRoute(path!,'trail').ok,`seed ${seed}: legal trail`).toBe(true);
    }
    expect(nearFreshwater(s.state.tiles,h)).toBe(true);
    expect([...s.state.tiles.values()].some(t=>t.water?.kind==='lake')).toBe(true);
    expect([...s.state.tiles.values()].some(t=>t.water?.kind==='river'&&[0,1,2,3,4,5].filter(d=>t.water!.mask&(1<<d)).length>=3)).toBe(true);
  }
});

it('reveals exactly three rings at physical town founding, not on reservation or departure',()=>{
  const {s,c}=strip();
  // Only the original corridor and one freshwater tile are observed; the
  // surrounding tiles exist but remain unknown until the party reaches town.
  const center=at(5);
  for(let q=1;q<=9;q++)for(let r=-4;r<=4;r++){
    const coord=at(q,r);
    if(hexDistance(center,coord)<=4&&!s.getTile(coord))s.state.tiles.set(hexKey(coord),makeTile(coord));
  }
  const lake=s.getTile(at(5,-1))!;
  lake.terrain='river';lake.water={kind:'lake',mask:0,freshwater:true};
  s.revealFromObservation(lake,0);
  c.population=60;c.housingCapacity=100;c.wealth=200;c.foodResilienceMonths=0;c.foodDeliveredThisMonth=25;
  c.settlerProgress=100;s.state.populationLedger.initial=60;
  s.step(12);
  const group=s.state.expeditions.find(g=>g.kind==='settler')!;
  expect(group.target).toEqual(center);expect(s.state.cities).toHaveLength(1);
  expect(s.isDiscovered(at(8))).toBe(false);expect(s.isDiscovered(at(9))).toBe(false);
  // Stop just short of arrival; reservation has not surveyed the site.
  until(s,()=>!!group.nextPos&&hexKey(group.nextPos)===hexKey(center)&&group.progress>.9,30);
  expect(s.state.cities).toHaveLength(1);expect(s.isDiscovered(at(8))).toBe(false);
  const before=new Set(Object.keys(s.state.discovered)),revision=s.state.discoveryRevision;
  until(s,()=>s.state.cities.length===2,1);
  const survey=s.state.expeditionEvents.find(e=>e.action==='found'&&e.id===group.id)!;
  const disk=[...s.state.tiles.values()].filter(t=>hexDistance(t,center)<=C.SETTLEMENT_DISCOVERY_RADIUS);
  expect(disk).toHaveLength(37);
  expect(disk.every(t=>s.isDiscovered(t))).toBe(true);
  expect(survey.revealed).toContain('8,0');
  expect(s.isDiscovered(at(9))).toBe(false);
  for(const key of Object.keys(s.state.discovered))if(!before.has(key))expect(hexDistance(s.state.tiles.get(key)!,center)).toBeLessThanOrEqual(3);
  expect(s.state.discoveryRevision).toBeGreaterThan(revision);
  expect(s.getKnownTile(at(8))).toBeDefined();reconcile(s);
});
