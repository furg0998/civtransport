import {CARGO_DEFS,CARGO_WEIGHTS,type ResourceKind} from '@civtransport/sim';

/** Shared native-select/button/fleet label: scales report per-unit weight,
 * not the loaded total. Plain Unicode works in native mobile selects. */
export function cargoWeightLabel(cargo:ResourceKind):string {
  return `${CARGO_DEFS[cargo].label} ⚖${CARGO_WEIGHTS[cargo]}`;
}
export function cargoWeightDescription(cargo:ResourceKind):string {
  return `${CARGO_DEFS[cargo].label}: weight ${CARGO_WEIGHTS[cargo]} per unit`;
}
