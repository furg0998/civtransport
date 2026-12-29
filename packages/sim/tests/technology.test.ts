import {describe,it,expect} from 'vitest';
import {GameSimulation,SIM_CONFIG,TECH_REGISTRY,TECH_BRANCHES,validateTechRegistry,ageProgress,researchAge,lifetimeCargoDelivered,unmetTechPrerequisites,getTechDef,type TechDefinition} from '../src/index.js';

describe('technology registry and national ownership',()=>{
  it('validates a single registry with three branches per track, non-vacuous core and disabled future nodes',()=>{
    expect(()=>validateTechRegistry(TECH_REGISTRY)).not.toThrow();
    expect(TECH_BRANCHES.player).toHaveLength(3);
    expect(TECH_BRANCHES.civ).toHaveLength(3);
    const s=new GameSimulation(42);
    expect(ageProgress(s.state,'player',1).complete).toBe(0);
    expect(researchAge(s.state,'player')).toBe(1);
    expect(s.hasPlayerTech('wheelmaking')).toBe(true);
    const before=s.snapshot();
    expect(s.researchPlayerTech('handcarts').ok).toBe(false);
    expect(s.snapshot()).toEqual(before);
    expect(unmetTechPrerequisites(s.state,getTechDef('structural_carpentry')!)).toEqual(['timber_bridges','timber_processing']);
  });
  it('rejects malformed graphs including cross-owner cycles',()=>{
    function mutated(id:string,patch:Partial<TechDefinition>){
      return TECH_REGISTRY.map(t=>t.id===id?{...t,...patch}:t);
    }
    expect(()=>validateTechRegistry([...TECH_REGISTRY,TECH_REGISTRY[0]])).toThrow(/duplicate/i);
    expect(()=>validateTechRegistry(mutated('pack_saddles',{prerequisites:['not_a_tech' as never]}))).toThrow(/missing/i);
    expect(()=>validateTechRegistry(mutated('pack_saddles',{prerequisites:['pack_saddles']}))).toThrow(/cycle/i);
    expect(()=>validateTechRegistry(mutated('writing',{prerequisites:['surveying']}).map(t=>t.id==='surveying'?{...t,prerequisites:['writing']}:t))).toThrow(/cycle/i);
    expect(()=>validateTechRegistry(mutated('pack_saddles',{prerequisites:['handcarts']}))).toThrow(/backwards/i);
    expect(()=>validateTechRegistry(mutated('pack_saddles',{branch:'industry'}))).toThrow(/branch/i);
    expect(()=>validateTechRegistry(mutated('pack_saddles',{effect:undefined}))).toThrow(/effect/i);
    expect(()=>validateTechRegistry(mutated('pack_saddles',{prerequisites:['surveying']}))).toThrow(/planned/i);
  });
  it('preserves legacy ten unlock IDs and persistent delivered cargo on reload, without duplicating effects',()=>{
    const s=new GameSimulation(42,15,{mode:'conflict'});
    s.state.playerMoney=10000;
    for(const t of TECH_REGISTRY.filter(t=>t.track==='player'&&t.availability==='implemented')){
      expect(s.researchPlayerTech(t.id as never).ok).toBe(true);
    }
    // Use the existing real sponsorship / national completion path, not a duplicate city pool.
    while(s.state.civActiveResearch)expect(s.sponsorCivTech().ok).toBe(true);
    s.state.metrics.totalUnitsDelivered.food=135;
    s.state.metrics.totalUnitsDelivered.wood=65;
    const before=s.snapshot(),restored=GameSimulation.fromSnapshot(before);
    expect(restored.snapshot()).toEqual(before);
    expect(lifetimeCargoDelivered(restored.state)).toBe(200);
    expect(restored.researchSummary('civ').unlocked).toHaveLength(5);
    expect(restored.researchSummary('player').unlocked).toHaveLength(5);
    expect(restored.state.cities[0].housingCapacity).toBe(s.state.cities[0].housingCapacity);
    expect(restored.researchPlayerTech('pack_saddles').ok).toBe(false);
    expect(restored.snapshot()).toEqual(before);
  });
  it('applies shared research to pre-existing and newly founded cities and unowned producers once',()=>{
    // Legacy founding is a deterministic QA fixture for the shared foundCity
    // path; physical expeditions have separate movement/conservation tests.
    const sim=new GameSimulation(42,15,{discovery:'all',geography:'legacy',legacySettlement:true});
    const capital=sim.state.cities[0];
    sim.state.civActiveResearch=null;
    capital.population=70;capital.housingCapacity=100;capital.wealth=1000;capital.foodResilienceMonths=6;capital.foodDeliveredThisMonth=50;capital.settlerProgress=100;
    sim.simulateMonths(1);
    expect(sim.state.cities).toHaveLength(2);
    const before=sim.state.cities.map(c=>({city:c,housing:c.housingCapacity,houses:c.houseCount}));
    sim.state.playerMoney=10000;sim.state.civActiveResearch='granaries';
    while(sim.state.civActiveResearch)expect(sim.sponsorCivTech().ok).toBe(true);
    for(const {city,housing,houses} of before)expect(city.housingCapacity).toBe(housing+houses*SIM_CONFIG.URBAN_PLANNING_CAPACITY_BONUS);
    const wood=[...sim.state.tiles.values()].find(t=>!t.cityId&&t.productionRate.wood)!;
    expect(wood).toBeDefined();wood.stockpile.wood=0;
    capital.population=70;capital.wealth=1000;capital.foodResilienceMonths=6;capital.foodDeliveredThisMonth=50;capital.settlerProgress=100;
    sim.simulateMonths(1);
    expect(sim.state.cities).toHaveLength(3);
    const child=sim.state.cities[2];
    expect(child.housingCapacity).toBe(SIM_CONFIG.CITY_HALL_HOUSING+child.houseCount*SIM_CONFIG.URBAN_PLANNING_HOUSE_CAPACITY);
    expect(child.foodResilienceCap).toBe(SIM_CONFIG.DEFAULT_RESILIENCE_CAP+SIM_CONFIG.GRANARIES_RESILIENCE_BONUS);
    expect(wood.stockpile.wood).toBeCloseTo(Math.min(SIM_CONFIG.MAX_TILE_STOCKPILE,wood.productionRate.wood!*SIM_CONFIG.FORESTRY_WOOD_MULT));
    expect(sim.researchSummary('civ').unlocked).toHaveLength(5);
  });
  it('keeps a partially funded national research target as one pool across saves',()=>{
    const s=new GameSimulation(42);expect(s.sponsorCivTech().ok).toBe(true);
    const before=s.snapshot(),restored=GameSimulation.fromSnapshot(before);
    expect(restored.researchSummary('civ')).toEqual(s.researchSummary('civ'));
    expect(restored.snapshot()).toEqual(before);
    expect(restored.sponsorCivTech().ok).toBe(true);
    expect(restored.hasCivTech('granaries')).toBe(true);
  });
});
