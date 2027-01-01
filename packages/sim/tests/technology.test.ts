import {describe,it,expect} from 'vitest';
import {GameSimulation,SIM_CONFIG,TECH_REGISTRY,TECH_BRANCHES,validateTechRegistry,ageProgress,researchAge,lifetimeCargoDelivered,unmetTechPrerequisites,eligibleNationalResearch,getTechDef,type TechDefinition} from '../src/index.js';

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
    expect(()=>validateTechRegistry(mutated('masonry',{prerequisites:['pack_saddles']}).map(t=>t.id==='pack_saddles'?{...t,prerequisites:['masonry']}:t))).toThrow(/cycle/i);
    expect(()=>validateTechRegistry(mutated('pack_saddles',{prerequisites:['handcarts']}))).toThrow(/backwards/i);
    expect(()=>validateTechRegistry(mutated('pack_saddles',{branch:'industry'}))).toThrow(/branch/i);
    expect(()=>validateTechRegistry(mutated('pack_saddles',{effect:undefined}))).toThrow(/effect/i);
    expect(()=>validateTechRegistry(mutated('pack_saddles',{prerequisites:['improved_hulls']}))).toThrow(/backwards|planned/i);
  });
  it('preserves legacy ten unlock IDs and persistent delivered cargo on reload, without duplicating effects',()=>{
    const s=new GameSimulation(42,15,{mode:'conflict'});
    s.state.playerMoney=10000;s.state.metrics.totalUnitsDelivered.wood=100;
    // National dependencies and Early Settlement branch unlocks precede Ancient company research.
    while(s.state.civActiveResearch)expect(s.sponsorCivTech().ok).toBe(true);
    s.state.metrics.totalUnitsDelivered.wood=1000;
    const pending=TECH_REGISTRY.filter(t=>t.track==='player'&&t.availability==='implemented');
    for(let pass=0;pass<3;pass++)for(const t of pending)if(s.previewPlayerResearch(t.id as never).ok)expect(s.researchPlayerTech(t.id as never).ok).toBe(true);
    for(const t of pending)expect(s.hasPlayerTech(t.id as never)).toBe(true);
    s.state.metrics.totalUnitsDelivered.food=135;
    s.state.metrics.totalUnitsDelivered.wood=65;
    const before=s.snapshot(),restored=GameSimulation.fromSnapshot(before);
    expect(restored.snapshot()).toEqual(before);
    expect(lifetimeCargoDelivered(restored.state)).toBe(200);
    expect(restored.researchSummary('civ').unlocked).toEqual(expect.arrayContaining(['granaries','forestry','masonry','urban_planning','metallurgy','writing']));
    expect(restored.researchSummary('player').unlocked).toEqual(expect.arrayContaining(['pack_saddles','timber_bridges','cobblestone_roads','reinforced_axles','waystation_network']));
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
    expect(sim.researchSummary('civ').unlocked).toEqual(expect.arrayContaining(['granaries','forestry','masonry','urban_planning','metallurgy','writing']));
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

describe('10.03 cumulative research investment',()=>{
  it('requires cash and cumulative accepted units and never spends life experience',()=>{
    const s=new GameSimulation(42);const original=s.snapshot();
    expect(s.researchPlayerTech('pack_saddles').ok).toBe(false);
    expect(s.snapshot()).toEqual(original);
    s.state.metrics.totalUnitsDelivered.food=12;
    const cash=s.state.playerMoney;s.state.playerMoney=0;
    const poor=s.snapshot();expect(s.researchPlayerTech('pack_saddles').ok).toBe(false);expect(s.snapshot()).toEqual(poor);
    s.state.playerMoney=cash;
    expect(s.researchPlayerTech('pack_saddles').ok).toBe(true);
    expect(s.state.playerMoney).toBe(cash-120);
    expect(lifetimeCargoDelivered(s.state)).toBe(12);
    expect(s.state.metrics.totalResearchSpent).toBe(120);
    s.state.metrics.totalUnitsDelivered.wood=8;
    expect(s.researchPlayerTech('timber_bridges').ok).toBe(true);
    expect(lifetimeCargoDelivered(s.state)).toBe(20);
    expect(GameSimulation.fromSnapshot(s.snapshot()).researchSummary('player').lifetimeCargo).toBe(20);
  });
  it('advances through any two complete national branches, not an overall percentage',()=>{
    for(const pair of [['granaries','forestry','masonry'],['granaries','forestry','writing'],['masonry','writing']] as const){
      const s=new GameSimulation(42);s.state.civTechsUnlocked=[...pair];
      expect(researchAge(s.state,'civ')).toBe(2);
    }
    const s=new GameSimulation(42);s.state.civTechsUnlocked=['granaries','masonry'];
    expect(researchAge(s.state,'civ')).toBe(1);
    expect(researchAge(s.state,'player')).toBe(1);
  });
  it('advances company age through all three Early Settlement branch pairs, keeps incomplete third branch researchable, and blocks Classical even after Ancient branch pairs',()=>{
    const p1Transport=['pack_saddles','cargo_baskets','animal_husbandry'] as const;
    const p1Infra=['timber_bridges'] as const;
    const p1Ent=['surveying','warehousing'] as const;
    for(const [a,b,rem] of [[p1Transport,p1Infra,p1Ent],[p1Transport,p1Ent,p1Infra],[p1Infra,p1Ent,p1Transport]] as const){
      const s=new GameSimulation(42);
      s.state.playerMoney=5000;s.state.metrics.totalUnitsDelivered.food=500;
      s.state.playerTechsUnlocked=[...a,...b];
      expect(researchAge(s.state,'player')).toBe(2);
      expect(s.previewPlayerResearch(rem[0]).ok).toBe(true);
    }
    // Partial progress across all three branches (no 2 complete) stays in Age 1.
    const partial=new GameSimulation(42);
    partial.state.playerTechsUnlocked=['pack_saddles','surveying'];
    expect(researchAge(partial.state,'player')).toBe(1);

    // All 3 Ancient core branch pairs for both tracks satisfy Age 2 completion, while Classical (Age 3) stays planned and rejected.
    const p2Pairs=[
      ['handcarts','reinforced_axles','cobblestone_roads','structural_carpentry'],
      ['handcarts','reinforced_axles','waystation_network','industrial_enterprise'],
      ['cobblestone_roads','structural_carpentry','waystation_network','industrial_enterprise'],
    ] as const;
    for(const pair of p2Pairs){
      const s=new GameSimulation(42);
      s.state.playerMoney=10000;s.state.metrics.totalUnitsDelivered.food=1000;
      s.state.playerTechsUnlocked=[...p1Transport,...p1Infra,...pair];
      expect(ageProgress(s.state,'player',2).complete).toBeGreaterThanOrEqual(2);
      expect(s.researchPlayerTech('improved_hulls').ok).toBe(false);
      expect(s.researchPlayerTech('arch_construction').ok).toBe(false);
    }
    const c2Pairs=[
      ['irrigation','mineral_extraction','timber_processing','stone_cutting','metallurgy','metalworking'],
      ['irrigation','mineral_extraction','urban_planning','permanent_housing','public_works'],
      ['timber_processing','stone_cutting','metallurgy','metalworking','urban_planning','permanent_housing','public_works'],
    ] as const;
    for(const pair of c2Pairs){
      const s=new GameSimulation(42);
      s.state.civTechsUnlocked=['granaries','forestry','masonry','writing',...pair];
      expect(ageProgress(s.state,'civ',2).complete).toBeGreaterThanOrEqual(2);
      expect(eligibleNationalResearch(s.state).every(t=>t.age<=2)).toBe(true);
    }
  });
  it('migrates legacy v1 snapshots without Section 10 fields and preserves state across live research',()=>{
    const base=new GameSimulation(42,15,{mode:'peaceful'});
    base.state.metrics.totalUnitsDelivered.food=40;
    base.state.civTechsUnlocked=['granaries'];
    base.state.civActiveResearch='forestry';
    base.state.playerTechsUnlocked=['pack_saddles'];
    const raw=JSON.parse(JSON.stringify(base.snapshot()));
    delete raw.state.metrics.totalResearchSpent;
    for(const key of ['planks','blocks','copper_ore','tools','luxury_goods']){
      delete raw.state.metrics.totalUnitsDelivered[key];
      for(const tile of raw.state.tiles)delete tile.stockpile[key];
    }
    const restored=GameSimulation.fromSnapshot(raw);
    expect(restored.hasCivTech('granaries')).toBe(true);
    expect(restored.hasPlayerTech('pack_saddles')).toBe(true);
    expect(restored.state.metrics.totalResearchSpent).toBe(0);
    expect(restored.state.metrics.totalUnitsDelivered.planks).toBe(0);
    expect(lifetimeCargoDelivered(restored.state)).toBe(40);
    const cashBefore=restored.state.playerMoney;
    expect(restored.researchPlayerTech('timber_bridges').ok).toBe(true);
    expect(restored.state.playerMoney).toBe(cashBefore-140);
    expect(restored.state.metrics.totalResearchSpent).toBe(140);
    expect(lifetimeCargoDelivered(restored.state)).toBe(40);
  });
});
