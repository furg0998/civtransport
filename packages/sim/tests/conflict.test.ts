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
