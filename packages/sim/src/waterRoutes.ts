import { directionBetween, hexKey, hexNeighbor, oppositeDir,type HexCoord } from './hex.js';
import { navigableWater } from './hydrology.js';
import type { HexTile, VehicleKind } from './types.js';

export const isWaterVehicle=(kind:VehicleKind|undefined):kind is 'barge'|'sailboat'=>kind==='barge'||kind==='sailboat';
export const canNavigate=(tile:HexTile|undefined,kind:VehicleKind='barge')=>kind==='sailboat'?tile?.water?.kind==='sea':navigableWater(tile);
export const CURRENT_MULTIPLIERS={downstream:1.2,upstream:.8,calm:1} as const;

/** No land/sea shortcuts: both channel endpoints must explicitly connect. */
export function waterSpeedMultiplier(a:HexTile,b:HexTile,kind:VehicleKind='barge'):number|null {
  if(!canNavigate(a,kind)||!canNavigate(b,kind))return null;
  const d=directionBetween(a,b);if(d<0)return null;
  const aw=a.water!,bw=b.water!;
  if(!(aw.mask&(1<<d))||!(bw.mask&(1<<oppositeDir(d))))return null;
  if(kind==='sailboat')return 1;
  if(aw.downstream===d)return CURRENT_MULTIPLIERS.downstream;
  if(bw.downstream===oppositeDir(d))return CURRENT_MULTIPLIERS.upstream;
  return CURRENT_MULTIPLIERS.calm;
}
export interface WaterRoute {path:HexCoord[];cost:number}
/** Time-optimal Dijkstra (A* with zero heuristic). One edge is one logical hex.
 * Topology is immutable after generation in milestone 07; call invalidate on edits/imports. */
export class WaterRouter {
  private cache=new Map<string,WaterRoute|null>();
  constructor(private tiles:Map<string,HexTile>, private known:(coord:HexCoord)=>boolean=()=>true){}
  invalidate(){this.cache.clear();}
  find(start:HexCoord,end:HexCoord,speed:number,kind:VehicleKind='barge'):WaterRoute|null{
    if(!this.known(start)||!this.known(end))return null;
    if(!(speed>0)||!Number.isFinite(speed))return null;
    const key=hexKey(start)+'>'+hexKey(end)+'@'+speed+'@'+kind;
    const cached=this.cache.get(key);if(cached!==undefined)return cached?{path:cached.path.map(c=>({...c})),cost:cached.cost}:null;
    const sk=hexKey(start),ek=hexKey(end);
    if(!canNavigate(this.tiles.get(sk),kind)||!canNavigate(this.tiles.get(ek),kind))return null;
    const open=new Set([sk]),dist=new Map([[sk,0]]),prev=new Map<string,string>();
    while(open.size){
      const k=[...open].sort((a,b)=>dist.get(a)!-dist.get(b)!||a.localeCompare(b))[0];open.delete(k);
      if(k===ek){
        const path:HexCoord[]=[];let at:string|undefined=k;
        while(at!==undefined){const t=this.tiles.get(at)!;path.push({q:t.q,r:t.r});at=prev.get(at);}
        const result={path:path.reverse(),cost:dist.get(k)!};this.cache.set(key,result);
        return {path:result.path.map(c=>({...c})),cost:result.cost};
      }
      const a=this.tiles.get(k)!;
      for(let d=0;d<6;d++){
        const nk=hexKey(hexNeighbor(a,d)),b=this.tiles.get(nk);if(!b||!this.known(b))continue;
        const mul=waterSpeedMultiplier(a,b,kind);if(mul===null)continue;
        const next=dist.get(k)!+1/(speed*mul);
        if(next<(dist.get(nk)??Infinity)-1e-10){dist.set(nk,next);prev.set(nk,k);open.add(nk);}
      }
    }
    this.cache.set(key,null);return null;
  }
}
