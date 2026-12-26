import {CARGO_DEFS,CARGO_WEIGHTS,capacityForWeight,type ResourceKind,type VehicleKind,type PlayerTechId} from '@civtransport/sim';

/** Four abstract weight classes, independent of the catalogue of cargoes. */
export const WEIGHT_CLASSES=[
  {weight:1,icon:'🪶',label:'Light'},
  {weight:2,icon:'⚖',label:'Medium'},
  {weight:3,icon:'⚖⚖',label:'Heavy'},
  {weight:4,icon:'⚖⚖⚖',label:'Very heavy'},
] as const;
export function cargoWeightClass(cargo:ResourceKind){
  const weight=CARGO_WEIGHTS[cargo];
  return WEIGHT_CLASSES.find(c=>c.weight===weight)??{weight,icon:'⚖',label:'Weight '+weight};
}
export function cargoWeightLabel(cargo:ResourceKind):string {
  return `${CARGO_DEFS[cargo].label} ${cargoWeightClass(cargo).icon}`;
}
export function cargoWeightDescription(cargo:ResourceKind):string {
  const c=cargoWeightClass(cargo);
  return `${CARGO_DEFS[cargo].label}: ${c.label.toLowerCase()}, weight ${c.weight} per unit`;
}
export function weightClassCapacities(kind:VehicleKind,techs:readonly PlayerTechId[],neutral=false){
  return WEIGHT_CLASSES.map(c=>({...c,units:capacityForWeight(kind,neutral?1:c.weight,techs).units}));
}
