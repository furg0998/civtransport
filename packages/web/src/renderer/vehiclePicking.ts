import type { Point2D } from './geometry.js';
import type { VehicleHitBounds } from './sprites.js';

export interface VehiclePickCandidate {
  id: string;
  position: Point2D;
  bounds: VehicleHitBounds;
}

/** Picking is independent of the draw rectangle and device pixel ratio.
 * Keep the existing 4 CSS px mouse padding. On touch/pen, offer at least a
 * 32 CSS px target centred on the silhouette, without growing the art.
 * Actual silhouette bounds beat padded-only hits; otherwise pick the
 * nearest centre when several transporters are close together. */
export function pickVehicleInWorld(point: Point2D, candidates: readonly VehiclePickCandidate[],
  zoom: number, touch = false): string | null {
  const pad=4/zoom, minHalf=touch?16/zoom:0;
  let bestId: string|null=null,bestDistance=Infinity,bestActual=false;
  for(const {id,position:p,bounds:b} of candidates){
    const centreY=p.y+(b.bottom-b.top)/2;
    const halfH=(b.top+b.bottom)/2;
    const dx=Math.abs(point.x-p.x),dy=Math.abs(point.y-centreY);
    if(dx>Math.max(b.halfW+pad,minHalf)||dy>Math.max(halfH+pad,minHalf))continue;
    const actual=dx<=b.halfW&&dy<=halfH;
    const distance=Math.hypot(dx,dy);
    if((actual&&!bestActual)||(actual===bestActual&&distance<bestDistance)){
      bestId=id;bestActual=actual;bestDistance=distance;
    }
  }
  return bestId;
}
