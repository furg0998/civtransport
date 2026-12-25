import { describe,it,expect } from 'vitest';
import { cargoCapacity,capacityForWeight,weightCapacity,VEHICLE_DEFS,VEHICLE_WEIGHT_LIMITS,CARGO_WEIGHTS } from '../src/index.js';
import { orderFixture,buy,order,until,FARM,A,RELAY } from './orderFixtures.js';

describe('06a2 carrying strength',()=>{
  const kinds=['runner','donkey','horse','horse_cart','ox_cart'] as const;
  const cargos=['mail','food','wood','stone'] as const;
  it('matches the full matrix and enforces maximum integer load',()=>{
    expect(kinds.map(k=>cargos.map(c=>cargoCapacity(k,c,[]).units))).toEqual([[6,4,2,2],[10,10,6,5],[8,6,4,3],[28,28,28,21],[45,45,45,45]]);
    for(const k of kinds)for(const c of cargos){
      const cap=cargoCapacity(k,c,[]);
      expect(cap).toEqual(capacityForWeight(k,CARGO_WEIGHTS[c],[]));
      expect(cap.units*CARGO_WEIGHTS[c]).toBeLessThanOrEqual(VEHICLE_WEIGHT_LIMITS[k]);
      expect(cap.units+1>cap.space||(cap.units+1)*cap.unitWeight>cap.weightLimit).toBe(true);
      expect(cargoCapacity(k,c,[],true).units).toBe(VEHICLE_DEFS[k].capacity);
    }
    expect(weightCapacity(4,0,2)).toBe(0);
    for(const w of [0,-1,NaN,Infinity])expect(()=>weightCapacity(4,4,w)).toThrow();
  });
  it('rounded technology space also grows weight budget',()=>{
    const techs=['pack_saddles','reinforced_axles'] as const;
    expect(['donkey','horse','horse_cart'].map(k=>{const x=cargoCapacity(k as 'donkey','stone',techs);return [x.space,x.weightLimit,x.units];})).toEqual([[13,26,6],[10,15,3],[38,114,28]]);
  });
  it('rejects a valid zero-unit capacity assignment without changing the vehicle',()=>{
    const s=orderFixture(),v=buy(s,'runner',FARM),before=structuredClone(v);
    const previous=VEHICLE_WEIGHT_LIMITS.runner;
    try{
      VEHICLE_WEIGHT_LIMITS.runner=0;
      expect(s.assignOrder(v.id,{origin:FARM,destination:A,cargo:'food',repeat:false}).ok).toBe(false);
      expect(v).toEqual(before);
    } finally { VEHICLE_WEIGHT_LIMITS.runner=previous; }
  });
  it('direct and station adjacent pull respect a single cargo weight budget',()=>{
    const s=orderFixture();s.getTile(FARM)!.stockpile.stone=80;
    const v=buy(s,'runner',FARM);order(s,v,FARM,A,'stone');until(s,()=>v.cargoAmount>0);
    expect(v.cargoAmount).toBe(2);expect(s.getTile(FARM)!.stockpile.stone).toBe(78);
    const d=buy(s,'donkey',RELAY);s.getTile(RELAY)!.stockpile.stone=2;
    order(s,d,RELAY,A,'stone');until(s,()=>d.cargoAmount>0);
    expect(d.cargoAmount).toBe(5);expect(s.getTile(RELAY)!.stockpile.stone).toBe(0);expect(s.getTile(FARM)!.stockpile.stone).toBe(75);
  });
});
