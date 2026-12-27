import { describe, expect, it } from 'vitest';
import { GameSimulation } from '@civtransport/sim';
import {cargoWeightLabel,cargoWeightDescription,weightClassCapacities} from '../src/ui/cargoLabels.js';
import { initialOrderDraft, vehicleDetails } from '../src/ui/vehicleDetails.js';

describe('selected vehicle details',()=>{
  it('shares readable weight icons and descriptions across cargo labels',()=>{
    expect(['mail','food','wood','stone'].map(c=>cargoWeightLabel(c as 'mail'|'food'|'wood'|'stone'))).toEqual(['Mail 🪶','Food ⚖','Wood ⚖⚖','Stone ⚖⚖⚖']);
    expect(weightClassCapacities('runner',[]).map(c=>c.units)).toEqual([6,4,2,2]);
    expect(weightClassCapacities('horse',['pack_saddles']).map(c=>c.units)).toEqual([10,7,5,3]);
    expect(cargoWeightDescription('stone')).toBe('Stone: very heavy, weight 4 per unit');
  });
  it('reads only the selected vehicle, with repeat, cargo and human-readable locations',()=>{
    const sim=new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});sim.state.playerMoney=10000;
    const hall={q:0,r:0},farm={q:-3,r:1},wood={q:-1,r:-3};
    const paths=[[hall,{q:-1,r:0},{q:-2,r:1},farm],[hall,{q:0,r:-1},{q:0,r:-2},{q:-1,r:-2},wood]];
    for(const p of paths)for(let i=1;i<p.length;i++)expect(sim.connectHexes(p[i-1],p[i]).ok).toBe(true);
    const a=sim.buyVehicle('donkey',farm).vehicle!,b=sim.buyVehicle('runner',wood).vehicle!;
    expect(sim.assignOrder(a.id,{origin:farm,destination:hall,cargo:'food',repeat:false}).ok).toBe(true);
    expect(sim.assignOrder(b.id,{origin:wood,destination:hall,cargo:'wood',repeat:true}).ok).toBe(true);
    sim.step(1.1);
    const ad=vehicleDetails(sim,a),bd=vehicleDetails(sim,b);
    expect(ad.origin).toMatch(/Farm/);expect(ad.destination).toMatch(/Alderbrook/);
    expect(ad.repeat).toBe('One delivery');expect(ad.assignedCargo).toBe('Food ⚖');
    expect(bd.repeat).toBe('Continuous');expect(bd.assignedCargo).toBe('Wood ⚖⚖');
    expect(ad.cargo).toMatch(/Food/);expect(bd.cargo).toMatch(/Wood/);
    expect(initialOrderDraft(a)).toEqual({cargo:'food',repeat:false});
    expect(initialOrderDraft(b)).toEqual({cargo:'wood',repeat:true});
    const empty=sim.buyVehicle('runner',hall).vehicle!;
    expect(initialOrderDraft(empty)).toEqual({cargo:'food',repeat:true});
    expect(vehicleDetails(sim,a)).toEqual(ad);
    sim.assignOrder(a.id,{origin:farm,destination:hall,cargo:'food',repeat:true});
    expect(vehicleDetails(sim,a).repeat).toBe('Continuous');expect(vehicleDetails(sim,b)).toEqual(bd);
  });
  it('a blocked vehicle has a persistent reason, not a generic travelling label',()=>{
    const sim=new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});sim.state.playerMoney=10000;
    const origin={q:-3,r:1},hall={q:0,r:0};
    const path=[hall,{q:-1,r:0},{q:-2,r:1},origin];
    for(let i=1;i<path.length;i++)expect(sim.connectHexes(path[i-1],path[i]).ok).toBe(true);
    const v=sim.buyVehicle('runner',{q:-1,r:-3}).vehicle!;
    expect(sim.assignOrder(v.id,{origin,destination:hall,cargo:'food',repeat:true}).ok).toBe(true);
    const details=vehicleDetails(sim,v);
    expect(details.state).toBe('Blocked');expect(details.blockedReason).toMatch(/pickup/);
    expect(details.repeat).toBe('Continuous');expect(details.earned).toBe(0);
  });
});

it('exposes clone purchase price and disables cloning without an active order or sufficient cash',()=>{
  const sim=new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});sim.state.playerMoney=1000;
  const hall={q:0,r:0},farm={q:-3,r:1};
  const path=[hall,{q:-1,r:0},{q:-2,r:1},farm];
  for(let i=1;i<path.length;i++)expect(sim.connectHexes(path[i-1],path[i]).ok).toBe(true);
  const v=sim.buyVehicle('donkey',farm).vehicle!;
  expect(vehicleDetails(sim,v).clone).toEqual({cost:75,disabledReason:'Assign a route first'});
  expect(sim.assignOrder(v.id,{origin:farm,destination:hall,cargo:'food',repeat:true}).ok).toBe(true);
  expect(vehicleDetails(sim,v).clone).toEqual({cost:75,disabledReason:null});
  sim.state.playerMoney=74;
  expect(vehicleDetails(sim,v).clone).toEqual({cost:75,disabledReason:'Not enough money'});
});

it('shows pause status and actual resale quote only if empty',()=>{
  const sim=new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});sim.state.playerMoney=1000;
  const v=sim.buyVehicle('donkey',{q:0,r:0}).vehicle!;
  expect(vehicleDetails(sim,v).sale).toEqual({proceeds:37,reason:null});
  sim.setVehiclePaused(v.id,true);expect(vehicleDetails(sim,v).state).toBe('Paused');
  expect(vehicleDetails(sim,v).paused).toBe(true);
  v.cargoAmount=1;expect(vehicleDetails(sim,v).sale.reason).toMatch(/Unload cargo/);
});
