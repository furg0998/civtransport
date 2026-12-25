import {SIM_CONFIG,VEHICLE_DEFS,isRoadSurfaceAllowedOnTerrain} from './config.js';
import {cargoCapacity,cargoFatigueMultiplier} from './capacity.js';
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
    cityId:null,building:'none',stockpile:{food:0,wood:0,stone:0,mail:0},productionRate:{},decorSeed:42};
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
