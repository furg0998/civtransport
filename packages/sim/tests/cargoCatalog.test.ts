import {describe,it,expect} from 'vitest';
import {BULK_CARGO_KINDS,CARGO_KINDS,CARGO_DEFS,CARGO_WEIGHTS,CARGO_TIME_PROFILES,CARGO_ICONS,
  GameSimulation,SIM_CONFIG,emptyCargoStock,cargoRecord,cargoCapacity,cargoPayment,paymentRetention,
  newWharfFlow,recordWharfTransfer,wharfThroughput,VEHICLE_DEFS,type VehicleKind} from '../src/index.js';
import {A,FARM,RELAY,buy,order,orderFixture,until} from './orderFixtures.js';

describe('cargo registration contract',()=>{
  it('initializes independent complete records and valid weight/payment/UI properties for every registered cargo',()=>{
    expect(new Set(CARGO_KINDS).size).toBe(CARGO_KINDS.length);
    expect(Object.keys(emptyCargoStock())).toEqual(CARGO_KINDS);
    const stocks=cargoRecord<number[]>(()=>[]);
    for(const c of CARGO_KINDS){
      expect(CARGO_DEFS[c].kind).toBe(c);
      expect(CARGO_DEFS[c].label).not.toBe('');
      expect(CARGO_ICONS[c]).not.toBe('');
      expect(CARGO_DEFS[c].color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(CARGO_WEIGHTS[c]).toBeGreaterThan(0);
      expect(Number.isFinite(CARGO_WEIGHTS[c])).toBe(true);
      expect(cargoPayment(c,2,3,0).payout).toBeGreaterThan(0);
      expect(paymentRetention(c,CARGO_TIME_PROFILES[c].grace)).toBe(1);
      expect(Object.keys(VEHICLE_DEFS).some(v=>cargoCapacity(v as VehicleKind,c,[]).units>0)).toBe(true);
      expect(stocks[c]).toEqual([]);
      stocks[c].push(1);
    }
    const sim=new GameSimulation(42);
    for(const tile of sim.state.tiles.values())expect(Object.keys(tile.stockpile)).toEqual(CARGO_KINDS);
    expect(sim.state.metrics.totalUnitsDelivered).toEqual(emptyCargoStock());
  });

  it.each(BULK_CARGO_KINDS)('produces, stages and pays for ordinary freight %s without special engine branches',cargo=>{
    const sim=orderFixture('cobble');
    const source=sim.getTile(FARM)!;
    source.productionRate={[cargo]:6};
    source.stockpile=emptyCargoStock();
    sim.step(SIM_CONFIG.SECONDS_PER_MONTH);
    expect(source.stockpile[cargo]).toBeGreaterThanOrEqual(6);

    const feeder=buy(sim,'ox_cart',FARM),final=buy(sim,'ox_cart',RELAY);
    order(sim,feeder,FARM,RELAY,cargo);
    until(sim,()=>feeder.tripsCompleted===1||feeder.state==='idle');
    expect(sim.getTile(RELAY)!.stockpile[cargo]).toBeGreaterThan(0);
    expect(sim.state.metrics.totalRevenue).toBe(0);
    if(['planks','stone_blocks','tools','copper_ore','luxury'].includes(cargo)){
      const city=sim.state.cities[0];city.activeProject={id:'demand-fixture',kind:'workshop',targetCoord:A,totalMonths:100,progressMonths:0,quota:{[cargo]:80},delivered:{}};
      if(cargo==='luxury')sim.state.civTechsUnlocked.push('markets');
    }
    order(sim,final,RELAY,A,cargo);
    until(sim,()=>final.tripsCompleted===1);
    expect(sim.state.metrics.totalUnitsDelivered[cargo]).toBeGreaterThan(0);
    expect(sim.state.metrics.totalRevenue).toBeGreaterThan(0);
    expect(sim.state.cargoHistory.at(-1)?.lots.every(l=>l.cargo===cargo)).toBe(true);
  });

  it('restores missing cargo keys in stock, delivery counters and both wharf flow periods',()=>{
    const sim=new GameSimulation(42,undefined,{discovery:'all'});
    const tile=[...sim.state.tiles.values()].find(t=>sim.previewWharf(t).ok)!;
    expect(sim.buildWharf(tile).ok).toBe(true);
    const wharf=sim.getTile(tile)!;
    wharf.stockpile.wood=9;
    const snapshot=sim.snapshot();
    const flowKey=Object.keys(snapshot.state.wharfFlows)[0];
    const flow=snapshot.state.wharfFlows[flowKey];
    flow.last=newWharfFlow().current;
    flow.current.incoming.wood=9;flow.last.outgoing.wood=2;
    const savedTile=snapshot.state.tiles.find(t=>t.q===wharf.q&&t.r===wharf.r)!;
    delete (savedTile.stockpile as Partial<typeof savedTile.stockpile>).stone;
    delete (snapshot.state.metrics.totalUnitsDelivered as Partial<typeof savedTile.stockpile>).stone;
    for(const period of [flow.current,flow.last]){
      delete (period.incoming as Partial<typeof period.incoming>).stone;
      delete (period.outgoing as Partial<typeof period.outgoing>).stone;
    }
    const restored=GameSimulation.fromSnapshot(snapshot);
    const actual=wharfThroughput(restored.state,wharf)!;
    expect(actual.stockByCargo).toEqual(emptyCargoStock({wood:9}));
    expect(actual.current.incoming).toBe(9);expect(actual.last?.outgoing).toBe(2);
    expect(restored.state.metrics.totalUnitsDelivered.stone).toBe(0);
    recordWharfTransfer(restored.state,wharf,'incoming','stone',3);
    expect(wharfThroughput(restored.state,wharf)?.current.incoming).toBe(12);
    expect(savedTile.stockpile).not.toHaveProperty('stone');
  });
});
