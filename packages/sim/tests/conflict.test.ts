import {describe,it,expect} from 'vitest';
import {GameSimulation,CONFLICT_CONFIG,generateCamps,hexDistance,hexKey,expeditionRoutes} from '../src/index.js';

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
