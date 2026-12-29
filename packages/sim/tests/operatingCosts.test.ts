import {describe,it,expect} from 'vitest';
import {companyFinancials,operatingTotals,monthlyUpkeep,preciseMoney,SIM_CONFIG} from '../src/index.js';
import {orderFixture,buy,order,until,FARM,A,RELAY} from './orderFixtures.js';
describe('06d operating ledger',()=>{
  it('assessed vs paid upkeep when cash is insufficient; no deferred debt',()=>{
    const s=orderFixture('cobble'),v=buy(s,'ox_cart',FARM);
    s.state.playerMoney=1;s.step(12);
    expect(s.state.playerMoney).toBe(0);expect(v.totalUpkeepPaid).toBe(1);
    expect(v.operating.upkeep).toMatchObject({rawAssessed:3.2,assessed:3,paid:1,unpaid:2});
    expect(s.state.metrics.totalUpkeepSpent).toBe(1);
    expect(companyFinancials(s.state).unpaid).toBe(2);
    s.state.playerMoney=20;s.step(12);expect(s.state.playerMoney).toBe(17);expect(v.operating.upkeep.unpaid).toBe(2);
  });
  it('per-distance and time includes return and idle; fixed-step partitions identical',()=>{
    const run=(partition:number)=>{
      const s=orderFixture('dirt',{operatingCosts:{donkey:{perHex:.7,perSecond:.1}}});
      const opening=s.state.playerMoney, before=companyFinancials(s.state).netCashChange;
      const v=buy(s,'donkey',FARM);order(s,v,FARM,A,'food',true);
      for(let i=0;i<1200;i+=partition)s.step(.025*partition);
      expect(v.operating.physicalHexes).toBeGreaterThan(2);
      expect(v.operating.distance.rawAssessed).toBeCloseTo(v.operating.physicalHexes*.7,5);
      expect(v.operating.distance.assessed).toBe(Math.round(v.operating.physicalHexes*.7));
      expect(Number.isInteger(s.state.playerMoney)).toBe(true);
      expect(v.operating.time.assessed).toBeCloseTo(3,5);
      const f=companyFinancials(s.state);
      expect(s.state.playerMoney-opening).toBeCloseTo(f.netCashChange-before,5);
      expect(operatingTotals(v).profit).toBe(preciseMoney(v.totalEarned-operatingTotals(v).assessed));
      return [v.operating,v.totalEarned,s.state.playerMoney];
    };
    expect(run(1)).toEqual(run(3));expect(run(1)).toEqual(run(10));
    expect(monthlyUpkeep('horse_cart',['reinforced_axles'])).toBeCloseTo(1.65);
    expect(monthlyUpkeep('ox_cart',['reinforced_axles'])).toBe(3.2);
  });
  it('relay records both expenses, final revenue only once; research reconciles',()=>{
    const s=orderFixture('dirt',{operatingCosts:{donkey:{perHex:1,perSecond:.01}}});
    const start=s.state.playerMoney,initial=companyFinancials(s.state).netCashChange;
    const a=buy(s,'donkey',FARM),b=buy(s,'donkey',RELAY);
    order(s,a,FARM,RELAY,'food');until(s,()=>a.state==='idle');
    expect(a.totalEarned).toBe(0);
    order(s,b,RELAY,A,'food');until(s,()=>b.state==='idle');
    expect(a.operating.distance.assessed).toBe(1);expect(b.operating.distance.assessed).toBe(2);
    s.state.metrics.totalUnitsDelivered.wood=12; // historical delivery experience, no revenue credited in this fixture
    expect(s.researchPlayerTech('pack_saddles').ok).toBe(true);expect(s.sponsorCivTech().ok).toBe(true);
    const f=companyFinancials(s.state);
    expect(a.totalEarned).toBeGreaterThan(0);expect(b.totalEarned).toBeGreaterThan(0);
    expect(f.revenue).toBe(a.totalEarned+b.totalEarned);expect(f.research).toBe(120+SIM_CONFIG.SPONSOR_CIV_TECH_COST);
    expect(s.state.playerMoney-start).toBeCloseTo(f.netCashChange-initial,5);
  });
});
