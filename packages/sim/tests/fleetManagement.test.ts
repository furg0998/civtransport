import {describe,it,expect} from 'vitest';
import {companyFinancials,SIM_CONFIG,VEHICLE_DEFS,vehicleSaleQuote,type VehicleKind} from '../src/index.js';
import {orderFixture,buy,order,until,FARM,A,RELAY} from './orderFixtures.js';

describe('transporter pause/resume and sale',()=>{
  for(const kind of ['runner','donkey','horse','horse_cart','ox_cart'] as VehicleKind[]){
    it(`parks and resumes ${kind} with original cargo and route while still assessing upkeep`,()=>{
      const s=orderFixture('cobble'),v=buy(s,kind,FARM);
      order(s,v,FARM,A,'food',false);until(s,()=>v.cargoAmount>0&&v.edgeProgress>.1);
      const prior=structuredClone(v);
      expect(s.setVehiclePaused(v.id,true).ok).toBe(true);expect(v.actualSpeed).toBe(0);
      s.step(24);expect(v.paused).toBe(true);
      expect(v.pos).toEqual(prior.pos);expect(v.edgeProgress).toBe(prior.edgeProgress);expect(v.order).toEqual(prior.order);
      expect(v.route).toEqual(prior.route);expect(v.cargoAmount).toBe(prior.cargoAmount);
      expect(v.cargoLots[0].carriedHexes).toEqual(prior.cargoLots[0].carriedHexes);
      expect(v.cargoLots[0].transitAgeSeconds!-prior.cargoLots[0].transitAgeSeconds!).toBeCloseTo(24);
      expect(v.operating.upkeep.assessed).toBeGreaterThan(prior.operating.upkeep.assessed);
      expect(v.stateTimer).toBe(prior.stateTimer);expect(v.tripsCompleted).toBe(0);
      const snapshot=structuredClone(s.state);expect(s.sellVehicle(v.id).ok).toBe(false);expect(s.state).toEqual(snapshot);
      expect(s.setVehiclePaused(v.id,false).ok).toBe(true);until(s,()=>v.state==='idle');
      expect(v.tripsCompleted).toBe(1);expect(v.totalEarned).toBeGreaterThanOrEqual(0);
      const money=s.state.playerMoney,m=s.state.metrics.totalVehicleSales,price=Math.floor(VEHICLE_DEFS[kind].cost*.5);
      expect(vehicleSaleQuote(v)).toEqual({proceeds:price,reason:null});
      expect(s.sellVehicle(v.id)).toMatchObject({ok:true,proceeds:price});
      expect(s.state.playerMoney).toBe(money+price);expect(s.state.metrics.totalVehicleSales).toBe(m+price);
      expect(s.state.vehicles).toHaveLength(0);expect(s.state.retiredVehicles[v.id].totalEarned).toBe(v.totalEarned);
      const archived=structuredClone(s.state.retiredVehicles[v.id]);s.step(24);expect(s.state.retiredVehicles[v.id]).toEqual(archived);
      expect(s.sellVehicle(v.id).ok).toBe(false);
    });
  }
  it('parked road vehicle is bypassable without moving itself',()=>{
    const s=orderFixture(),leader=buy(s,'donkey',FARM),other=buy(s,'donkey',FARM);
    order(s,leader,FARM,A,'food');until(s,()=>leader.edgeProgress>.2);s.setVehiclePaused(leader.id,true);
    const progress=leader.edgeProgress;order(s,other,FARM,A,'food');until(s,()=>other.state==='idle');
    expect(other.tripsCompleted).toBe(1);expect(leader.edgeProgress).toBe(progress);
  });
  it('sold feeder receives subsequent final delivery credit in archived account; sale separate from revenue',()=>{
    const s=orderFixture(),start=s.state.playerMoney,opening=companyFinancials(s.state).netCashChange;
    const first=buy(s,'donkey',FARM);order(s,first,FARM,RELAY,'food');until(s,()=>first.state==='idle');
    expect(first.totalEarned).toBe(0);const stock=s.getTile(RELAY)!.stockpile.food;
    expect(s.sellVehicle(first.id).ok).toBe(true);expect(s.getTile(RELAY)!.stockpile.food).toBe(stock);expect(s.state.metrics.totalRevenue).toBe(0);
    const next=buy(s,'donkey',RELAY);order(s,next,RELAY,A,'food');until(s,()=>next.state==='idle');
    const f=companyFinancials(s.state),old=s.state.retiredVehicles[first.id];expect(old.totalEarned).toBeGreaterThan(0);
    expect(f.revenue).toBe(old.totalEarned+next.totalEarned);expect(f.vehicleSales).toBe(37);
    expect(s.state.playerMoney-start).toBeCloseTo(f.netCashChange-opening);
    const rec=s.state.cargoHistory[0];expect(rec.credits.find(c=>c.vehicleId===first.id)?.amount).toBe(old.totalEarned);
  });
  it('pausing a threshold loader does not advance the timeout or collect while parked',()=>{
    const s=orderFixture(),v=buy(s,'donkey',FARM);
    s.getTile(FARM)!.stockpile.food=2;s.getTile(FARM)!.productionRate.food=0;
    expect(s.assignOrder(v.id,{origin:FARM,destination:A,cargo:'food',repeat:false,loading:{mode:'full',timeoutSeconds:6}}).ok).toBe(true);
    until(s,()=>v.cargoAmount===2);const activeWait=s.state.elapsedSeconds-v.loadingStartedAt!;
    s.setVehiclePaused(v.id,true);s.step(15);expect(v.cargoAmount).toBe(2);expect(v.state).toBe('loading');
    expect(s.state.elapsedSeconds-v.loadingStartedAt!).toBeCloseTo(activeWait);
    s.setVehiclePaused(v.id,false);s.step(2);expect(v.state).toBe('loading');
    until(s,()=>v.state==='to_destination');until(s,()=>v.state==='idle');
  });
});
