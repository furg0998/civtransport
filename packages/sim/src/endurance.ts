import { SIM_CONFIG, VEHICLE_DEFS, TERRAIN_FATIGUE, ENDURANCE_PROFILES } from './config.js';
import type { TerrainType, VehicleKind } from './types.js';

export const clampStamina = (s: number) => Math.max(0, Math.min(1, Number.isFinite(s) ? s : 1));

/** Speeds are logical hexes/second, after the existing scale and edge cost. */
export function enduranceSpeeds(kind: VehicleKind, stamina: number, edgeCost: number) {
  const p = ENDURANCE_PROFILES[kind];
  const base = VEHICLE_DEFS[kind].speedHexPerSec * SIM_CONFIG.VEHICLE_SPEED_SCALE /
    Math.max(SIM_CONFIG.MIN_EDGE_COST, edgeCost);
  const sustainable = base * p.sustainable;
  return { sustainable, free: base * (p.sustainable + (p.peak-p.sustainable)*clampStamina(stamina)) };
}

/** Accepted movement only. A final partial step is free travel, not traffic. */
export function advanceStamina(kind: VehicleKind, stamina: number, dt: number,
  distance: number, terrain: TerrainType, edgeCost: number, trafficLimited = false, loadFatigue=1): number {
  const p = ENDURANCE_PROFILES[kind];
  if (!p.endurance) return 1;
  const s = clampStamina(stamina);
  if (dt <= 0) return s;
  if (distance <= 0) return clampStamina(s + dt/p.recoverySeconds);
  const loss = distance*TERRAIN_FATIGUE[terrain]*loadFatigue/p.endurance;
  if (!trafficLimited) return clampStamina(s-loss);
  const { sustainable, free } = enduranceSpeeds(kind,s,edgeCost);
  const actual = distance/dt;
  if (actual < sustainable) return clampStamina(s + dt/p.recoverySeconds*(1-actual/sustainable));
  const effort = free > sustainable ? (actual-sustainable)/(free-sustainable) : 0;
  return clampStamina(s-loss*Math.max(0,Math.min(1,effort)));
}


/** Recovery is latched: once started, travel stays sustainable until fully rested.
 * Empty legs use full normal (rested) speed and never spend stamina. A depleted loaded transporter can keep moving
 * sustainably while recovering, rather than blocking a road. */
export interface RecoveryState { stamina:number; recovering:boolean }
export function restEndurance(kind:VehicleKind,state:RecoveryState,dt:number):RecoveryState {
  const p=ENDURANCE_PROFILES[kind];
  if(!p.endurance)return {stamina:1,recovering:false};
  const stamina=clampStamina(state.stamina+dt/p.recoverySeconds);
  return {stamina,recovering:stamina<1 && (state.recovering || dt>0)};
}
export const ARRIVAL_STAMINA_BONUS=.25;
export function arrivalEndurance(kind:VehicleKind,state:RecoveryState):RecoveryState {
  if(!ENDURANCE_PROFILES[kind].endurance)return {stamina:1,recovering:false};
  const stamina=clampStamina(state.stamina+ARRIVAL_STAMINA_BONUS);
  return {stamina,recovering:stamina<1};
}
export function travelEnduranceSpeed(kind:VehicleKind,state:RecoveryState,loaded:boolean,cost:number):number {
  const speeds=enduranceSpeeds(kind,state.stamina,cost);
  if(!loaded)return enduranceSpeeds(kind,1,cost).free;
  return state.recovering || state.stamina<=1e-9 ? speeds.sustainable : speeds.free;
}
export function travelEndurance(kind:VehicleKind,state:RecoveryState,loaded:boolean,dt:number,distance:number,
  terrain:TerrainType,cost:number,trafficLimited=false,loadFatigue=1):RecoveryState {
  if(!ENDURANCE_PROFILES[kind].endurance)return {stamina:1,recovering:false};
  if(!loaded || state.recovering || state.stamina<=1e-9)return restEndurance(kind,state,dt);
  const stamina=advanceStamina(kind,state.stamina,dt,distance,terrain,cost,trafficLimited,loadFatigue);
  return {stamina:stamina<=1e-9?0:stamina,recovering:stamina<=1e-9 || (stamina>state.stamina && stamina<1)};
}
