import {describe,it,expect} from 'vitest';
import {GameSimulation,hexKey,WaterRouter,waterSpeedMultiplier,wharfThroughput} from '../src/index.js';
import {orderFixture,A,B,MID,makeTile,until} from './orderFixtures.js';
describe('Ancient civil and maritime improvements',()=>{
  it('adds permanent housing capacity once after a timed in-place project',()=>{
    const s=new GameSimulation(42,15,{discovery:'all',geography:'legacy'});const c=s.state.cities[0];c.wealth=1000;c.population=c.housingCapacity-1;
    s.state.civTechsUnlocked.push('permanent_housing','urban_planning');s.state.civActiveResearch=null;
    c.foodResilienceMonths=12;c.foodDeliveredThisMonth=100;
    const capacity=c.housingCapacity,houses=c.houseCount;
    s.simulateMonths(1);
    expect(c.activeProject?.kind).toBe('house_upgrade');
    expect(c.housingCapacity).toBe(capacity);
    c.activeProject!.progressMonths=c.activeProject!.totalMonths-1;
    s.simulateMonths(1);
    expect(c.housingCapacity).toBe(capacity+12);expect(c.houseCount).toBe(houses);
    expect(GameSimulation.fromSnapshot(s.snapshot()).state.cities[0].housingCapacity).toBe(capacity+12);
  });
  it('separates sea and freshwater routes, upgrades dock storage and moves mixed cargo across sea',()=>{
    const s=orderFixture(),left={q:0,r:2},right={q:3,r:2},w1={q:1,r:2},w2={q:2,r:2};
    for(const t of [left,right,w1,w2])s.state.tiles.set(hexKey(t),makeTile(t));
    const a=s.getTile(w1)!,b=s.getTile(w2)!;
    for(const t of [a,b]){t.terrain='river';t.elevation=0;t.water={kind:'sea',freshwater:false,mask:0};}
    a.water!.mask=1;b.water!.mask=8;s.invalidateWaterRoutes();
    s.state.playerTechsUnlocked.push('coastal_ports','sailmaking');
    expect(s.buildCoastalPort(left,0).ok).toBe(true);expect(s.buildCoastalPort(right,3).ok).toBe(true);
    expect(s.buyVehicle('barge',left).ok).toBe(false);
    expect(s.previewRoute(left,right,'barge')).toBeNull();
    expect(s.previewRoute(left,right,'sailboat')).toEqual([w1,w2]);
    const v=s.buyVehicle('sailboat',left).vehicle!;
    expect(v).toBeDefined();
    s.getTile(left)!.stockpile.wood=7;s.getTile(left)!.stockpile.food=4;
    expect(s.assignBargeOrder(v.id,{repeat:false,stops:[{wharf:left,load:['wood','food'],unload:[]},{wharf:right,load:[],unload:['wood','food']}]}).ok).toBe(true);
    until(s,()=>v.state==='idle',100);
    expect(s.getTile(right)!.stockpile.wood).toBe(7);expect(s.getTile(right)!.stockpile.food).toBe(4);
    expect(s.state.metrics.totalRevenue).toBe(0);
    expect(wharfThroughput(s.state,left)?.capacity).toBe(240);
    expect(waterSpeedMultiplier(a,b,'barge')).toBeNull();expect(waterSpeedMultiplier(a,b,'sailboat')).toBe(1);
  });
});

it('reaches Ancient in a fresh regional game using real food deliveries and cash, not debug unlocks',()=>{
  const s=new GameSimulation(42,15,{mode:'peaceful'});
  const path=[A,{q:-1,r:0},{q:-2,r:1},{q:-3,r:1}];
  for(let i=1;i<path.length;i++)expect(s.connectHexes(path[i-1],path[i]).ok).toBe(true);
  const v=s.buyVehicle('donkey',path.at(-1)!).vehicle!;
  expect(s.assignOrder(v.id,{origin:path.at(-1)!,destination:A,cargo:'food',repeat:true}).ok).toBe(true);
  expect(s.researchSummary('player').age).toBe(1);
  for(let month=0;month<24&&s.researchSummary('player').age===1;month++){
    s.simulateMonths(1);
    for(const id of ['timber_bridges','surveying','warehousing'] as const)if(s.previewPlayerResearch(id).ok){
      const cash=s.state.playerMoney,cargo=s.researchSummary('player').lifetimeCargo,quote=s.previewPlayerResearch(id);
      expect(s.researchPlayerTech(id).ok).toBe(true);
      expect(s.state.playerMoney).toBe(cash-quote.cost!);expect(s.researchSummary('player').lifetimeCargo).toBe(cargo);
    }
  }
  expect(s.researchSummary('player').age).toBe(2);
  expect(s.researchSummary('player').lifetimeCargo).toBeGreaterThanOrEqual(25);
  expect(s.state.metrics.totalResearchSpent).toBe(355);
  expect(s.state.cargoHistory.length).toBeGreaterThan(0);
  expect(s.researchPlayerTech('improved_hulls').ok).toBe(false);
  console.log('fresh-seed-42',JSON.stringify({month:s.state.monthIndex,cargo:s.researchSummary('player').lifetimeCargo,cash:s.state.playerMoney,company:s.researchSummary('player').unlocked,nation:s.researchSummary('civ').unlocked}));
});

it('grandfathers existing bridge access and requires paid reinforcement for a new foot bridge',()=>{
  const s=new GameSimulation(42,15,{discovery:'all'});s.state.playerMoney=10000;
  const t=[...s.state.tiles.values()].find(t=>t.water?.kind==='river'&&t.water.mask===9)!;
  const a={q:t.q+1,r:t.r-1},b={q:t.q-1,r:t.r+1};
  for(const c of [a,b]){const tile=s.getTile(c)!;tile.water=undefined;tile.terrain='plains';tile.elevation=1;}
  const q=s.previewRoadRoute([a,t,b],'dirt');expect(q.ok).toBe(true);
  expect(s.buildRoadRoute([a,t,b],'dirt',q.cost).ok).toBe(true);expect(t.bridgeGrade).toBe('foot');
  expect(s.previewRoute(a,b,'donkey')).not.toBeNull();expect(s.previewRoute(a,b,'horse_cart')).toBeNull();
  const cash=s.state.playerMoney;expect(s.reinforceBridge(t).ok).toBe(false);expect(s.state.playerMoney).toBe(cash);
  delete t.bridgeGrade;expect(s.previewRoute(a,b,'horse_cart')).not.toBeNull();
  t.bridgeGrade='foot';s.state.playerTechsUnlocked.push('structural_carpentry');expect(s.reinforceBridge(t).ok).toBe(true);
  expect(s.state.playerMoney).toBe(cash-55);expect(s.previewRoute(a,b,'horse_cart')).not.toBeNull();
  expect(s.reinforceBridge(t).ok).toBe(false);
});
