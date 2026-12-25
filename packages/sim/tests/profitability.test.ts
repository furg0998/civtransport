import {describe,it,expect} from 'vitest';
import {estimateRoundTrip,cargoPayment,monthlyUpkeep,cargoCapacity} from '../src/index.js';
describe('06e shared illustrative estimator',()=>{
  const base={kind:'runner',cargo:'stone',distance:10,terrain:'plains',surface:'dirt',techs:[]} as const;
  it('uses actual capacity, payment retention, roundtrip and prorated upkeep at 2,10,25',()=>{
    for(const distance of [2,10,25]){
      const r=estimateRoundTrip({...base,techs:[],distance})!;
      expect(r.units).toBe(1);expect(r.revenue).toBe(Math.round(cargoPayment('stone',1,distance,r.loadedSeconds).payout));
      expect(r.cycleSeconds).toBeGreaterThan(r.loadedSeconds+r.returnSeconds);
      expect(r.costs).toBe(Math.round(monthlyUpkeep('runner',[])*r.cycleSeconds/12));
      expect(r.profitPerMinute).toBeCloseTo(r.profit/r.cycleSeconds*60);
    }
    expect(estimateRoundTrip({...base,cargo:'mail',techs:[]})!.units).toBe(4);
  });
  it('same distance hills fatigue and slower elapsed; road restrictions and technology',()=>{
    const flat=estimateRoundTrip({...base,techs:[]})!,hill=estimateRoundTrip({...base,terrain:'hills',techs:[]})!;
    expect(hill.distance).toBe(flat.distance);expect(hill.loadedSeconds).toBeGreaterThan(flat.loadedSeconds);
    expect(hill.profit).toBeLessThan(flat.profit);
    expect(estimateRoundTrip({...base,kind:'ox_cart',techs:[]})).toBeNull();
    const ox=estimateRoundTrip({...base,kind:'ox_cart',surface:'cobble',techs:[]})!;expect(ox.units).toBe(45);
    expect(estimateRoundTrip({...base,kind:'horse',techs:['pack_saddles']})!.units).toBe(cargoCapacity('horse','stone',['pack_saddles']).units);
  });
  it('lighter full payload accelerates loaded travel while empty return uses the same full speed',()=>{
    const mail=estimateRoundTrip({...base,kind:'horse',cargo:'mail',distance:25,techs:[]})!;
    const stone=estimateRoundTrip({...base,kind:'horse',cargo:'stone',distance:25,techs:[]})!;
    expect(mail.loadedSeconds).toBeLessThan(stone.loadedSeconds);
    expect(mail.returnSeconds).toBeCloseTo(stone.returnSeconds,6);
  });
  it('negative profits retained when expenses exceed revenue',()=>{
    const x=estimateRoundTrip({...base,techs:[],operatingCosts:{runner:{perHex:2,perSecond:1}}})!;
    expect(x.profit).toBeLessThan(0);expect(x.profitPerMinute).toBeLessThan(0);
  });
});
