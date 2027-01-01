import {SIM_CONFIG as C} from './config.js';
import {hexDistance,type HexCoord} from './hex.js';
import type {City} from './types.js';

/** The next founding's requirements account for commitments as well as
 * existing cities, so concurrent settlers cannot all pay the first price. */
export function settlementRequirements(cityCount:number,pending:number){
  const tier=Math.max(0,Math.min(C.SETTLEMENT_ESCALATION_CAP,cityCount-1+pending));
  const wealthCost=C.SETTLEMENT_BASE_WEALTH_COST+tier*C.SETTLEMENT_WEALTH_PER_CITY;
  return {minimumPopulation:C.SETTLEMENT_BASE_POP+tier*C.SETTLEMENT_POP_PER_CITY,
    minimumWealth:wealthCost+C.SETTLEMENT_RETAINED_WEALTH,wealthCost};
}

/** A frontier is local to its nearest established city, not an expedition
 * through several neighbours' hinterlands. Equal-distance sites may be
 * claimed by either neighbour; normal deterministic dispatch and reservation
 * ordering decides. Interior cities can fill a real local gap, but cannot
 * leapfrog the frontier (including across disconnected continents). */
export function localSettlementFrontier(home:City,site:HexCoord,cities:readonly City[]):boolean{
  const d=hexDistance(home.center,site);
  return d>=C.SETTLEMENT_MIN_SPACING&&d<=C.SETTLEMENT_MAX_SPACING&&
    !cities.some(city=>city.id!==home.id&&hexDistance(city.center,site)<d);
}
