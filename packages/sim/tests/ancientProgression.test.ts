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
