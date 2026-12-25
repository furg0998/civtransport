import {describe,it,expect} from 'vitest';
import {estimateRoundTrip,cargoPayment,monthlyUpkeep,cargoCapacity} from '../src/index.js';
describe('06e shared illustrative estimator',()=>{
  const base={kind:'runner',cargo:'stone',distance:10,terrain:'plains',surface:'dirt',techs:[]} as const;
  it('uses actual capacity, payment retention, roundtrip and prorated upkeep at 2,10,25',()=>{
    for(const distance of [2,10,25]){
      const r=estimateRoundTrip({...base,techs:[],distance})!;
      expect(r.units).toBe(2);expect(r.revenue).toBe(Math.round(cargoPayment('stone',2,distance,r.loadedSeconds).payout));
      expect(r.cycleSeconds).toBeGreaterThan(r.loadedSeconds+r.returnSeconds);
      expect(r.costs).toBe(Math.round(monthlyUpkeep('runner',[])*r.cycleSeconds/12));
      expect(r.profitPerMinute).toBeCloseTo(r.revenue/r.cycleSeconds*60-monthlyUpkeep('runner',[])*5);
      expect(r.profitPerMonth).toBeCloseTo(r.profitPerMinute/5);
    }
    expect(estimateRoundTrip({...base,cargo:'mail',techs:[]})!.units).toBe(6);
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
    const mail=estimateRoundTrip({...base,kind:'horse',cargo:'mail',distance:10,techs:[]})!;
    const stone=estimateRoundTrip({...base,kind:'horse',cargo:'stone',distance:10,techs:[]})!;
    expect(mail.loadedSeconds).toBeLessThan(stone.loadedSeconds);
    expect(mail.returnSeconds).toBeCloseTo(stone.returnSeconds,6);
  });
  it('estimates distinct vehicle roles on rough vs fast routes',()=>{
    const rough={...base,distance:5,terrain:'hills',surface:'trail',techs:[]} as const;
    const donkey=estimateRoundTrip({...rough,kind:'donkey',techs:[]})!;
    const horse=estimateRoundTrip({...rough,kind:'horse',techs:[]})!;
    expect(donkey.profitPerMinute).toBeGreaterThan(horse.profitPerMinute);
    const mountain={...rough,terrain:'mountain'} as const;
    expect(estimateRoundTrip({...mountain,kind:'donkey',techs:[]})!.profitPerMinute).toBeGreaterThan(estimateRoundTrip({...mountain,kind:'horse',techs:[]})!.profitPerMinute);
    expect(estimateRoundTrip({...mountain,kind:'horse_cart',techs:[]})).toBeNull();
    expect(estimateRoundTrip({...mountain,surface:'dirt',techs:[]})).toBeNull();
    const mail={...base,cargo:'mail',distance:10,techs:[]} as const;
    expect(estimateRoundTrip({...mail,kind:'horse',techs:[]})!.profitPerMinute).toBeGreaterThan(estimateRoundTrip({...mail,kind:'donkey',techs:[]})!.profitPerMinute);
  });
  it('supply-limited estimates conserve production and use cumulative cost for return/payback',()=>{
    const full=estimateRoundTrip({...base,cargo:'mail',distance:2,techs:[]})!;
    const limited=estimateRoundTrip({...base,cargo:'mail',distance:2,supplyPerMonth:1,techs:[]})!;
    expect(limited.units).toBe(1);expect(limited.waitSeconds).toBeGreaterThan(0);
    expect(limited.units*12/limited.cycleSeconds).toBeLessThanOrEqual(1+1e-9);
    expect(limited.profitPerMonth).toBeLessThan(full.profitPerMonth);
    expect(limited.annualUpkeep).toBe(5);
    expect(limited.paybackMonths).toBeCloseTo(35/limited.profitPerMonth);
    expect(limited.roiPerYear).toBeCloseTo(limited.profitPerMonth*12/35*100);
  });
  it('negative profits retained when expenses exceed revenue',()=>{
    const x=estimateRoundTrip({...base,techs:[],operatingCosts:{runner:{perHex:2,perSecond:1}}})!;
    expect(x.profit).toBeLessThan(0);expect(x.paybackMonths).toBeNull();expect(x.profitPerMinute).toBeLessThan(0);
  });
});
