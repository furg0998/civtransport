import {describe,it,expect} from 'vitest';
import {CITY_NAMES,GameSimulation,MAP_SIZES,cityLimitForRadius,settlementRequirements} from '../src/index.js';
describe('map-size settlement limits',()=>{
  it('has the requested caps, 50 distinct names and still starts with one capital',()=>{
    expect(MAP_SIZES.map(s=>s.cityLimit)).toEqual([15,25,35,50]);
    expect(new Set(CITY_NAMES).size).toBeGreaterThanOrEqual(50);
    for(const size of MAP_SIZES){
      const sim=new GameSimulation(42,size.radius);
      expect(cityLimitForRadius(sim.state.radius)).toBe(size.cityLimit);
      expect(sim.state.cities).toHaveLength(1);
    }
  });
  it('counts pending reservations and permits progress beyond the old five-city cap',()=>{
    // Exercise the actual founding gate independently of terrain/founding
    // routes: progress starts at zero so no fake city needs to be simulated.
    for(const size of MAP_SIZES){
      const sim=new GameSimulation(42,size.radius),c=sim.state.cities[0];
      const requirements=settlementRequirements(size.cityLimit-1,0);
      c.population=requirements.minimumPopulation;c.wealth=requirements.minimumWealth;c.settlerProgress=0;
      sim.state.cities=Array.from({length:size.cityLimit-1},(_,i)=>({...c,id:'city-'+(i+1)}));
      sim.state.settlementReservations={'1,0':'settler-test'};
      sim['stepSettlementFounding'](c);
      expect(c.settlerProgress).toBe(0);
      sim.state.settlementReservations={};
      sim['stepSettlementFounding'](c);
      expect(c.settlerProgress).toBeGreaterThan(0);
      sim.state.cities.push({...c,id:'last'});
      c.settlerProgress=0;
      sim['stepSettlementFounding'](c);
      expect(c.settlerProgress).toBe(0);
    }
  });
});
