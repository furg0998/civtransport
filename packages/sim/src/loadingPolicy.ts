import { cargoCapacity,mixedHold } from './capacity.js';
import type {CargoLot,LoadingPolicy,ResourceKind,PlayerTechId,VehicleKind} from './types.js';
export const DEFAULT_LOADING_TIMEOUT=24;
export function validLoadingPolicy(policy?:LoadingPolicy):boolean{
  if(!policy||policy.mode==='available')return true;
  return (policy.mode==='full'||policy.mode==='percent')&&
    Number.isFinite(policy.timeoutSeconds??DEFAULT_LOADING_TIMEOUT)&&(policy.timeoutSeconds??DEFAULT_LOADING_TIMEOUT)>0&&
    (policy.mode!=='percent'||(Number.isFinite(policy.percent)&&policy.percent!>0&&policy.percent!<=100));
}
/** Target is the limiting capacity fraction; full uses whether another eligible integer unit fits. */
export function shouldDepart(policy:LoadingPolicy|undefined,kind:VehicleKind,lots:readonly CargoLot[],eligible:readonly ResourceKind[],
  waited:number,techs:readonly PlayerTechId[]=[],neutral=false):boolean {
  const units=lots.reduce((n,l)=>n+l.units,0);
  if(!units)return false;
  if(!policy||policy.mode==='available')return true;
  if(waited>=(policy.timeoutSeconds??DEFAULT_LOADING_TIMEOUT))return true;
  if(kind==='barge'){
    const hold=mixedHold(lots);
    if(eligible.every(c=>hold.fits(c)===0))return true;
    return policy.mode==='percent'&&Math.max(hold.units/hold.space,hold.weight/hold.limit)*100>=policy.percent!;
  }
  const cap=cargoCapacity(kind,eligible[0],techs,neutral).units;
  return units>=cap||(policy.mode==='percent'&&units/cap*100>=policy.percent!);
}
