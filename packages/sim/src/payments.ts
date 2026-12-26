import { CARGO_DEFS,CARGO_TIME_PROFILES,SIM_CONFIG } from './config.js';
import type { ResourceKind } from './types.js';

/** Integer microdollars per unit, multiplied by whole units before summing.
 * Fragmentation of identical lots cannot increase payment. Settlement rounds once to whole dollars; raw per-unit values stay precise. */
export const MONEY_SCALE=1_000_000;
export const preciseMoney=(value:number)=>Math.round(value*MONEY_SCALE)/MONEY_SCALE;
export function paymentRetention(cargo:ResourceKind,seconds:number,neutral=false):number {
  if(!Number.isFinite(seconds)||seconds<0)throw new RangeError('Invalid elapsed cargo time');
  const {grace,halfLife,floor}=CARGO_TIME_PROFILES[cargo];
  if(!Number.isFinite(grace)||grace<0||!Number.isFinite(halfLife)||halfLife<=0||!Number.isFinite(floor)||floor<0||floor>1)
    throw new RangeError('Invalid cargo time profile');
  return neutral?1:floor+(1-floor)*2**(-Math.max(0,seconds-grace)/halfLife);
}
export function cargoPayment(cargo:ResourceKind,units:number,distance:number,seconds:number,
  urgency=1,stationBonus=1,neutral=false) {
  if(!Number.isInteger(units)||units<0||!Number.isFinite(distance)||distance<0||
    !Number.isFinite(urgency)||urgency<0||!Number.isFinite(stationBonus)||stationBonus<0)throw new RangeError('Invalid cargo payment input');
  const def=CARGO_DEFS[cargo],retention=paymentRetention(cargo,seconds,neutral);
  const unitMicros=Math.round(MONEY_SCALE*(def.basePayPerUnit+Math.max(1,distance)*def.distancePayPerUnitPerHex)*
    SIM_CONFIG.DELIVERY_PAYOUT_SCALE*urgency*stationBonus*retention);
  return {retention,unitPay:unitMicros/MONEY_SCALE,payout:unitMicros*units/MONEY_SCALE};
}

/** Cargo age and retained value are derived from original pickup, including
 * station dwell. Unknown older inventory is excluded rather than guessed. */
export function cargoTransitStatus(lots:readonly import('./types.js').CargoLot[],now:number) {
  let knownUnits=0,retained=0,oldestSeconds=0,unknownUnits=0;
  for(const lot of lots){
    if(lot.pickedUpAt===null){unknownUnits+=lot.units;continue;}
    const age=Math.max(0,now-lot.pickedUpAt);
    knownUnits+=lot.units;retained+=lot.units*paymentRetention(lot.cargo,age);
    oldestSeconds=Math.max(oldestSeconds,age);
  }
  return {retention:knownUnits?retained/knownUnits:null,oldestSeconds:knownUnits?oldestSeconds:null,unknownUnits};
}
