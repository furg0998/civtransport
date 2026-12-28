import {describe,expect,it} from 'vitest';
import {GameSimulation,SIM_CONFIG as C,emptyCargoStock,hexDisk,type TerrainType} from '../src/index.js';

describe('autonomous material producers in regional games',()=>{
  it.each([['lumber_camp','forest','wood'],['quarry','hills','stone'],['quarry','mountain','stone']] as const)(
    'builds %s on %s, pays with city wealth, survives save/load and produces %s', (kind,terrain,cargo)=>{
      const s=new GameSimulation(42,15,{geography:'regional-v2',discovery:'all'}),city=s.state.cities[0];
      s.state.civActiveResearch=null;city.wealth=100;city.population=20;city.housingCapacity=100;
      // A controlled local site: already sufficient food, no competing construction.
      for(const c of hexDisk(city.center,C.FARM_SITE_MAX_DIST)){
        const t=s.getTile(c)!;
        if(t.cityId)continue;
        t.building='none';t.productionRate={};t.stockpile=emptyCargoStock();
        t.terrain='plains';t.water=undefined;
      }
      const farm=s.getTile({q:-3,r:1})!;farm.building='farm';farm.productionRate={food:12};
      if(kind==='quarry'){
        const camp=s.getTile({q:-1,r:-3})!;camp.building='lumber_camp';camp.terrain='forest';camp.productionRate={wood:11};
      }
      const site=s.getTile({q:1,r:0})!;site.terrain=terrain as TerrainType;site.elevation=terrain==='mountain'?3:terrain==='hills'?2:1;
      const before=s.state.playerMoney;
      s.simulateMonths(1);
      expect(city.activeProject?.kind).toBe(kind);
      expect(city.activeProject?.targetCoord).toEqual({q:1,r:0});
      expect(site.building).toBe('none');
      expect(city.wealth).toBeCloseTo(100+city.population*C.WEALTH_PER_POP-C.FARM_PROJECT_WEALTH);
      const restored=GameSimulation.fromSnapshot(s.snapshot());
      s.simulateMonths(C.FARM_PROJECT_MONTHS);restored.simulateMonths(C.FARM_PROJECT_MONTHS);
      expect(s.snapshot()).toEqual(restored.snapshot());
      expect(site.building).toBe(kind);expect(site.productionRate[cargo]).toBeGreaterThan(0);
      const stock=site.stockpile[cargo];
      s.simulateMonths(1);
      expect(site.stockpile[cargo]).toBeGreaterThan(stock);
      expect(s.state.playerMoney).toBe(before);
    });
});
