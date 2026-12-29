import {EXTRA_OPERATING_COSTS,SIM_CONFIG,VEHICLE_DEFS} from './config.js';
import {preciseMoney} from './payments.js';
import type {PlayerTechId,VehicleKind,CostAccount,VehicleOperatingCosts,Vehicle,SimState} from './types.js';
export type OperatingRateOverrides=Partial<Record<VehicleKind,{perHex:number;perSecond:number}>>;
export type CostCategory='upkeep'|'distance'|'time';
export const costCategories:CostCategory[]=['upkeep','distance','time'];
const account=():CostAccount=>({rawAssessed:0,assessed:0,paid:0,unpaid:0});
export const newOperatingCosts=():VehicleOperatingCosts=>({upkeep:account(),distance:account(),time:account(),physicalHexes:0,seconds:0});
export function monthlyUpkeep(kind:VehicleKind,techs:readonly PlayerTechId[]){
  return VEHICLE_DEFS[kind].upkeepPerMonth*SIM_CONFIG.UPKEEP_SCALE*
    (kind==='horse_cart'&&techs.includes('reinforced_axles')?SIM_CONFIG.REINFORCED_AXLES_CART_UPKEEP_MULT:1);
}
export function operatingRates(kind:VehicleKind,overrides:OperatingRateOverrides={}){
  const r=overrides[kind]??EXTRA_OPERATING_COSTS[kind];
  if(!Number.isFinite(r.perHex)||r.perHex<0||!Number.isFinite(r.perSecond)||r.perSecond<0)throw new RangeError('Invalid operating cost rate');
  return r;
}
export function vehicleSaleQuote(v:Vehicle){
  return {proceeds:Math.floor(v.purchaseCost*SIM_CONFIG.VEHICLE_RESALE_MULT),reason:v.cargoAmount>0||v.cargoLots.length>0?'Unload cargo before selling':null};
}
export function operatingTotals(v:Pick<Vehicle,'operating'|'totalEarned'|'purchaseCost'>){
  const assessed=preciseMoney(costCategories.reduce((n,k)=>n+v.operating[k].assessed,0));
  const paid=preciseMoney(costCategories.reduce((n,k)=>n+v.operating[k].paid,0));
  return {revenue:v.totalEarned,assessed,paid,unpaid:preciseMoney(assessed-paid),
    profit:preciseMoney(v.totalEarned-assessed),purchase:v.purchaseCost};
}
export function companyFinancials(state:SimState) {
  const m=state.metrics,defence=state.conflict?.paidRecruitmentSpent??0;
  return {revenue:m.totalRevenue,assessed:m.totalOperatingAssessed,paid:m.totalOperatingPaid,unpaid:m.totalOperatingUnpaid,
    profit:preciseMoney(m.totalRevenue-m.totalOperatingAssessed),vehiclePurchases:m.totalVehicleSpent,vehicleSales:m.totalVehicleSales,
    infrastructure:m.totalInfrastructureSpent,research:m.totalResearchSpent,defence,
    netCashChange:preciseMoney(m.totalRevenue+m.totalVehicleSales-m.totalOperatingPaid-m.totalVehicleSpent-m.totalInfrastructureSpent-m.totalResearchSpent-defence)};
}
