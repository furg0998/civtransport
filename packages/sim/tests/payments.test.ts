import {describe,it,expect} from 'vitest';
import {CARGO_TIME_PROFILES,CARGO_DEFS,cargoPayment,paymentRetention,cargoTransitStatus,preciseMoney,SIM_CONFIG} from '../src/index.js';
import {orderFixture,buy,order,until,FARM,A,RELAY} from './orderFixtures.js';

describe('06c shared payment curves',()=>{
  const cargos=['mail','food','wood','stone'] as const;
  it('exact grace, half life, floor, monotonicity and distance/speed samples',()=>{
    for(const c of cargos){
      const p=CARGO_TIME_PROFILES[c];
      expect(paymentRetention(c,0)).toBeCloseTo(1);expect(paymentRetention(c,p.grace)).toBeCloseTo(1);
      expect(paymentRetention(c,p.grace+p.halfLife)).toBeCloseTo((1+p.floor)/2);
      expect(paymentRetention(c,1e8)).toBeCloseTo(p.floor);
      for(const d of [2,10,25]){
        const fast=cargoPayment(c,10,d,d/.6),slow=cargoPayment(c,10,d,d/.2);
        expect(fast.payout).toBeGreaterThanOrEqual(slow.payout);
        const neutral=cargoPayment(c,10,d,100,1,1,true);
        expect(neutral.payout).toBeCloseTo(10*(CARGO_DEFS[c].basePayPerUnit+d*CARGO_DEFS[c].distancePayPerUnitPerHex)*SIM_CONFIG.DELIVERY_PAYOUT_SCALE,5);
      }
    }
    expect(paymentRetention('mail',120)).toBeLessThan(paymentRetention('wood',120));
    expect(paymentRetention('food',120)).toBeLessThan(paymentRetention('stone',120));
  });
  it('time and fragmentation do not change payable distance or create rounding profit',()=>{
    const whole=cargoPayment('food',10,10,27,1.3,1.2);
    const sum=cargoPayment('food',3,10,27,1.3,1.2).payout+cargoPayment('food',7,10,27,1.3,1.2).payout;
    expect(preciseMoney(sum)).toBe(whole.payout);
    expect(cargoPayment('food',10,10,50).payout).toBeLessThan(cargoPayment('food',10,10,27).payout);
  });
  it('cargo transit status counts effective simulation age and handles unknown legacy stock',()=>{
    const s=orderFixture(),v=buy(s,'donkey',FARM);
    order(s,v,FARM,RELAY,'food');
    until(s,()=>v.cargoAmount>0);
    const first=cargoTransitStatus(v.cargoLots);
    expect(first.retention).toBe(1);expect(first.oldestSeconds).toBe(0);
    s.step(1);
    const later=cargoTransitStatus(v.cargoLots);
    expect(later.oldestSeconds).toBeCloseTo(1);
    expect(later.retention).toBe(paymentRetention("food",later.oldestSeconds!));
    const unknown=cargoTransitStatus(v.cargoLots.map(l=>({...l,pickedUpAt:null})));
    expect(unknown.retention).toBeNull();expect(unknown.unknownUnits).toBe(v.cargoAmount);
  });
  it('real relay uses original distance and age, station bonus once, same city benefits',()=>{
    const run=(dwell:number,relay:boolean)=>{
      const s=orderFixture();s.state.playerTechsUnlocked.push('waystation_network');
      const v=buy(s,'donkey',FARM);
      order(s,v,FARM,relay?RELAY:A,'food');until(s,()=>v.state==='idle');
      if(relay){expect(s.state.metrics.totalRevenue).toBe(0);s.step(dwell);
        const w=buy(s,'donkey',RELAY);order(s,w,RELAY,A,'food');until(s,()=>w.state==='idle');}
      const rec=s.state.cargoHistory[0];expect(rec.settlement![0].distance).toBe(1);
      expect(rec.settlement![0].stationBonus).toBe(relay?1.2:1);
      expect(rec.payout).toBe(Math.round(rec.settlement![0].payout));
      return {rec,units:s.state.cities[0].totalDeliveriesReceived};
    };
    const direct=run(0,false),quick=run(0,true),late=run(48,true);
    expect(late.rec.payout).toBe(quick.rec.payout);
    expect(late.rec.settlement![0].elapsed).toBeCloseTo(quick.rec.settlement![0].elapsed!);
    expect(late.rec.settlement![0].wallElapsed!-quick.rec.settlement![0].wallElapsed!).toBeCloseTo(48);
    expect(late.rec.settlement![0].elapsed!).toBeGreaterThan(direct.rec.settlement![0].elapsed!);
    expect(direct.units).toBe(quick.units);expect(late.units).toBe(quick.units);
  });
});
