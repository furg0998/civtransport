import { describe,it,expect } from 'vitest';
import { cargoFatigueMultiplier,advanceStamina,enduranceSpeeds,travelEndurance,travelEnduranceSpeed,arrivalEndurance,edgeTraversalCost,TERRAIN_FATIGUE,ENDURANCE_PROFILES, hexKey } from '../src/index.js';
import { orderFixture, buy, order, until, A, B, makeTile } from './orderFixtures.js';

describe('06a endurance',()=>{
  it('peak runner beats horse on plains; runner and horse reach sustainable floor at configured distances',()=>{
    const s=orderFixture(), a=s.getTile(A)!,b=s.getTile({q:1,r:0})!;
    const cost=(k:'runner'|'horse')=>edgeTraversalCost(a,b,k,[]);
    expect(enduranceSpeeds('runner',1,cost('runner')).free).toBeGreaterThan(enduranceSpeeds('horse',1,cost('horse')).free);
    expect(advanceStamina('runner',1,1,4,'plains',1)).toBe(0);
    expect(advanceStamina('horse',1,1,15,'plains',1)).toBe(0);
    expect(advanceStamina('horse',1,1,7.5,'hills',1)).toBe(0);
    expect(advanceStamina('runner',1,1,.5,'hills',1)).toBe(.75);
    expect(advanceStamina('runner',1,1,1,'hills',1)).toBe(.5);
    expect(advanceStamina('runner',.5,1,2,'plains',1)).toBe(0);
    for(const [t,w] of Object.entries(TERRAIN_FATIGUE)) expect(advanceStamina('runner',1,1,.5,t as keyof typeof TERRAIN_FATIGUE,10)).toBeCloseTo(1-.5*w/4);
  });
  it('traffic recovery differs from terrain slowness; stationary and constant profiles',()=>{
    const {sustainable}=enduranceSpeeds('runner',.4,1.45);
    expect(advanceStamina('runner',.4,1,sustainable/2,'hills',1.45,true)).toBeCloseTo(.4+1/12);
    expect(advanceStamina('runner',.4,1,sustainable/2,'hills',1.45,false)).toBeLessThan(.4);
    expect(advanceStamina('runner',0,3,0,'hills',1.45,true)).toBe(.5);
    expect(advanceStamina('runner',0,6,0,'plains',1)).toBe(1);
    for(const kind of ['donkey','ox_cart'] as const) expect(advanceStamina(kind,1,1,20,'hills',1)).toBe(1);
    expect(ENDURANCE_PROFILES.horse_cart.endurance).toBe(20);
  });
  it('actual movement consumes accepted destination terrain distance, including partial hill edge',()=>{
    const run=(terrain:'hills'|'plains')=>{
      const s=orderFixture(),dest={q:6,r:0};
      const tiles=Array.from({length:7},(_,q)=>({...makeTile({q,r:0},q===0||q===6?'city_hall':'none',q===0?'city-a':q===6?'city-b':null),terrain,elevation:terrain==='hills'?2:1}));
      s.state.tiles=new Map(tiles.map(t=>[hexKey(t),t]));
      s.state.cities[0].tiles=[A];s.state.cities[1].center=dest;s.state.cities[1].tiles=[dest];
      tiles[0].stockpile.stone=2;
      for(let i=1;i<tiles.length;i++)expect(s.connectHexes(tiles[i-1],tiles[i],false,'dirt').ok).toBe(true);
      const v=buy(s,'runner',A);order(s,v,A,dest,'stone');until(s,()=>v.cargoAmount>0);
      until(s,()=>v.edgeProgress>=.5);
      expect(v.stamina).toBeCloseTo(1-v.edgeProgress*TERRAIN_FATIGUE[terrain]/4,7);
      const floorAt=terrain==='hills'?2:4;
      until(s,()=>v.pos.q===floorAt);
      expect(v.stamina).toBeCloseTo(0,7);
      expect(v.actualSpeed).toBeGreaterThan(0);
      return s.state.elapsedSeconds;
    };
    expect(run('hills')).toBeGreaterThan(0);expect(run('plains')).toBeGreaterThan(0);
  });
  it('empty travel recovers, loaded recovery is latched, and actual arrival grants 25 percentage points once',()=>{
    let state={stamina:.1,recovering:false};
    state=travelEndurance('runner',state,false,3,1,'hills',1);
    expect(state.stamina).toBeCloseTo(.6);expect(state.recovering).toBe(true);
    expect(travelEnduranceSpeed('runner',state,true,1)).toBe(enduranceSpeeds('runner',.6,1).sustainable);
    expect(travelEnduranceSpeed('runner',state,false,1)).toBe(enduranceSpeeds('runner',1,1).free);
    state=travelEndurance('runner',state,true,3,1,'hills',1);
    expect(state).toEqual({stamina:1,recovering:false});
    expect(travelEnduranceSpeed('runner',state,true,1)).toBe(enduranceSpeeds('runner',1,1).free);
    expect(arrivalEndurance('runner',{stamina:.2,recovering:false})).toEqual({stamina:.45,recovering:true});
    const sim=orderFixture(),v=buy(sim,'runner',A);
    order(sim,v,A,B,'mail',true);until(sim,()=>v.cargoAmount>0);
    let previous=v.stamina;
    while(v.state==='to_destination'){previous=v.stamina;sim.step(.025);}
    expect(v.state).toBe('unloading');expect(v.stamina).toBeCloseTo(Math.min(1,previous-v.actualSpeed*.025*cargoFatigueMultiplier(v.kind,'mail',v.cargoAmount,[])/4+.25),6);
    const atArrival=v.stamina;
    order(sim,v,A,B,'mail',true);
    expect(v.stamina).toBe(atArrival);
    until(sim,()=>v.cargoAmount===0);
    // An empty transporter can run at full speed despite the recovery latch.
    v.stamina=.2;v.recovering=true;
    const beforeReturn=v.stamina,from=sim.getTile(v.pos)!,to=sim.getTile(v.nextPos!)!;
    const fullSpeed=enduranceSpeeds(v.kind,1,edgeTraversalCost(from,to,v.kind,[])).free;
    sim.step(.025);
    expect(v.actualSpeed).toBeCloseTo(fullSpeed,8);
    expect(v.stamina).toBeGreaterThan(beforeReturn);expect(v.recovering).toBe(true);
    until(sim,()=>v.state==='loading');
    expect(v.stamina).toBeGreaterThan(.2);
    // A fast short return need not finish recovering, even with arrival bonus.
    for(let i=0;i<400 && v.stamina<1;i++){const before=v.stamina;sim.step(.025);expect(v.stamina).toBeGreaterThanOrEqual(before);}
    expect(v.stamina).toBe(1);
    expect(v.recovering).toBe(false);
  });
  it('uses actual payload weight, including partial cargo, with hills and upgraded strength',()=>{
    const mail=cargoFatigueMultiplier('runner','mail',1,[]);
    const food=cargoFatigueMultiplier('runner','food',1,[]);
    const wood=cargoFatigueMultiplier('runner','wood',1,[]);
    const stone=cargoFatigueMultiplier('runner','stone',1,[]);
    expect([mail,food,wood,stone]).toEqual([.34375,.4375,.53125,.625]);
    expect(cargoFatigueMultiplier('runner','mail',4,[])).toBe(stone);
    expect(cargoFatigueMultiplier('runner','food',0,[])).toBe(0);
    expect(cargoFatigueMultiplier('horse','food',6,['pack_saddles'])).toBeLessThan(cargoFatigueMultiplier('horse','food',6,[]));
    const loss=(mult:number,terrain:'plains'|'hills')=>1-advanceStamina('runner',1,.5,.5,terrain,1,false,mult);
    expect(loss(stone,'plains')).toBeGreaterThan(loss(mail,'plains'));
    expect(loss(mail,'hills')).toBeCloseTo(2*loss(mail,'plains'));
    // Both actual orders use the same legal city-to-city road and exactly one unit.
    const run=(cargo:'mail'|'stone')=>{
      const s=orderFixture();const origin=s.getTile(A)!;
      origin.stockpile[cargo]=1;origin.productionRate[cargo]=0;
      const v=buy(s,'runner',A);order(s,v,A,B,cargo);
      until(s,()=>v.cargoAmount>0);
      expect(v.cargoAmount).toBe(1);
      until(s,()=>v.edgeProgress>=.5);
      return (1-v.stamina)/v.edgeProgress;
    };
    expect(run('stone')).toBeCloseTo(stone/4,7);
    expect(run('mail')).toBeCloseTo(mail/4,7);
  });
  it('fixed-step order and waiting recovery are deterministic',()=>{
    const run=(partition:number,reverse:boolean)=>{
      const s=orderFixture('trail'),slow=buy(s,'donkey',A),fast=buy(s,'runner',A);
      order(s,slow,A,B,'mail',true);order(s,fast,A,B,'mail',true);
      if(reverse)s.state.vehicles.reverse();
      for(let i=0;i<600;i+=partition)s.step(.025*partition);
      return [slow,fast].map(v=>[v.stamina,v.edgeProgress,v.pos,v.tripsCompleted]);
    };
    expect(run(1,false)).toEqual(run(3,true));expect(run(1,false)).toEqual(run(10,false));
    const s=orderFixture(),v=buy(s,'runner',A);v.stamina=0;s.step(3);expect(v.stamina).toBeCloseTo(.5);
    order(s,v,A,B,'mail');expect(v.stamina).toBeCloseTo(.5);
    until(s,()=>v.tripsCompleted===1);
    expect(v.stamina).toBeGreaterThanOrEqual(0);expect(v.stamina).toBeLessThanOrEqual(1);
  });
});
