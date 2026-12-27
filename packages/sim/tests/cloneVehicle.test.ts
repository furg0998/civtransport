import {describe,it,expect} from 'vitest';
import {VEHICLE_DEFS,newOperatingCosts,type VehicleKind} from '../src/index.js';
import {orderFixture,buy,until,FARM,A,B,RELAY} from './orderFixtures.js';

describe('clone independent road transporter',()=>{
  for(const kind of ['runner','donkey','horse','horse_cart','ox_cart'] as VehicleKind[]){
    it(`buys a fresh ${kind} at its origin and copies repeat/cargo/loading orders independently`,()=>{
      const s=orderFixture('cobble'),v=buy(s,kind,FARM);
      expect(s.assignOrder(v.id,{origin:FARM,destination:A,cargo:'food',repeat:true,loading:{mode:'percent',percent:60,timeoutSeconds:6}}).ok).toBe(true);
      until(s,()=>v.cargoAmount>0&&v.state==='to_destination');
      const snapshot=structuredClone(v),money=s.state.playerMoney,spent=s.state.metrics.totalVehicleSpent,stock=s.getTile(FARM)!.stockpile.food;
      const result=s.cloneVehicle(v.id),clone=result.vehicle!;
      expect(result.ok).toBe(true);expect(clone.id).not.toBe(v.id);expect(clone.name).not.toBe(v.name);
      expect(clone.kind).toBe(kind);expect(clone.pos).toEqual(FARM);expect(clone.state).toBe('loading');
      expect(clone.order).toEqual(v.order);expect(clone.order).not.toBe(v.order);
      expect(clone.order!.origin).not.toBe(v.order!.origin);expect(clone.order!.destination).not.toBe(v.order!.destination);
      expect(clone.order!.loading).not.toBe(v.order!.loading);
      expect(clone).toMatchObject({edgeProgress:0,cargoAmount:0,cargoLots:[],stamina:1,recovering:false,tripsCompleted:0,totalEarned:0,totalUpkeepPaid:0,operating:newOperatingCosts()});
      expect(s.state.playerMoney).toBe(money-VEHICLE_DEFS[kind].cost);expect(s.state.metrics.totalVehicleSpent-spent).toBe(VEHICLE_DEFS[kind].cost);
      expect(s.getTile(FARM)!.stockpile.food).toBe(stock);expect(v).toEqual(snapshot);
      expect(s.assignOrder(clone.id,{origin:FARM,destination:B,cargo:'food',repeat:false}).ok).toBe(true);
      expect(v.order).toEqual(snapshot.order);
      until(s,()=>clone.tripsCompleted>0);expect(clone.totalEarned).toBeGreaterThan(0);
    });
  }
  it('copies an active one-shot Mail route, preserving source and final city',()=>{
    const s=orderFixture(),v=buy(s,'runner',A);
    expect(s.assignOrder(v.id,{origin:A,destination:B,cargo:'mail',repeat:false,finalCity:B}).ok).toBe(true);
    const clone=s.cloneVehicle(v.id).vehicle!;
    expect(clone.order).toEqual(v.order);expect(clone.order!.finalCity).not.toBe(v.order!.finalCity);
    expect(clone.order?.repeat).toBe(false);
    until(s,()=>v.state==='idle'&&clone.state==='idle');
    expect(s.state.metrics.totalDeliveries).toBe(2);
    expect(s.cloneVehicle(v.id).ok).toBe(false);
  });
  it('fails atomically on no order, insufficient money or broken route, with no id consumed',()=>{
    const s=orderFixture(),v=buy(s,'donkey',FARM);
    const compare=(action:()=>unknown)=>{
      const snapshot=structuredClone(s.state);expect(action()).toMatchObject({ok:false});expect(s.state).toEqual(snapshot);
    };
    compare(()=>s.cloneVehicle('missing'));compare(()=>s.cloneVehicle(v.id));
    expect(s.assignOrder(v.id,{origin:FARM,destination:A,cargo:'food',repeat:true}).ok).toBe(true);
    const old=s.state.playerMoney;s.state.playerMoney=1;compare(()=>s.cloneVehicle(v.id));s.state.playerMoney=old;
    const mask=s.getTile(FARM)!.roadMask;s.getTile(FARM)!.roadMask=0;
    compare(()=>s.cloneVehicle(v.id));s.getTile(FARM)!.roadMask=mask;
    expect(s.cloneVehicle(v.id).vehicle!.id).toBe('v-2');
  });
});
