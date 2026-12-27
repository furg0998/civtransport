import type { CargoLot, ResourceKind, SimState } from './types.js';
import type { HexCoord } from './hex.js';

export const lotUnits=(lots:readonly CargoLot[])=>lots.reduce((n,l)=>n+l.units,0);
export function newCargoLot(state:SimState,cargo:ResourceKind,units:number,
  source:HexCoord|null,sourceCityId:string|null,pickedUpAt:number|null,stationUsed:boolean):CargoLot {
  return {id:'lot-'+state.nextCargoLotId++,parentId:null,cargo,units,
    source:source?{...source}:null,sourceCityId,pickedUpAt,transitAgeSeconds:pickedUpAt===null?null:0,carriedHexes:{},stationUsed,legacyUnknown:source===null||pickedUpAt===null};
}
/** FIFO: unknown legacy stock first, then first pickup, then stable numeric ID. */
export function sortLots(lots:CargoLot[]) {
  lots.sort((a,b)=>(a.pickedUpAt??-Infinity)-(b.pickedUpAt??-Infinity)||Number(a.id.slice(4))-Number(b.id.slice(4)));
}
/** Move up to count whole units; split child has distinct identity and lineage. */
export function withdrawLots(state:SimState,lots:CargoLot[],count:number):CargoLot[] {
  const out:CargoLot[]=[];sortLots(lots);
  while(count>0&&lots.length){
    const l=lots[0];
    if(l.units<=count){out.push(lots.shift()!);count-=l.units;}
    else {out.push({...l,id:'lot-'+state.nextCargoLotId++,parentId:l.id,units:count,carriedHexes:{...l.carriedHexes}});l.units-=count;count=0;}
  }
  return out;
}
