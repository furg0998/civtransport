import type { DeliveryCredit } from '@civtransport/sim';
import type { Point2D } from './geometry.js';

export const DELIVERY_PREVIEW_SECONDS=.65;
export const DELIVERY_FLIGHT_SECONDS=1.25;
export const DELIVERY_CREDIT_SECONDS=2.8;

export interface CreditLabel extends Point2D { text:string; alpha:number }

/** Pure presentation: a single company payment, then the already-booked shares
 * fly to current transporter positions. The animation never changes the ledger. */
export function deliveryCreditLabels(age:number,amount:number,credits:readonly DeliveryCredit[],
  finalId:string,source:Point2D,targets:ReadonlyMap<string,Point2D>,zoom:number,soldIds:ReadonlySet<string>=new Set()):CreditLabel[] {
  const active=credits.filter(c=>c.amount>0);
  const split=active.some(c=>c.vehicleId!==finalId);
  if(!split){
    return age<2.2?[{x:source.x,y:source.y-age*18/zoom,text:'+$'+amount,alpha:1-age/2.2}]:[];
  }
  if(age<DELIVERY_PREVIEW_SECONDS)return [{...source,text:'+$'+amount,alpha:1}];
  if(age>=DELIVERY_CREDIT_SECONDS)return [];
  const t=Math.min(1,(age-DELIVERY_PREVIEW_SECONDS)/DELIVERY_FLIGHT_SECONDS);
  const ease=t*t*(3-2*t);
  const after=Math.max(0,age-DELIVERY_PREVIEW_SECONDS-DELIVERY_FLIGHT_SECONDS);
  const alpha=1-after/(DELIVERY_CREDIT_SECONDS-DELIVERY_PREVIEW_SECONDS-DELIVERY_FLIGHT_SECONDS);
  return active.map((credit,i)=>{
    const target=targets.get(credit.vehicleId)??source;
    const arc=Math.sin(Math.PI*t)*(12+Math.min(i,4)*5)/zoom;
    return {x:source.x+(target.x-source.x)*ease,y:source.y+(target.y-source.y)*ease-arc-after*16/zoom,
      text:'$'+credit.amount+(soldIds.has(credit.vehicleId)?' · sold':''),alpha:Math.max(0,alpha)};
  });
}
