import {describe,expect,it} from 'vitest';
import {GameSimulation,MAP_SIZES,mapTileCount,hexDistance,hexKey,nearFreshwater,expeditionRoutes,SIM_CONFIG} from '../src/index.js';

const center={q:0,r:0},farm={q:-3,r:1};
describe('versioned simulation saves',()=>{
  it('resumes moving vehicles, parties, cooldowns, clocks, reservations and identifiers exactly',()=>{
    const sim=new GameSimulation(42),c=sim.state.cities[0];
    sim.state.playerMoney=10000;c.population=65;c.housingCapacity=100;c.wealth=300;c.foodDeliveredThisMonth=30;c.foodResilienceMonths=5;c.settlerProgress=100;
    sim.state.populationLedger.initial=65;
    const path=[center,{q:-1,r:0},{q:-2,r:1},farm],q=sim.previewRoadRoute(path,'dirt');
    expect(q.ok).toBe(true);expect(sim.buildRoadRoute(path,'dirt',q.cost).ok).toBe(true);
    const sold=sim.buyVehicle('runner',center).vehicle!;
    expect(sim.sellVehicle(sold.id).ok).toBe(true);
    const vehicle=sim.buyVehicle('donkey',farm).vehicle!;
    expect(sim.assignOrder(vehicle.id,{origin:farm,destination:center,cargo:'food',repeat:true}).ok).toBe(true);
    sim.step(17.013);
    expect(sim.state.expeditions.some(g=>g.kind==='settler')).toBe(true);
    expect(sim.state.expeditions.some(g=>g.kind==='adventurer')).toBe(true);
    expect(sim.state.expeditions.some(g=>g.nextPos&&g.progress>0)).toBe(true);
    expect(Object.keys(sim.state.settlementReservations)).toHaveLength(1);
    expect(vehicle.cargoAmount>0||sim.state.cargoHistory.length>0).toBe(true);
    const snapshot=sim.snapshot(),restored=GameSimulation.fromSnapshot(snapshot);
    expect(restored.snapshot()).toEqual(snapshot);
    expect(restored.state.tiles).toBeInstanceOf(Map);
    expect(restored.state.tiles).not.toBe(sim.state.tiles);
    expect(restored.state.retiredVehicles[sold.id]).toEqual(sim.state.retiredVehicles[sold.id]);
    for(const dt of [.012,.01,.13,1,12.34,33,65]){
      sim.step(dt);restored.step(dt);
      expect(restored.snapshot()).toEqual(sim.snapshot());
    }
    expect(restored.state.cities.length).toBeGreaterThan(1);
    expect(restored.state.cargoHistory.length).toBeGreaterThan(0);
    const a=sim.buyVehicle('runner',center),b=restored.buyVehicle('runner',center);
    expect(a.ok).toBe(true);expect(b.vehicle!.id).toBe(a.vehicle!.id);
    expect(restored.snapshot()).toEqual(sim.snapshot());
    expect(snapshot.state.cities).toHaveLength(1);
    expect(snapshot.runtime.stepAccumulator).toBeGreaterThan(0);
  });
  it('rejects incomplete or unsupported versions and restores independent data',()=>{
    const sim=new GameSimulation(0),saved=sim.snapshot();
    expect(()=>GameSimulation.fromSnapshot(null)).toThrow(/incomplete/i);
    expect(()=>GameSimulation.fromSnapshot({...saved,version:2})).toThrow(/version/i);
    expect(()=>GameSimulation.fromSnapshot({...saved,state:{...saved.state,tiles:saved.state.tiles.slice(1)}})).toThrow(/incomplete/i);
    expect(()=>GameSimulation.fromSnapshot({...saved,runtime:{...saved.runtime,nextVehicleId:-1}})).toThrow(/incomplete/i);
    const restored=GameSimulation.fromSnapshot(saved);
    restored.state.playerMoney=5;restored.getTile(center)!.stockpile.mail=99;
    expect(saved.state.playerMoney).toBe(SIM_CONFIG.STARTING_MONEY);
    expect(sim.getTile(center)!.stockpile.mail).not.toBe(99);
  });
});
describe('bounded new-game world sizes',()=>{
  it('generates all selected sizes deterministically with viable observed starter industries',()=>{
    for(const {radius} of MAP_SIZES)for(const seed of [0,42,4294967295]){
      const sim=new GameSimulation(seed,radius);
      expect(sim.state.tiles.size).toBe(mapTileCount(radius));
      expect(Object.keys(sim.state.discovered)).toHaveLength(91);
      expect([...sim.state.tiles.values()].every(t=>hexDistance(center,t)<=radius)).toBe(true);
      expect(nearFreshwater(sim.state.tiles,center)).toBe(true);
      const routes=expeditionRoutes(sim.state.tiles,center,sim.isDiscovered);
      for(const at of [farm,{q:-1,r:-3},{q:3,r:-2}]){
        const path=routes.get(hexKey(at))?.path;
        expect(path,`seed ${seed}, radius ${radius}`).toBeDefined();
        expect(sim.previewRoadRoute(path!,'trail').ok).toBe(true);
      }
      expect([...sim.state.tiles.values()].some(t=>t.water?.kind==='lake')).toBe(true);
      if(seed===42){
        const other=new GameSimulation(seed,radius);
        expect(other.snapshot()).toEqual(sim.snapshot());
      }
    }
  },20000);
  it('serializes and restores a huge world without changing map or generation seed',()=>{
    const sim=new GameSimulation(987654321,90);
    const saved=sim.snapshot(),restored=GameSimulation.fromSnapshot(saved);
    expect(restored.state.tiles.size).toBe(24571);
    expect(restored.snapshot()).toEqual(saved);
    sim.step(12.013);restored.step(12.013);
    expect(restored.snapshot()).toEqual(sim.snapshot());
  },20000);
});
