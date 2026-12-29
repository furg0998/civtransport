import {describe,it,expect} from 'vitest';
import {GameSimulation,processIndustry,processorInputCapacity,emptyCargoStock,hexKey,SIM_CONFIG} from '../src/index.js';
import {orderFixture,FARM,A,B,WOOD,buy,order,until} from './orderFixtures.js';
describe('10.04 processing',()=>{
  it('produces only from real input, exactly consumes recipe and preserves bounded output',()=>{
    const s=new GameSimulation(42),t=s.getTile({q:-1,r:-3})!;
    t.building='sawmill';t.stockpile=emptyCargoStock();t.productionRate={planks:4};t.industryInputs={wood:7};
    processIndustry(t);expect(t.industryInputs.wood).toBe(1);expect(t.stockpile.planks).toBe(3);
    processIndustry(t);expect(t.stockpile.planks).toBe(3);
    t.stockpile.planks=80;t.industryInputs.wood=12;processIndustry(t);expect(t.industryInputs.wood).toBe(12);
    expect(processorInputCapacity(t,'wood')).toBe(12);expect(processorInputCapacity(t,'stone')).toBe(0);
    const loaded=GameSimulation.fromSnapshot(s.snapshot());expect(loaded.getTile(t)?.industryInputs).toEqual({wood:12});
  });
  it('settles processor inputs once, without paying for its output until separately delivered',()=>{
    const s=orderFixture('dirt'),t=s.getTile(A)!;
    t.building='sawmill';t.productionRate={planks:4};t.industryInputs={wood:0};
    const v=buy(s,'donkey',WOOD);
    order(s,v,WOOD,A,'wood');
    until(s,()=>v.state==='idle',100);
    expect(s.state.metrics.totalRevenue).toBeGreaterThan(0);
    const delivered=s.state.metrics.totalUnitsDelivered.wood;
    expect(delivered).toBeGreaterThan(0);
    const before=s.state.metrics.totalRevenue;
    processIndustry(t);expect(s.state.metrics.totalRevenue).toBe(before);
    expect(t.stockpile.planks).toBeGreaterThan(0);
    expect(t.industryInputs.wood!+2*t.stockpile.planks).toBeCloseTo(delivered);
  });
  it('does not expose latent copper without prospecting, and deposits replay deterministically',()=>{
    const a=new GameSimulation(42,15,{discovery:'all'}),b=new GameSimulation(42,15,{discovery:'all'});
    const deposits=(s:GameSimulation)=>[...s.state.tiles.values()].filter(t=>t.deposit).map(t=>[hexKey(t),t.deposit]);
    expect(deposits(a)).toEqual(deposits(b));expect(deposits(a).length).toBeGreaterThan(2);
    const copper=[...a.state.tiles.values()].find(t=>t.deposit==='copper')!;
    expect(a.getKnownTile(copper)?.deposit).toBeUndefined();
  });
});
