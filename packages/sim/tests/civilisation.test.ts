import { describe, expect, it } from 'vitest';
import { GameSimulation, SIM_CONFIG as C, VEHICLE_DEFS, hexDistance, hexKey, directionBetween, hasEdge, oppositeDir, type City, type HexCoord } from '../src/index.js';
import { A, B, buy, order, orderFixture, makeTile, until } from './orderFixtures.js';

function frozenResearch() {
  const s = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy',legacySettlement:true});
  s.state.civActiveResearch = null;
  return s;
}
function stableFood(s: GameSimulation, surplus: number) {
  const c = s.state.cities[0];
  c.population = (C.FOOD_BASE_PRODUCTION + c.houseCount * C.FOOD_PRODUCTION_PER_HOUSE) / C.FOOD_PER_POP;
  c.housingCapacity = c.population;
  // Force exact equality without relying on rounded division.
  c.foodDeliveredThisMonth = c.population * C.FOOD_PER_POP - (C.FOOD_BASE_PRODUCTION + c.houseCount * C.FOOD_PRODUCTION_PER_HOUSE) + surplus;
  return c;
}
function projectFixture(kind: 'house'|'workshop'|'farm'|'public_road') {
  const s = frozenResearch(), c = s.state.cities[0];
  c.population = kind === 'house' ? 30 : 20;
  c.housingCapacity = kind === 'house' ? 34 : 100;
  c.houseCount = kind === 'workshop' ? 3 : 2;
  c.wealth = 100;
  if (kind === 'farm') for (const t of s.state.tiles.values()) {
    if (t.building === 'farm') t.building = 'none';
  }
  return { s, c };
}
describe('05 established civilisation rules', () => {
  it('banks two months per twelve positive-surplus months, capped; equality is not surplus', () => {
    const s = frozenResearch(), c = s.state.cities[0];
    c.foodResilienceMonths = 0;
    for (let m = 0; m < C.MONTHS_PER_YEAR; m++) {
      stableFood(s, 1); s.simulateMonths(1);
      // Keep this isolated from AI construction changing the food inputs.
    }
    expect(c.foodResilienceMonths).toBeCloseTo(C.RESILIENCE_PER_SURPLUS_YEAR, 10);
    stableFood(s, 0); s.simulateMonths(1);
    expect(c.foodLastSurplus).toBe(0);
    expect(c.foodResilienceMonths).toBeCloseTo(2, 10);
    c.foodResilienceMonths = C.DEFAULT_RESILIENCE_CAP - 0.05;
    stableFood(s, 1); s.simulateMonths(1);
    expect(c.foodResilienceMonths).toBe(C.DEFAULT_RESILIENCE_CAP);
    s.state.civTechsUnlocked.push('granaries');
    stableFood(s, 1); s.simulateMonths(1);
    expect(c.foodResilienceCap).toBe(C.DEFAULT_RESILIENCE_CAP + C.GRANARIES_RESILIENCE_BONUS);
    expect(c.foodResilienceMonths).toBeGreaterThan(C.DEFAULT_RESILIENCE_CAP);
  });

  it('independent development is deterministic, and does not debit or require the player', () => {
    const a = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy',legacySettlement:true}), b = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy',legacySettlement:true});
    a.simulateMonths(144); b.simulateMonths(144, 0.3);
    expect(a.state.monthIndex).toBe(144);
    expect(a.state.cities).toEqual(b.state.cities);
    expect(a.state.civTechsUnlocked).toEqual(b.state.civTechsUnlocked);
    expect(a.state.civTechsUnlocked.length).toBeGreaterThan(0);
    expect(a.state.cities[0].population).toBeGreaterThan(26);
    expect(a.state.playerMoney).toBe(C.STARTING_MONEY);
    expect(a.state.metrics.totalDeliveries).toBe(0);
  });

  it('a fully supplied AI house takes six progress months instead of twelve', () => {
    const base=projectFixture('house'), assist=projectFixture('house');
    for(const {s} of [base,assist]) s.simulateMonths(1);
    const p=assist.c.activeProject!;
    p.delivered.wood=p.quota.wood!;
    const original=base.c.activeProject!;
    assist.s.simulateMonths(5); base.s.simulateMonths(5);
    expect(p.progressMonths).toBe(10);
    expect(original.progressMonths).toBe(5);
    assist.s.simulateMonths(1);base.s.simulateMonths(1);
    expect(assist.s.getTile(p.targetCoord)!.building).toBe('house');
    expect(base.c.activeProject?.id).toBe(original.id);
  });

  it('ordinary transport spending cannot select or instantly complete a city project; cargo assists an existing AI house', () => {
    const s = frozenResearch(), c = s.state.cities[0];
    c.population = 30; c.wealth = 100;
    const wood = {q:-1,r:-3}, path = [A,{q:0,r:-1},{q:0,r:-2},{q:-1,r:-2},wood];
    for (let i=1;i<path.length;i++) expect(s.connectHexes(path[i-1],path[i]).ok).toBe(true);
    const v = buy(s,'donkey',wood);
    const before = s.state.playerMoney;
    s.simulateMonths(1);
    const p = c.activeProject!;
    expect(p.kind).toBe('house');
    expect(p.progressMonths).toBe(0);
    expect(s.getTile(p.targetCoord)!.building).toBe('none');
    expect(s.state.playerMoney).toBeCloseTo(before - Math.round(VEHICLE_DEFS.donkey.upkeepPerMonth));
    expect(s.buildStation(p.targetCoord).ok).toBe(false);
    expect(c.activeProject).toBe(p);
    order(s,v,wood,A,'wood',true);
    until(s,()=>v.tripsCompleted===1,40);
    expect(c.activeProject).toBe(p);
    expect(p.delivered.wood).toBeGreaterThan(0);
    expect(c.totalDeliveriesReceived).toBe(s.state.metrics.totalUnitsDelivered.wood);
    expect(v.totalEarned).toBe(s.state.metrics.totalRevenue);
    const progress = p.progressMonths;
    expect(progress).toBeGreaterThan(0);
    expect(progress).toBeLessThan(p.totalMonths);
    until(s,()=>c.activeProject?.id!==p.id, 160);
    expect(s.getTile(p.targetCoord)!.building).toBe('house');
  });

  it.each(['house','workshop','farm','public_road'] as const)('AI selects and completes %s on its own budget and elapsed time', kind => {
    const {s,c}=projectFixture(kind);
    const wealth=c.wealth, cash=s.state.playerMoney;
    const costs={house:C.HOUSE_PROJECT_WEALTH, workshop:C.WORKSHOP_PROJECT_WEALTH, farm:C.FARM_PROJECT_WEALTH, public_road:C.PUBLIC_ROAD_WEALTH_COST};
    s.simulateMonths(1);
    const p=c.activeProject!;
    expect(p.kind).toBe(kind);
    expect(c.wealth).toBeCloseTo(wealth+c.population*C.WEALTH_PER_POP+c.workshopCount*C.WEALTH_PER_WORKSHOP-costs[kind]);
    expect(p.progressMonths).toBe(0);
    expect(s.getTile(p.targetCoord)!.building).toBe('none');
    s.simulateMonths(p.totalMonths-1);
    expect(c.activeProject?.id).toBe(p.id);
    expect(p.progressMonths).toBe(p.totalMonths-1);
    s.simulateMonths(1);
    expect(c.activeProject).toBeNull();
    expect(s.state.playerMoney).toBe(cash);
    const t=s.getTile(p.targetCoord)!;
    if(kind==='public_road'){
      const dir=directionBetween(p.roadFromCoord!,p.targetCoord);
      expect(t.roadOwner).toBe('public');
      expect(hasEdge(t.roadMask,oppositeDir(dir))).toBe(true);
      expect(hasEdge(s.getTile(p.roadFromCoord!)!.roadMask,dir)).toBe(true);
    } else {
      expect(t.building).toBe(kind);
      if(kind==='farm') expect(t.productionRate.food).toBe(C.FARM_PRODUCTION_RATE);
      else expect(t.cityId).toBe(c.id);
    }
  });
});

describe('05 prototype assumptions (not final balancing)', () => {
  it('proportional shortage uses resilience first, then declines population', () => {
    const s=frozenResearch(), c=s.state.cities[0];
    c.population=60; c.housingCapacity=60; c.foodResilienceMonths=1;
    const start=c.population;
    s.simulateMonths(1);
    const severity=Math.min(1,Math.abs(c.foodLastSurplus)/Math.max(C.MIN_SHORTAGE_DEMAND,c.foodDemand));
    expect(c.foodResilienceMonths).toBeCloseTo(1-severity);
    expect(c.population).toBe(start);
    c.foodResilienceMonths=0.01;
    s.simulateMonths(1);
    expect(c.foodResilienceMonths).toBe(0);
    expect(c.population).toBe(start-C.POP_DECLINE_PER_MONTH);
  });

  it('overlap display chooses nearest (first on ties); both cities avoid foreign territory for new projects', () => {
    const s=frozenResearch(), c=s.state.cities[0];
    const center={q:5,r:0};
    const other: City={...structuredClone(c),id:'city-other',name:'Other',center,tiles:[center],wealth:0,activeProject:null};
    s.state.cities.push(other);
    s.state.tiles.set(hexKey(center),makeTile(center,'city_hall',other.id));
    expect(s.territoryOwnerAt({q:2,r:0})?.id).toBe(c.id);
    expect(s.territoryOwnerAt({q:3,r:0})?.id).toBe(other.id);
    other.center={q:4,r:0};
    expect(s.territoryOwnerAt({q:2,r:0})?.id).toBe(c.id);
    other.center=center;
    // First preferred east tile is within foreign territory even though closer to capital.
    c.population=30;c.wealth=100;s.simulateMonths(1);
    expect(c.activeProject).not.toBeNull();
    expect(hexDistance(c.activeProject!.targetCoord,center)).toBeGreaterThan(C.TERRITORY_RADIUS);
  });

  it('settlement center and starter house avoid foreign territory and existing reservations', () => {
    const s=frozenResearch(), c=s.state.cities[0];
    c.population=60;c.housingCapacity=100;c.wealth=200;c.settlerProgress=C.SETTLER_PROGRESS_GOAL;
    // Only candidate settlement center. First neighbour toward old city is foreign.
    const site={q:5,r:0};
    for(const t of s.state.tiles.values()) if(t.building==='none') t.terrain='forest';
    s.getTile(site)!.terrain='plains';
    const foreign={q:4,r:0}, reserved={q:6,r:0};
    s.getTile(foreign)!.terrain='plains';s.getTile(reserved)!.terrain='forest';
    // A real existing construction reservation; no progress until after this month.
    c.activeProject={id:'reserved',kind:'farm',targetCoord:reserved,totalMonths:100,progressMonths:0,quota:{},delivered:{}};
    s.simulateMonths(1);
    expect(s.state.cities.length).toBe(2);
    const founded=s.state.cities[1];
    expect(founded.center).toEqual(site);
    expect(hexDistance(founded.center,c.center)).toBeGreaterThan(C.TERRITORY_RADIUS);
    for(const t of founded.tiles) {
      expect(hexDistance(t,c.center)).toBeGreaterThan(C.TERRITORY_RADIUS);
      expect(t).not.toEqual(reserved);
    }
    expect(founded.houseCount).toBe(1);
    expect(s.getTile(site)!.stockpile.mail).toBe(C.NEW_CITY_STARTER_MAIL);
    expect(s.state.playerMoney).toBe(C.STARTING_MONEY);
  });

  it('a project already underway cannot complete into newly foreign territory',()=>{
    const s=frozenResearch(),c=s.state.cities[0],target={q:1,r:0};
    c.activeProject={id:'old',kind:'house',targetCoord:target,totalMonths:1,progressMonths:0,quota:{},delivered:{}};
    const other={...structuredClone(c),id:'other',center:{q:5,r:0},tiles:[],activeProject:null,wealth:0};
    s.state.cities.push(other);
    s.simulateMonths(1);
    expect(s.getTile(target)!.building).toBe('none');
    expect(c.activeProject).toBeNull();
  });

  it('all five roster entries charge configured upkeep when cash covers it',()=>{
    const s=orderFixture('cobble');
    const vs=(Object.keys(VEHICLE_DEFS) as (keyof typeof VEHICLE_DEFS)[]).filter(k=>k!=='barge'&&k!=='sailboat').map(k=>buy(s,k,A));
    const cash=s.state.playerMoney;
    s.simulateMonths(1);
    const total=vs.reduce((acc,v)=>{
      const raw=VEHICLE_DEFS[v.kind].upkeepPerMonth*C.UPKEEP_SCALE;
      const upkeep=Math.round(raw);
      expect(v.operating.upkeep.rawAssessed).toBeCloseTo(raw);
      expect(v.totalUpkeepPaid).toBeCloseTo(upkeep);
      return acc+upkeep;
    },0);
    expect(s.state.playerMoney).toBeCloseTo(cash-total);
    expect(s.state.metrics.totalUpkeepSpent).toBeCloseTo(total);
  });
  it('mail grows by population at halls and pays only for real cross-city delivery',()=>{
    const s=orderFixture(),a=s.state.cities[0],b=s.state.cities[1],hall=s.getTile(A)!;
    const initial=hall.stockpile.mail,pop=a.population;
    s.simulateMonths(1);
    expect(hall.stockpile.mail).toBeCloseTo(initial+pop*C.MAIL_PER_POP);
    const v=buy(s,'runner',A);
    expect(s.assignOrder(v.id,{origin:A,destination:A,cargo:'mail',repeat:false}).ok).toBe(false);
    order(s,v,A,B,'mail');
    until(s,()=>v.tripsCompleted===1);
    expect(b.totalDeliveriesReceived).toBe(s.state.metrics.totalUnitsDelivered.mail);
    expect(v.totalEarned).toBe(s.state.metrics.totalRevenue);
  });
});
