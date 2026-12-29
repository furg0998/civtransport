import {isWaterVehicle} from '@civtransport/sim';
import { CARGO_KINDS, mixedHold, cargoTransitStatus, operatingTotals, vehicleSaleQuote, VEHICLE_DEFS, type GameSimulation, type HexCoord, type Vehicle, type VehicleState } from '@civtransport/sim';

import {cargoWeightLabel} from './cargoLabels.js';

const stateLabels: Record<VehicleState, string> = {
  idle: 'Idle', to_origin: 'Travelling to pickup', loading: 'Loading / waiting for cargo',
  to_destination: 'Delivering', unloading: 'Unloading', blocked: 'Blocked',
};

export function describeOrderLocation(sim: GameSimulation, coord: HexCoord): string {
  if(!sim.isDiscovered(coord))return 'Undiscovered location';
  const tile = sim.getKnownTile(coord), city = sim.getKnownCityAt(coord);
  const location = `(${coord.q}, ${coord.r})`;
  if(tile?.building==='wharf')return `Wharf ${location}`;
  if (tile?.building === 'station') return `Station ${location}`;
  if (tile?.building === 'farm') return `Farm ${location}`;
  if (tile?.building === 'lumber_camp') return `Lumber camp ${location}`;
  if (tile?.building === 'quarry') return `Quarry ${location}`;
  if (city) return `${city.name} ${location}`;
  return location;
}

/** Read-only contextual fields from the selected vehicle, never the global
 * draft. The signature includes repeat, blockage and actual cargo origin. */
export function vehicleDetails(sim: GameSimulation, v: Vehicle) {
  const hold=isWaterVehicle(v.kind)?mixedHold(v.cargoLots,v.kind):null;
  const next=v.bargeOrder?.stops[v.bargeStopIndex??0];
  const cargoKind = v.cargoKind ?? v.order?.cargo;
  const cap = cargoKind ? sim.getCargoCapacity(v.kind,cargoKind) : null;
  const t=cargoTransitStatus(v.cargoLots);
  return {
    sale:vehicleSaleQuote(v),paused:v.paused,
    clone: {cost:VEHICLE_DEFS[v.kind].cost,disabledReason:!(isWaterVehicle(v.kind)?v.bargeOrder?.stops.length:v.order)
      ?'Assign a route first':sim.state.playerMoney<VEHICLE_DEFS[v.kind].cost?'Not enough money':null},
    transit:v.cargoAmount>0?(t.oldestSeconds===null?'Age unknown':`${Math.floor(t.oldestSeconds)}s / ${Math.round(t.retention!*100)}%`):null,
    id: v.id, name: v.name, state: v.paused?'Paused':stateLabels[v.state], blockedReason: v.blockedReason,
    origin: next?describeOrderLocation(sim,v.bargeOrder!.stops[0].wharf):v.order ? describeOrderLocation(sim, v.order.origin) : null,
    destination: next?describeOrderLocation(sim,next.wharf):v.order ? describeOrderLocation(sim, v.order.destination) : null,
    assignedCargo: next?'Mixed cargo':v.order ? cargoWeightLabel(v.order.cargo) : null,
    repeat: v.bargeOrder?(v.bargeOrder.repeat?'Continuous':'One trip'):v.order ? (v.order.repeat ? 'Continuous' : 'One delivery') : null,
    cargo: hold?`${hold.units}/${hold.space} · weight ${hold.weight}/${hold.limit} · ${CARGO_KINDS.map(c=>cargoWeightLabel(c)+' '+v.cargoLots.filter(l=>l.cargo===c).reduce((n,l)=>n+l.units,0)).join(' · ')}`:cargoKind && cap
      ? `${v.cargoAmount} / ${cap.units} ${cargoWeightLabel(cargoKind)} · ${cap.weightLimited?'Weight limited':'Full capacity'}`
      : `Empty (nominal space ${sim.getVehicleCapacity(v.kind)})`,
    loadedFrom: v.cargoAmount > 0 && v.cargoOrigin && v.order &&
      (v.cargoOrigin.q !== v.order.origin.q || v.cargoOrigin.r !== v.order.origin.r)
      ? describeOrderLocation(sim, v.cargoOrigin) : null,
    financials: operatingTotals(v),
    stamina: Math.round(v.stamina*100), speed: v.actualSpeed.toFixed(2),
    trips: v.tripsCompleted, earned: v.totalEarned,
  };
}

export function initialOrderDraft(v: Vehicle) {
  return { cargo: v.cargoKind ?? v.order?.cargo ?? 'food', repeat: v.order?.repeat ?? true } as const;
}
