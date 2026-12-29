import {describe,it,expect} from 'vitest';
import {GameSimulation,CONFLICT_CONFIG,directionBetween,generateCamps,hexDistance,hexKey,expeditionRoutes} from '../src/index.js';

describe('09a optional camps',()=>{
  it('leaves peaceful worlds and legacy saves unchanged',()=>{
    const a=new GameSimulation(42,12),b=new GameSimulation(42,12,{mode:'peaceful'});
    a.simulateMonths(120);b.simulateMonths(120);
    expect(b.state).toEqual(a.state);
    expect(GameSimulation.fromSnapshot(a.snapshot()).mode).toBe('peaceful');
  });
  it('seeds deterministic reachable camps after grace, persists independently of title',()=>{
    const a=new GameSimulation(42,24,{mode:'conflict'}),b=new GameSimulation(42,24);
    expect(a.state.tiles).toEqual(b.state.tiles);expect(a.state.cities).toEqual(b.state.cities);
    a.state.monthIndex=11;generateCamps(a.state);expect(a.state.conflict!.camps).toHaveLength(0);
    for(let m=12;m<60;m++){a.state.monthIndex=m;generateCamps(a.state);}
    expect(a.state.conflict!.camps.length).toBeGreaterThan(0);
    for(const c of a.state.conflict!.camps){
      const city=a.state.cities.find(x=>x.id===c.eligibleCityId)!;
      expect(hexDistance(c.pos,city.center)).toBeGreaterThanOrEqual(CONFLICT_CONFIG.minRange);
      expect(expeditionRoutes(a.state.tiles,city.center,p=>hexDistance(p,city.center)<=15).has(hexKey(c.pos))).toBe(true);
      expect(a.knownCamps).toHaveLength(0);
    }
    const restored=GameSimulation.fromSnapshot(JSON.parse(JSON.stringify(a.snapshot())));
    expect(restored.snapshot()).toEqual(a.snapshot());
    const corrupt=a.snapshot();corrupt.state.conflict!.camps[0].id='bad';
    expect(()=>GameSimulation.fromSnapshot(corrupt)).toThrow();
  });
});

import {stepScouts,hexDisk,observeCamps} from '../src/index.js';
describe('09b physical scout',()=>{
  it('alerts before return, does not reveal player terrain and confirms exactly once',()=>{
    const sim=new GameSimulation(42,12,{mode:'conflict'}),s=sim.state,c=s.conflict!,city=s.cities[0];
    for(const t of s.tiles.values()){t.terrain='plains';delete t.water;t.roadMask=0;t.roadSurface='none';}
    const home={q:city.center.q+6,r:city.center.r},near={q:city.center.q+1,r:city.center.r};
    c.camps.push({id:'camp-1',pos:home,eligibleCityId:city.id,phase:'dormant',foundedMonth:12,nextAction:0});c.nextId=2;
    stepScouts(s,.025);const g=c.scouts[0];expect(g.pos).toEqual(home);expect(c.alerts).toHaveLength(0);
    // Seed a lawful observed approach for the return-leg fixture.
    g.pos=near;delete g.nextPos;g.path=[];g.entry=-1;for(const p of hexDisk(home,8))if(s.tiles.has(hexKey(p)))g.known[hexKey(p)]=true;
    const discovery={...s.discovered};stepScouts(s,.025);
    expect(c.alerts[0].reported).toBe(false);expect(c.camps[0].phase).toBe('scouting');
    const restored=GameSimulation.fromSnapshot(JSON.parse(JSON.stringify(sim.snapshot())));
    for(let i=0;i<500;i++){s.elapsedSeconds+=.025;restored.state.elapsedSeconds+=.025;stepScouts(s,.025);stepScouts(restored.state,.025);}
    expect(c.camps[0].phase).toBe('reported');expect(c.scouts).toHaveLength(0);expect(c.alerts).toHaveLength(1);expect(c.alerts[0].reported).toBe(true);
    expect(s.discovered).toEqual(discovery);expect(restored.state.conflict).toEqual(c);
  });
});

import {receiveDefence,defenceNeed,stepTraining,INFANTRY} from '../src/index.js';
import {orderFixture,buy,order,until,WOOD,B} from './orderFixtures.js';
describe('09c civic supply',()=>{
  it('conserves partial supplies and residents, with no free recruiting or food diversion',()=>{
    const sim=new GameSimulation(42,12,{mode:'conflict'}),s=sim.state,c=s.conflict!,city=s.cities[0];
    city.population=30;const before=city.population;
    c.alerts.push({id:'alert-1',cityId:city.id,campId:'camp-2',observed:city.center,reported:false,at:0});
    expect(defenceNeed(s,city,'wood')).toBe(60);
    expect(receiveDefence(s,city,'food',100)).toBe(0);
    expect(receiveDefence(s,city,'wood',70)).toBe(60);
    expect(receiveDefence(s,city,'stone',10)).toBe(10);
    stepTraining(s);expect(c.defence[city.id].training).toHaveLength(1);expect(city.population).toBe(before-1);
    stepTraining(s);expect(c.defence[city.id].training).toHaveLength(1);
    expect(receiveDefence(s,city,'stone',20)).toBe(20);stepTraining(s);
    expect(city.population).toBe(before-3);expect(c.infantry).toHaveLength(0);
    s.elapsedSeconds+=INFANTRY.trainingSeconds;stepTraining(s);
    expect(c.infantry).toHaveLength(3);expect(c.defence[city.id].consumed).toEqual({wood:60,stone:30});
    expect(city.population+c.infantry.length).toBe(before);expect(defenceNeed(s,city,'wood')).toBe(0);
  });
  it('real overdelivery allocates only emergency quota, credits precisely one payment',()=>{
    const sim=orderFixture('dirt',{mode:'conflict'}),s=sim.state,c=s.conflict!,city=s.cities[1];city.population=19;
    c.alerts.push({id:'alert-1',cityId:city.id,campId:'fixture',observed:B,reported:false,at:0});
    receiveDefence(s,city,'wood',19);
    const v=buy(sim,'donkey',WOOD);order(sim,v,WOOD,B,'wood');until(sim,()=>v.state==='idle');
    const d=s.cargoHistory[0];
    expect(d.lots.find(l=>d.settlement!.some(x=>x.lotId===l.id&&x.purpose==='defence'))?.units).toBe(1);
    expect(d.credits.reduce((n,x)=>n+x.amount,0)).toBe(d.payout);
    expect(c.defence[city.id].wood).toBe(20);expect(s.metrics.totalRevenue).toBe(d.payout);
  });
});

import {stepInfantry,type Infantry} from '../src/index.js';
describe('09d autonomous infantry',()=>{
  it('musters once after report; three trained defenders defeat a two-unit wave with a possible casualty',()=>{
    const sim=new GameSimulation(42,12,{mode:'conflict'}),s=sim.state,c=s.conflict!,city=s.cities[0];
    city.population=40;
    const home={q:city.center.q+6,r:city.center.r};
    for(const t of s.tiles.values()){t.terrain='plains';delete t.water;t.roadMask=0;t.roadSurface='none';s.discovered[hexKey(t)]=true;}
    c.camps.push({id:'camp-1',pos:home,eligibleCityId:city.id,foundedMonth:12,phase:'reported',targetCityId:city.id,known:{...s.discovered},nextAction:0});c.nextId=2;
    c.alerts.push({id:'alert-2',cityId:city.id,campId:'camp-1',observed:home,reported:true,at:0});c.nextId=3;
    receiveDefence(s,city,'wood',60);receiveDefence(s,city,'stone',30);stepTraining(s);
    stepInfantry(s,.025);expect(c.infantry).toHaveLength(0);expect(c.camps[0].phase).toBe('muster');
    s.elapsedSeconds=INFANTRY.trainingSeconds;stepTraining(s);expect(c.infantry).toHaveLength(3);
    for(let i=0;i<5000;i++){s.elapsedSeconds+=.025;const before=c.confirmedRaids;stepInfantry(s,.025);if(c.confirmedRaids>before)c.infantry.find(u=>u.faction==='city')!.health=40;}
    expect(c.confirmedRaids).toBe(1);expect(c.rebelDeaths).toBe(2);expect(c.infantry.some(u=>u.faction==='rebel')).toBe(false);
    expect(c.cityDeaths).toBeGreaterThanOrEqual(1);expect(c.cityDeaths).toBeLessThan(3);
    expect(c.infantry.length+c.cityDeaths).toBe(3);
    expect(c.alerts).toHaveLength(0);
  });
});

describe('09e infrastructure damage',()=>{
  it('a finite raid destroys reciprocal road links; paid repairs restore them without duplicated cash',()=>{
    const sim=orderFixture('dirt',{mode:'conflict'}),s=sim.state,c=s.conflict!,city=s.cities[1];
    c.camps.push({id:'camp-1',pos:WOOD,eligibleCityId:city.id,targetCityId:city.id,phase:'raid',foundedMonth:12,nextAction:100,known:{}});c.nextId=2;
    c.infantry.push({id:'infantry-2',kind:'infantry',faction:'rebel',homeId:'camp-1',pos:WOOD,health:100,progress:0,entry:-1,path:[],nextPlan:0,status:'moving',known:{}});
    s.discovered[hexKey(WOOD)]=true;s.discovered[hexKey(B)]=true;
    for(let i=0;i<160;i++){s.elapsedSeconds+=.025;stepInfantry(s,.025);observeCamps(s);}
    const d=Object.values(c.damage).find(d=>d.type==='road'&&d.integrity===0)!;
    expect(d).toBeDefined();expect(d.playerOwned).toBe(true);
    const a=sim.getTile(d.pos)!,b=sim.getTile(d.other!)!;
    const dir=directionBetween(a,b);expect(a.roadMask&(1<<dir)).toBe(0);expect(b.roadMask&(1<<((dir+3)%6))).toBe(0);
    c.infantry=[];d.seen=true;const money=s.playerMoney;
    const result=sim.repairInfrastructure(d.id);expect(result.ok).toBe(true);
    expect(s.playerMoney).toBe(money-result.cost!);expect(a.roadMask&(1<<dir)).not.toBe(0);expect(b.roadMask&(1<<((dir+3)%6))).not.toBe(0);
    expect(sim.repairInfrastructure(d.id).ok).toBe(false);
  });
});

describe('09f counterattack and garrison',()=>{
  it('uses observed trail, physically clears camp once and returns living defender without reward',()=>{
    const sim=new GameSimulation(42,12,{mode:'conflict'}),s=sim.state,c=s.conflict!,city=s.cities[0];
    city.population=40;const start={...city.center},site={q:start.q+6,r:start.r};
    for(const t of s.tiles.values()){t.terrain='plains';delete t.water;t.roadMask=0;t.roadSurface='none';}
    c.camps.push({id:'camp-1',pos:site,eligibleCityId:city.id,phase:'ended',foundedMonth:12,nextAction:500});c.nextId=2;
    c.alerts.push({id:'alert-2',cityId:city.id,campId:'camp-1',observed:{q:start.q+4,r:start.r},reported:true,at:0});c.nextId=3;
    receiveDefence(s,city,'wood',20);receiveDefence(s,city,'stone',10);stepTraining(s);s.elapsedSeconds=12;stepTraining(s);
    c.alerts=[];const money=s.playerMoney;
    // Authorised friendly knowledge of trail, not camp tile.
    for(const p of hexDisk({q:start.q+2,r:start.r},2))if(s.tiles.has(hexKey(p)))s.discovered[hexKey(p)]=true;
    expect(s.discovered[hexKey(site)]).toBeUndefined();
    const g=c.infantry[0];expect(g.pos).toEqual(start);
    for(let i=0;i<2500;i++){
      s.elapsedSeconds+=.025;stepInfantry(s,.025);
      // Integration survey callback as used in GameSimulation fixed step.
      if(g.observedKey!==hexKey(g.pos)){g.observedKey=hexKey(g.pos);sim.revealFromObservation(g.pos,2);}
    }
    expect(c.clearedCamps).toBe(1);expect(c.camps).toHaveLength(0);expect(c.infantry).toHaveLength(1);
    expect(g.pos).toEqual(start);expect(s.playerMoney).toBe(money);expect(c.cooldowns[city.id]).toBeGreaterThan(s.monthIndex);
  });
});

import {companyFinancials,currentlyObserved,VEHICLE_DEFS,SIM_CONFIG} from '../src/index.js';
describe('09 owner playtest follow-up',()=>{
  function plainConflict(){
    const sim=new GameSimulation(42,12,{mode:'conflict'}),s=sim.state,c=s.conflict!,city=s.cities[0];
    for(const t of s.tiles.values()){t.terrain='plains';delete t.water;t.roadMask=0;t.roadSurface='none';}
    return {sim,s,c,city};
  }
  function addCamp(s:ReturnType<typeof plainConflict>,q:number){
    const pos={q:s.city.center.q+q,r:s.city.center.r};
    const camp={id:'camp-'+s.c.nextId++,pos,eligibleCityId:s.city.id,foundedMonth:12,phase:'dormant' as const,nextAction:9999};
    s.c.camps.push(camp);return camp;
  }
  it('warns the nearest explored town as soon as a distant scout is visible, without revealing its camp or triggering a raid',()=>{
    const f=plainConflict(),{sim,s,c,city}=f,camp=addCamp(f,8);
    const pos={q:city.center.q+5,r:city.center.r},nextPos={q:city.center.q+6,r:city.center.r};
    camp.nextAction=0;stepScouts(s,.025);
    const g=c.scouts[0];expect(c.alerts).toHaveLength(0);
    g.pos=pos;g.nextPos=nextPos;g.progress=.2;g.known[hexKey(pos)]=true;g.known[hexKey(nextPos)]=true;
    // Explored, but not under immediate observer vision.
    sim.revealFromObservation(pos,0);delete s.discovered[hexKey(nextPos)];
    expect(currentlyObserved(s,pos)).toBe(false);
    expect(sim.knownScouts[0]).toMatchObject({id:g.id,pos,nextPos:undefined,progress:0});
    stepScouts(s,.025);
    expect(c.alerts).toHaveLength(1);expect(sim.cityWarning(city.id)).toBe(true);
    expect(sim.civicDefence(city.id)?.woodNeed).toBeGreaterThan(0);
    expect(c.alerts[0]).toMatchObject({cityId:city.id,observed:pos,reported:false});
    expect(g.targetCityId).toBeUndefined();expect(g.returning).toBe(false);
    expect(sim.knownCamps).toHaveLength(0);expect(s.discovered[hexKey(camp.pos)]).toBeUndefined();
    expect(c.confirmedRaids).toBe(0);
    for(let i=0;i<10;i++)stepScouts(s,.025);
    expect(c.alerts).toHaveLength(1);expect(c.confirmedRaids).toBe(0);
    g.pos=nextPos;delete g.nextPos;expect(sim.knownScouts).toHaveLength(0);
  });
  it('alerts on camp exploration before any scout leaves, sends a funded defender, clears the camp and returns',()=>{
    const f=plainConflict(),{sim,s,c,city}=f,camp=addCamp(f,6);
    expect(sim.cityWarning(city.id)).toBe(false);
    for(let q=1;q<=5;q++)sim.revealFromObservation({q:city.center.q+q,r:city.center.r},0);
    // This is the same discovery callback used by an exploring adventurer.
    sim.revealFromObservation({q:city.center.q+5,r:city.center.r},1);
    sim.step(CONFLICT_CONFIG.observationSeconds);
    expect(c.scouts).toHaveLength(0);expect(c.confirmedRaids).toBe(0);
    expect(sim.knownCamps[0]?.pos).toEqual(camp.pos);
    expect(c.alerts).toHaveLength(1);
    expect(c.alerts[0]).toMatchObject({campLocated:true,cityId:city.id,reported:false});
    expect(sim.civicDefence(city.id)?.stoneNeed).toBeGreaterThan(0);
    const cash=s.playerMoney;
    expect(sim.buildInfantry(city.center)).toEqual({ok:true,cost:INFANTRY.recruitCost});
    expect(s.playerMoney).toBe(cash-INFANTRY.recruitCost);
    sim.step(60);
    expect(c.clearedCamps).toBe(1);expect(c.camps).toHaveLength(0);
    expect(sim.cityWarning(city.id)).toBe(false);expect(c.infantry).toHaveLength(1);
    expect(c.infantry[0].pos).toEqual(city.center);
  });
  it('cash recruits consume cash and residents once, train without freight, survive save/load, and reconcile with the cash ledger',()=>{
    const {sim,s,c,city}=plainConflict(),cash=s.playerMoney,pop=city.population;
    expect(sim.cityWarning(city.id)).toBe(false);
    expect(INFANTRY.recruitCost).toBeGreaterThanOrEqual(VEHICLE_DEFS.donkey.cost*4);
    expect(sim.previewInfantryRecruitment(city.center)).toEqual({ok:true,cost:INFANTRY.recruitCost});
    const oldJson=sim.snapshot();delete oldJson.state.conflict!.paidRecruitmentSpent;
    expect(companyFinancials(GameSimulation.fromSnapshot(oldJson).state).defence).toBe(0);
    expect(sim.buildInfantry(city.center).ok).toBe(true);
    expect(city.population).toBe(pop-INFANTRY.residents);
    expect(c.defence[city.id].training).toHaveLength(1);expect(c.infantry).toHaveLength(0);
    expect(c.defence[city.id].consumed).toEqual({wood:0,stone:0});
    expect(s.metrics.totalRevenue).toBe(0);expect(s.playerMoney).toBe(cash-INFANTRY.recruitCost);
    expect(companyFinancials(s)).toMatchObject({defence:INFANTRY.recruitCost,netCashChange:-INFANTRY.recruitCost});
    expect(sim.buildInfantry(city.center)).toMatchObject({ok:false,reason:'Insufficient funds'});
    expect(c.defence[city.id].training).toHaveLength(1);
    const resumed=GameSimulation.fromSnapshot(JSON.parse(JSON.stringify(sim.snapshot())));
    sim.step(INFANTRY.trainingSeconds+.025);resumed.step(INFANTRY.trainingSeconds+.025);
    expect(resumed.snapshot()).toEqual(sim.snapshot());
    expect(c.infantry).toHaveLength(1);expect(c.infantry[0]).toMatchObject({faction:'city',homeId:city.id});
    const corrupted=sim.snapshot();corrupted.state.conflict!.paidRecruitmentSpent=-1;
    expect(()=>GameSimulation.fromSnapshot(corrupted)).toThrow();
  });
  it('blocks recruitment outside a known town hall, in peaceful mode, below the population floor and at the shared roster cap',()=>{
    const {sim,s,c,city}=plainConflict();
    const peace=new GameSimulation(42,12);
    expect(peace.buildInfantry(peace.state.cities[0].center).ok).toBe(false);
    expect(sim.buildInfantry({q:city.center.q+1,r:city.center.r}).ok).toBe(false);
    const money=s.playerMoney;city.population=INFANTRY.residentFloor;
    expect(sim.buildInfantry(city.center)).toMatchObject({ok:false,reason:'Not enough residents'});
    expect(s.playerMoney).toBe(money);
    const hall=sim.getTile(city.center)!;hall.buildingIntegrity=0;city.population=40;
    expect(sim.buildInfantry(city.center)).toMatchObject({ok:false,reason:'Town hall needs repair'});
    delete hall.buildingIntegrity;
    s.playerMoney=10000;
    for(let i=0;i<INFANTRY.cap;i++)expect(sim.buildInfantry(city.center).ok).toBe(true);
    const balance=s.playerMoney;
    expect(sim.buildInfantry(city.center)).toMatchObject({ok:false,reason:'Garrison is full'});
    expect(s.playerMoney).toBe(balance);
    expect(c.defence[city.id].training).toHaveLength(INFANTRY.cap);
  });
  it('keeps infantry at walking speed and projects rebel infantry everywhere explored without leaking their next hidden tile',()=>{
    const f=plainConflict(),{sim,s,c,city}=f,camp=addCamp(f,8);
    const pos={q:city.center.q+5,r:city.center.r},nextPos={q:city.center.q+6,r:city.center.r};
    sim.revealFromObservation(pos,0);delete s.discovered[hexKey(nextPos)];
    c.infantry.push({id:'infantry-'+c.nextId++,kind:'infantry',faction:'rebel',homeId:camp.id,pos,nextPos,progress:0,entry:-1,health:100,path:[],known:{},nextPlan:0,status:'moving'});
    expect(currentlyObserved(s,pos)).toBe(false);
    expect(sim.knownInfantry[0]).toMatchObject({pos,nextPos:undefined});
    delete c.infantry[0].nextPos;
    expect(sim.knownInfantry).toHaveLength(1);
    c.infantry[0].pos=nextPos;expect(sim.knownInfantry).toHaveLength(0);
    expect(INFANTRY.speed).toBeLessThanOrEqual(VEHICLE_DEFS.runner.speedHexPerSec*SIM_CONFIG.VEHICLE_SPEED_SCALE);
    expect(CONFLICT_CONFIG.scoutSpeed).toBeLessThanOrEqual(SIM_CONFIG.EXPEDITION_SPEED);
  });
});
