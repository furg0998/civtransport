import {describe,it,expect} from 'vitest';
import {lotUnits,hexKey,hexDistance,SIM_CONFIG,newCargoLot,withdrawLots,allocateDeliveryCredits} from '../src/index.js';
import {orderFixture,buy,order,until,FARM,A,RELAY,makeTile} from './orderFixtures.js';

describe('06b live provenance and relay',()=>{
  it('partial staging/split/retry, dwell and reload conserve cargo and age; scalar legacy stock is explicit',()=>{
    const s=orderFixture(),first=buy(s,'donkey',FARM);
    const station=s.getTile(RELAY)!;station.stockpile.food=77;
    order(s,first,FARM,RELAY,'food');until(s,()=>first.cargoAmount===10);
    const original=structuredClone(first.cargoLots[0]);
    expect(original.source).toEqual(FARM);expect(original.pickedUpAt).toBe(s.state.elapsedSeconds);
    until(s,()=>first.cargoAmount===7);
    const saved=s.state.stationCargoLots[hexKey(RELAY)].food!;
    expect(lotUnits(saved)).toBe(80);expect(saved.find(l=>l.source)?.units).toBe(3);
    expect(first.cargoLots[0].id).toBe(original.id);expect(first.cargoLots[0].pickedUpAt).toBe(original.pickedUpAt);
    expect(saved.find(l=>l.source)?.parentId).toBe(original.id);
    const before=JSON.stringify(saved);s.step(1.2);expect(JSON.stringify(saved)).toBe(before);
    expect(first.cargoAmount).toBe(7);expect(s.state.metrics.totalRevenue).toBe(0);expect(s.state.cargoHistory).toHaveLength(0);
    const snapshot=JSON.parse(JSON.stringify({lots:s.state.stationCargoLots,vehicle:first.cargoLots}));
    expect(snapshot.vehicle[0].pickedUpAt).toBe(original.pickedUpAt);
    expect(snapshot.lots[hexKey(RELAY)].food.find((l:{legacyUnknown:boolean})=>l.legacyUnknown).source).toBeNull();
  });
  it('real relay retains original source and first pickup time across loaded reroute, and pays once at city',()=>{
    const s=orderFixture(),first=buy(s,'donkey',FARM),second=buy(s,'donkey',RELAY);
    order(s,first,FARM,RELAY,'food');until(s,()=>first.cargoAmount>0);
    const original=structuredClone(first.cargoLots[0]);
    until(s,()=>first.state==='idle');s.step(2);
    expect(s.state.metrics.totalRevenue).toBe(0);
    order(s,second,RELAY,A,'food');until(s,()=>second.cargoAmount>0);
    expect(second.cargoLots[0]).toMatchObject({id:original.id,source:original.source,pickedUpAt:original.pickedUpAt,stationUsed:true});
    expect(second.cargoLots[0].carriedHexes[first.id]).toBeCloseTo(1);
    expect(second.cargoLots[0].transitAgeSeconds).toBeGreaterThan(0);
    until(s,()=>second.state==='idle');
    expect(s.state.cargoHistory).toHaveLength(1);
    const delivered=s.state.cargoHistory[0];expect(delivered.units).toBe(10);
    expect(delivered.lots[0].source).toEqual(FARM);
    expect(hexDistance(delivered.lots[0].source!,delivered.destination)).toBe(1);
    expect(delivered.deliveredAt).toBeGreaterThan(original.pickedUpAt!+2);
    expect(s.state.metrics.totalUnitsDelivered.food).toBe(10);expect(s.getTile(RELAY)!.stockpile.food).toBe(0);
    expect(first.totalEarned).toBeGreaterThan(0);expect(second.totalEarned).toBeGreaterThan(0);
    expect(first.totalEarned+second.totalEarned).toBe(delivered.payout);
    expect(delivered.credits).toEqual([{vehicleId:first.id,amount:first.totalEarned},{vehicleId:second.id,amount:second.totalEarned}]);
  });
  it('loads distinct adjacent producer sources within capacity',()=>{
    const s=orderFixture();const second={q:-2,r:1};
    const t=makeTile(second,'farm');t.stockpile.food=7;s.state.tiles.set(hexKey(second),t);
    s.getTile(FARM)!.stockpile.food=3;s.getTile(RELAY)!.stockpile.food=2;
    const v=buy(s,'donkey',RELAY);order(s,v,RELAY,A,'food');until(s,()=>v.cargoAmount>0);
    expect(lotUnits(v.cargoLots)).toBe(10);
    expect(v.cargoLots.map(l=>l.source)).toEqual([null,FARM,second]);
    expect(v.cargoLots.map(l=>l.units)).toEqual([2,3,5]);
    expect(s.getTile(FARM)!.stockpile.food).toBe(0);expect(t.stockpile.food).toBe(2);
  });
});

it('split lots have independent journey ledgers; repeated carriers and rounding conserve the one payment',()=>{
  const s=orderFixture(),lot=newCargoLot(s.state,'food',10,FARM,null,0,false);
  lot.carriedHexes['v-1']=2;lot.transitAgeSeconds=10;
  const remaining=[lot],part=withdrawLots(s.state,remaining,3)[0];
  part.carriedHexes['v-2']=1;part.transitAgeSeconds!+=5;
  expect(lot.carriedHexes).toEqual({'v-1':2});expect(lot.transitAgeSeconds).toBe(10);
  lot.carriedHexes['v-1']+=2;lot.carriedHexes['v-3']=4;
  const shares=allocateDeliveryCredits([part,lot],[3.3,7.7],11,'v-3');
  expect(shares).toEqual([{vehicleId:'v-1',amount:6},{vehicleId:'v-2',amount:1},{vehicleId:'v-3',amount:4}]);
  expect(allocateDeliveryCredits([newCargoLot(s.state,'food',1,null,null,null,false)],[2],2,'v-3')).toEqual([{vehicleId:'v-3',amount:2}]);
});
