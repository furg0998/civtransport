import { CARGO_DEFS,CARGO_TIME_PROFILES,SIM_CONFIG } from './config.js';
import type { CargoLot, DeliveryCredit, ResourceKind } from './types.js';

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

/** Effective payment age is advanced by simulation only while held in transit.
 * First pickup remains separately available for wall-clock journey history. */
export function cargoTransitStatus(lots:readonly CargoLot[]) {
  let knownUnits=0,retained=0,oldestSeconds=0,unknownUnits=0;
  for(const lot of lots){
    if(lot.pickedUpAt===null||lot.transitAgeSeconds===null){unknownUnits+=lot.units;continue;}
    const age=lot.transitAgeSeconds;
    knownUnits+=lot.units;retained+=lot.units*paymentRetention(lot.cargo,age);
    oldestSeconds=Math.max(oldestSeconds,age);
  }
  return {retention:knownUnits?retained/knownUnits:null,oldestSeconds:knownUnits?oldestSeconds:null,unknownUnits};
}

/** Allocate each lot's raw value by actual loaded distance, then apportion the
 * rounded, authoritative city payment by largest remainder. No relay cash is
 * minted. Repeated legs by one carrier are aggregated; zero-distance/legacy
 * contributions fall back to the final carrier. Stable tie-breaking. */
export function allocateDeliveryCredits(lots:readonly CargoLot[],rawPayouts:readonly number[],payout:number,finalId:string):DeliveryCredit[] {
  const weights=new Map<string,number>();
  const add=(id:string,value:number)=>weights.set(id,(weights.get(id)??0)+value);
  for(let i=0;i<lots.length;i++){
    const entries=Object.entries(lots[i].carriedHexes).filter(([,d])=>d>0);
    const distance=entries.reduce((n,[,d])=>n+d,0);
    if(!distance){add(finalId,rawPayouts[i]);continue;}
    for(const [id,d] of entries)add(id,rawPayouts[i]*d/distance);
  }
  const total=[...weights.values()].reduce((a,b)=>a+b,0);
  if(total<=0)return [{vehicleId:finalId,amount:payout}];
  const shares=[...weights].map(([vehicleId,weight])=>{
    const exact=payout*weight/total,amount=Math.floor(exact);
    return {vehicleId,amount,remainder:exact-amount};
  });
  shares.sort((a,b)=>b.remainder-a.remainder||a.vehicleId.localeCompare(b.vehicleId));
  const remaining=payout-shares.reduce((n,s)=>n+s.amount,0);
  for(let i=0;i<remaining;i++)shares[i].amount++;
  return shares.map(({vehicleId,amount})=>({vehicleId,amount})).sort((a,b)=>a.vehicleId.localeCompare(b.vehicleId));
}
