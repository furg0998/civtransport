import { CARGO_WEIGHTS, SIM_CONFIG, VEHICLE_DEFS, VEHICLE_WEIGHT_LIMITS } from './config.js';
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
export function cargoCapacity(kind:VehicleKind,cargo:ResourceKind,techs:readonly PlayerTechId[],neutral=false) {
  const space=nominalCapacity(kind,techs),base=VEHICLE_DEFS[kind].capacity;
  const weightLimit=base>0?VEHICLE_WEIGHT_LIMITS[kind]*space/base:VEHICLE_WEIGHT_LIMITS[kind];
  const unitWeight=neutral?1:CARGO_WEIGHTS[cargo];
  const units=weightCapacity(space,weightLimit,unitWeight);
  return {space,weightLimit,unitWeight,units,weightLimited:units<space};
}
