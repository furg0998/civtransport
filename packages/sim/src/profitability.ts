import {SIM_CONFIG,VEHICLE_DEFS} from './config.js';
import {cargoCapacity,cargoFatigueMultiplier} from './capacity.js';
import {travelEnduranceSpeed,travelEndurance,restEndurance,arrivalEndurance} from './endurance.js';
import {edgeTraversalCost,canVehicleEnterTile} from './pathfinding.js';
import {cargoPayment,preciseMoney} from './payments.js';
import {monthlyUpkeep,operatingRates,type OperatingRateOverrides} from './operatingCosts.js';
import type {HexTile,ResourceKind,VehicleKind,PlayerTechId,BuildableRoadSurface} from './types.js';
export interface EstimateInput {
  kind:VehicleKind; cargo:ResourceKind; distance:number; terrain:'plains'|'hills';
  surface:BuildableRoadSurface; techs:PlayerTechId[]; neutralWeights?:boolean;
  operatingCosts?:OperatingRateOverrides; legacyPayout?:boolean;
}
export interface RoundTripEstimate {
  units:number; distance:number; loadedSeconds:number; returnSeconds:number; cycleSeconds:number;
  retention:number; revenue:number; costs:number; profit:number; profitPerMinute:number; finalStamina:number;
}
/** Isolated illustrative uniform-terrain route. Same movement, fixed step,
 * destination fatigue, cargo capacity and pay functions as actual simulation.
 * No traffic, availability, city bonuses, grade transitions or station stops.
 * Upkeep prorated for comparable steady-state costs, not exact month-boundary cash. */
export function estimateRoundTrip(params:EstimateInput):RoundTripEstimate|null {
  const {kind,cargo,distance,terrain,surface,techs}=params;
  if(!Number.isInteger(distance)||distance<1||distance>100)throw new RangeError('Estimate distance must be 1–100 hexes');
  const tile:HexTile={q:0,r:0,terrain,elevation:terrain==='hills'?2:1,roadMask:9,roadSurface:surface,roadOwner:'player',
    cityId:null,building:'none',stockpile:{food:0,wood:0,stone:0,mail:0},productionRate:{},decorSeed:42};
  if(!canVehicleEnterTile(tile,kind))return null;
  const units=cargoCapacity(kind,cargo,techs,params.neutralWeights).units;if(!units)return null;
  const loadFatigue=cargoFatigueMultiplier(kind,cargo,units,techs,params.neutralWeights);
  const dt=SIM_CONFIG.FIXED_STEP_SECONDS,cost=edgeTraversalCost(tile,tile,kind,techs);
  let state={stamina:1,recovering:false},elapsed=0;
  const wait=(seconds:number)=>{
    // Match decrementing engine timer including floating-point boundary.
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
  const delivered=elapsed;leg(false);const returnSeconds=elapsed-delivered;
  const revenueResult=cargoPayment(cargo,units,distance,loadedSeconds,1,1,params.legacyPayout);
  const revenue=Math.round(revenueResult.payout);
  const r=operatingRates(kind,params.operatingCosts);
  const round=params.legacyPayout?preciseMoney:Math.round;
  const costs=round(monthlyUpkeep(kind,techs)*elapsed/SIM_CONFIG.SECONDS_PER_MONTH)+round(r.perHex*distance*2)+round(r.perSecond*elapsed);
  const profit=preciseMoney(revenue-costs);
  return {units,distance,loadedSeconds,returnSeconds,cycleSeconds:elapsed,retention:revenueResult.retention,
    revenue,costs,profit,profitPerMinute:profit/elapsed*60,finalStamina:state.stamina};
}
