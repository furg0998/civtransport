import { CARGO_WEIGHTS, MIN_LOADED_FATIGUE_MULTIPLIER, SIM_CONFIG, VEHICLE_DEFS, VEHICLE_WEIGHT_LIMITS } from './config.js';
import type { PlayerTechId, ResourceKind, VehicleKind } from './types.js';

export function weightCapacity(space:number,limit:number,unitWeight:number) {
  if (!Number.isFinite(space)||space<0||!Number.isFinite(limit)||limit<0||
      !Number.isFinite(unitWeight)||unitWeight<=0) throw new RangeError('Invalid cargo capacity configuration');
  return Math.min(Math.floor(space),Math.floor(limit/unitWeight));
}
export function nominalCapacity(kind:VehicleKind,techs:readonly PlayerTechId[]) {
  const base=VEHICLE_DEFS[kind].capacity;
  const mult=(kind==='donkey'||kind==='horse')&&techs.includes('pack_saddles') ? SIM_CONFIG.PACK_SADDLES_CAPACITY_MULT :
    kind==='horse_cart'&&techs.includes('reinforced_axles') ? SIM_CONFIG.REINFORCED_AXLES_CAPACITY_MULT : 1;
  if(!Number.isFinite(base)||base<0)throw new RangeError('Invalid nominal capacity');
  return Math.round(base*mult);
}
export function capacityForWeight(kind:VehicleKind,unitWeight:number,techs:readonly PlayerTechId[]) {
  const basket=kind==='runner'&&unitWeight===1&&techs.includes('cargo_baskets')?2:0;
  const space=nominalCapacity(kind,techs)+basket,base=VEHICLE_DEFS[kind].capacity;
  const weightLimit=base>0?VEHICLE_WEIGHT_LIMITS[kind]*space/base:VEHICLE_WEIGHT_LIMITS[kind];
  const units=weightCapacity(space,weightLimit,unitWeight);
  return {space,weightLimit,unitWeight,units,weightLimited:units<space};
}

export function cargoCapacity(kind:VehicleKind,cargo:ResourceKind,techs:readonly PlayerTechId[],neutral=false) {
  return capacityForWeight(kind,neutral?1:CARGO_WEIGHTS[cargo],techs);
}

/** Actual carried weight relative to strength, not the number of units or type
 * alone. Equal total weights cost equal stamina; partial loads are cheaper.
 * Neutral comparison preserves old loaded fatigue for audit fixtures. */
export function cargoFatigueMultiplier(kind:VehicleKind,cargo:ResourceKind,amount:number,techs:readonly PlayerTechId[],neutral=false):number {
  if(!Number.isFinite(amount)||amount<0)throw new RangeError('Invalid carried amount');
  if(amount===0)return 0;
  if(neutral)return 1;
  const {unitWeight,weightLimit}=cargoCapacity(kind,cargo,techs);
  const ratio=weightLimit>0?Math.min(1,amount*unitWeight/weightLimit):1;
  return MIN_LOADED_FATIGUE_MULTIPLIER+(1-MIN_LOADED_FATIGUE_MULTIPLIER)*ratio;
}

/** Hold capacity is shared across every cargo lot, not one budget per cargo. */
export function mixedHold(lots:readonly {cargo:ResourceKind;units:number}[],kind:VehicleKind='barge',techs:readonly PlayerTechId[]=[]){
  const space=nominalCapacity(kind,techs),limit=capacityForWeight(kind,1,techs).weightLimit;
  const units=lots.reduce((n,l)=>n+l.units,0),weight=lots.reduce((n,l)=>n+l.units*CARGO_WEIGHTS[l.cargo],0);
  return {space,limit,units,weight,freeSpace:Math.max(0,space-units),freeWeight:Math.max(0,limit-weight),
    fits:(cargo:ResourceKind)=>Math.max(0,weightCapacity(Math.max(0,space-units),Math.max(0,limit-weight),CARGO_WEIGHTS[cargo]))};
}
