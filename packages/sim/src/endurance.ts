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
  distance: number, terrain: TerrainType, edgeCost: number, trafficLimited = false): number {
  const p = ENDURANCE_PROFILES[kind];
  if (!p.endurance) return 1;
  const s = clampStamina(stamina);
  if (dt <= 0) return s;
  if (distance <= 0) return clampStamina(s + dt/p.recoverySeconds);
  const loss = distance*TERRAIN_FATIGUE[terrain]/p.endurance;
  if (!trafficLimited) return clampStamina(s-loss);
  const { sustainable, free } = enduranceSpeeds(kind,s,edgeCost);
  const actual = distance/dt;
  if (actual < sustainable) return clampStamina(s + dt/p.recoverySeconds*(1-actual/sustainable));
  const effort = free > sustainable ? (actual-sustainable)/(free-sustainable) : 0;
  return clampStamina(s-loss*Math.max(0,Math.min(1,effort)));
}
