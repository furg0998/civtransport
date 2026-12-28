import {CURRENT_MULTIPLIERS} from './waterRoutes.js';
import {SIM_CONFIG,VEHICLE_DEFS,isRoadSurfaceAllowedOnTerrain,emptyCargoStock} from './config.js';
import {mixedHold,cargoCapacity,cargoFatigueMultiplier} from './capacity.js';
import {travelEnduranceSpeed,travelEndurance,restEndurance,arrivalEndurance} from './endurance.js';
import {edgeTraversalCost,canVehicleEnterTile} from './pathfinding.js';
import {mountainTopology} from './terrainAccess.js';
import {cargoPayment,preciseMoney} from './payments.js';
import {monthlyUpkeep,operatingRates,type OperatingRateOverrides} from './operatingCosts.js';
import type {HexTile,ResourceKind,VehicleKind,PlayerTechId,BuildableRoadSurface,TerrainType} from './types.js';
export type EstimateTerrain=Exclude<TerrainType,'river'>;
export interface EstimateInput {
  kind:VehicleKind; cargo:ResourceKind; distance:number; terrain:EstimateTerrain;
  surface:BuildableRoadSurface; techs:PlayerTechId[]; neutralWeights?:boolean;
  operatingCosts?:OperatingRateOverrides; legacyPayout?:boolean;
  /** Optional steady production allocated to this single route. */
  supplyPerMonth?:number;
}
export interface RoundTripEstimate {
  units:number; distance:number; loadedSeconds:number; returnSeconds:number; cycleSeconds:number;
  waitSeconds:number; annualUpkeep:number; profitPerMonth:number; roiPerYear:number; paybackMonths:number|null;
  retention:number; revenue:number; costs:number; profit:number; profitPerMinute:number; finalStamina:number;
}
/** Illustrative uniform-terrain route, using the actual movement and payment
 * helpers. Supply is a steady-state approximation (integer load, wait only
 * if production cannot supply a single unit per cycle). No traffic, city
 * bonuses, other vehicles competing for stock or station stops. */
export function estimateRoundTrip(params:EstimateInput):RoundTripEstimate|null {
  const {kind,cargo,distance,terrain,surface,techs,supplyPerMonth}=params;
  if(!Number.isInteger(distance)||distance<1||distance>100)throw new RangeError('Estimate distance must be 1–100 hexes');
  if(supplyPerMonth!==undefined&&(!Number.isFinite(supplyPerMonth)||supplyPerMonth<=0))throw new RangeError('Supply must be positive units/month');
  const tile:HexTile={q:0,r:0,terrain,elevation:terrain==='mountain'?3:terrain==='hills'?2:1,roadMask:9,roadSurface:surface,roadOwner:'player',
    cityId:null,building:'none',stockpile:emptyCargoStock(),productionRate:{},decorSeed:42};
  const pass=mountainTopology(tile)?.pairs[0];if(pass)tile.roadMask=(1<<pass[0])|(1<<pass[1]);
  if(!isRoadSurfaceAllowedOnTerrain(terrain,surface)||!canVehicleEnterTile(tile,kind))return null;
  let units=cargoCapacity(kind,cargo,techs,params.neutralWeights).units;if(!units)return null;
  const dt=SIM_CONFIG.FIXED_STEP_SECONDS,cost=edgeTraversalCost(tile,tile,kind,techs);
  const travel=(amount:number)=>{
    const loadFatigue=cargoFatigueMultiplier(kind,cargo,amount,techs,params.neutralWeights);
    let state={stamina:1,recovering:false},elapsed=0;
    const wait=(seconds:number)=>{
      let remaining=seconds;
      while(remaining>0){remaining-=dt;elapsed+=dt;state=restEndurance(kind,state,dt);}
    };
    const leg=(loaded:boolean)=>{
      for(let edge=0;edge<distance;edge++){
        let progress=0;
        while(progress<1){
          const speed=travelEnduranceSpeed(kind,state,loaded,cost),accepted=Math.min(1,progress+speed*dt);
          state=travelEndurance(kind,state,loaded,dt,accepted-progress,terrain,cost,false,loaded?loadFatigue:0);
          elapsed+=dt;progress=accepted;
        }
      }
      state=arrivalEndurance(kind,state);
    };
    wait(VEHICLE_DEFS[kind].loadTimeSeconds);
    const pickup=elapsed;leg(true);wait(VEHICLE_DEFS[kind].loadTimeSeconds*SIM_CONFIG.UNLOAD_TIME_FACTOR);
    const loadedSeconds=elapsed-pickup;
    const delivered=elapsed;leg(false);
    return {loadedSeconds,returnSeconds:elapsed-delivered,elapsed,state};
  };
  let trip=travel(units);
  if(supplyPerMonth!==undefined){
    // Lower the illustrative load until production during a cycle can replace it.
    // Lighter cargo takes no longer to move, so skipping infeasible sizes is safe.
    while(units>1){
      const available=Math.max(1,Math.floor(supplyPerMonth*trip.elapsed/SIM_CONFIG.SECONDS_PER_MONTH+1e-9));
      if(available>=units)break;
      units=available;trip=travel(units);
    }
  }
  const waitSeconds=supplyPerMonth===undefined?0:Math.max(0,units*SIM_CONFIG.SECONDS_PER_MONTH/supplyPerMonth-trip.elapsed);
  const elapsed=trip.elapsed+waitSeconds, state=restEndurance(kind,trip.state,waitSeconds);
  const revenueResult=cargoPayment(cargo,units,distance,trip.loadedSeconds,1,1,params.legacyPayout);
  const revenue=Math.round(revenueResult.payout);
  const r=operatingRates(kind,params.operatingCosts), upkeep=monthlyUpkeep(kind,techs);
  const upkeepCost=upkeep*elapsed/SIM_CONFIG.SECONDS_PER_MONTH, distanceCost=r.perHex*distance*2,timeCost=r.perSecond*elapsed;
  const round=params.legacyPayout?preciseMoney:Math.round;
  const costs=round(upkeepCost)+round(distanceCost)+round(timeCost);
  const profit=preciseMoney(revenue-costs);
  // Long-run rate must use cumulative unrounded expense accrual, not
  // repeated independent rounding of the illustrative single-cycle cost.
  const net=revenue-upkeepCost-distanceCost-timeCost;
  const profitPerMonth=net/elapsed*SIM_CONFIG.SECONDS_PER_MONTH,purchase=VEHICLE_DEFS[kind].cost;
  return {units,distance,loadedSeconds:trip.loadedSeconds,returnSeconds:trip.returnSeconds,cycleSeconds:elapsed,waitSeconds,
    retention:revenueResult.retention,revenue,costs,profit,profitPerMinute:net/elapsed*60,profitPerMonth,
    annualUpkeep:Math.round(upkeep*SIM_CONFIG.MONTHS_PER_YEAR),roiPerYear:profitPerMonth*SIM_CONFIG.MONTHS_PER_YEAR/purchase*100,
    paybackMonths:profitPerMonth>0?purchase/profitPerMonth:null,finalStamina:state.stamina};
}

/** Water-network estimate, not payment at the dock. Every shipment assumes a
 * downstream final city delivery; feeder distance, time and costs are explicit.
 * Default speed and capacity share the actual simulation configuration. */
export interface WaterwayEstimateParams {
  distance:number;
  direction:'downstream'|'upstream'|'calm';
  cargos:{cargo:ResourceKind;supplyPerMonth?:number;units?:number}[];
  loading?:import('./types.js').LoadingPolicy;
  /** Total feeder cycle time, including return/dwell (throughput only). */
  feederSeconds?:number;
  /** Loaded land time only; defaults to half the feeder cycle as an approximation. */
  feederLoadedSeconds?:number;
  feederCosts?:number;
  feederCapital?:number;
  feederDistance?:number;
  speed?:number;
  purchase?:number;
  upkeep?:number;
}
export function estimateWaterwayTrip(p:WaterwayEstimateParams){
  if(!Number.isInteger(p.distance)||p.distance<1||!p.cargos.length)return null;
  const speed=p.speed??VEHICLE_DEFS.barge.speedHexPerSec*SIM_CONFIG.VEHICLE_SPEED_SCALE;
  if(!(speed>0))return null;
  const dt=SIM_CONFIG.FIXED_STEP_SECONDS, direction=CURRENT_MULTIPLIERS[p.direction];
  const reverse=CURRENT_MULTIPLIERS[p.direction==='downstream'?'upstream':p.direction==='upstream'?'downstream':'calm'];
  const out=p.distance*Math.ceil(1/(speed*direction*dt))*dt;
  const back=p.distance*Math.ceil(1/(speed*reverse*dt))*dt;
  const dwell=Math.ceil(VEHICLE_DEFS.barge.loadTimeSeconds/dt)*dt+Math.ceil(VEHICLE_DEFS.barge.loadTimeSeconds*SIM_CONFIG.UNLOAD_TIME_FACTOR/dt)*dt*2;
  const feederSeconds=p.feederSeconds??0,baseCycle=out+back+dwell+feederSeconds;
  const shipment:{cargo:ResourceKind;units:number}[]=[];
  let wait=0;
  for(const e of p.cargos){
    const cap=mixedHold(shipment).fits(e.cargo);
    const available=e.supplyPerMonth===undefined?cap:Math.floor(e.supplyPerMonth*baseCycle/SIM_CONFIG.SECONDS_PER_MONTH);
    const count=Math.min(cap,e.units??cap,available);
    if(count>0)shipment.push({cargo:e.cargo,units:count});
    if(p.loading&&p.loading.mode!=='available'&&e.supplyPerMonth!==undefined){
      const target=p.loading.mode==='full'?cap:Math.ceil(cap*(p.loading.percent??75)/100);
      wait=Math.max(wait,Math.min(p.loading.timeoutSeconds??24,Math.max(0,(target-available)*SIM_CONFIG.SECONDS_PER_MONTH/Math.max(.001,e.supplyPerMonth))));
    }
  }
  if(!shipment.length)return null;
  const hold=mixedHold(shipment),loadedSeconds=out*SIM_CONFIG.BARGE_CARGO_AGE_MULT+(p.feederLoadedSeconds??feederSeconds/2);
  const cycleSeconds=baseCycle+wait;
  const revenue=shipment.reduce((n,l)=>n+Math.round(cargoPayment(l.cargo,l.units,p.distance+(p.feederDistance??0),loadedSeconds).payout),0);
  const upkeep=p.upkeep??monthlyUpkeep('barge',[]);
  const rawCost=upkeep*cycleSeconds/SIM_CONFIG.SECONDS_PER_MONTH+(p.feederCosts??0);
  const costs=Math.round(rawCost),profit=revenue-costs,profitPerMonth=(revenue-rawCost)*SIM_CONFIG.SECONDS_PER_MONTH/cycleSeconds;
  const capital=(p.purchase??VEHICLE_DEFS.barge.cost)+SIM_CONFIG.WHARF_BUILD_COST*2+(p.feederCapital??0);
  return {units:hold.units,weight:hold.weight,shipment,outboundSeconds:out,returnSeconds:back,cycleSeconds,waitSeconds:wait,effectiveAgeSeconds:loadedSeconds,
    revenue,costs,profit,profitPerMonth,capital,roiPerYear:profitPerMonth*12/capital*100,paybackMonths:profitPerMonth>0?capital/profitPerMonth:null};
}
