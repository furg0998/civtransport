import { describe,it,expect } from 'vitest';
import { advanceStamina,enduranceSpeeds,edgeTraversalCost,TERRAIN_FATIGUE,ENDURANCE_PROFILES } from '../src/index.js';
import { orderFixture, buy, order, until, A, B } from './orderFixtures.js';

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
