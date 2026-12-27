import {directionBetween, hexKey, hexNeighbor, hexDistance, oppositeDir, type HexCoord} from './hex.js';
import {isRoadMaskAllowed,isRoadMaskComplete} from './terrainAccess.js';
import type {HexTile, Expedition} from './types.js';

export const EXPEDITION_COST = {plains:1,forest:1.5,hills:2,mountain:3,marsh:2,river:Infinity} as const;
const roadCost = {none:Infinity,trail:.7,dirt:.5,cobble:.4,bridge:.5} as const;
type Known = (coord:HexCoord)=>boolean;
export interface Trail { path:HexCoord[]; cost:number }

/** Symmetric edge costs: both halves of the edge are traversed. Full water
 * is impassable except a complete, reciprocal, one-channel bridge. */
export function expeditionEdge(tiles:Map<string,HexTile>, a:HexCoord,b:HexCoord,known:Known):number {
  const d=directionBetween(a,b), x=tiles.get(hexKey(a)),y=tiles.get(hexKey(b));
  if(d<0||!x||!y||!known(a)||!known(b))return Infinity;
  const back=oppositeDir(d), reciprocal=!!(x.roadMask&(1<<d))&&!!(y.roadMask&(1<<back));
  if([x,y].some(t=>t.water?.kind==='lake'||t.water?.kind==='sea'))return Infinity;
  if(x.water?.kind==='river'&&y.water?.kind==='river')return Infinity;
  for(const [t,dir] of [[x,d],[y,back]] as const){
    if(t.water?.kind==='river'&&(!reciprocal||!isRoadMaskComplete(t,t.roadMask)))return Infinity;
    if(!isRoadMaskAllowed(t,1<<dir))return Infinity;
  }
  if(reciprocal)return Math.max(roadCost[x.roadSurface],roadCost[y.roadSurface]);
  return (EXPEDITION_COST[x.terrain]+EXPEDITION_COST[y.terrain])/2;
}
/** A mountain pass cannot turn through an unauthored pair of ports. */
export function expeditionTurn(tile:HexTile, entry:number, exit:number):boolean {
  return entry===exit||entry<0||isRoadMaskAllowed(tile,(1<<entry)|(1<<exit));
}
export function expeditionRestTile(t:HexTile):boolean {
  return t.terrain!=='mountain'&&t.terrain!=='river'&&t.water?.kind!=='lake'&&t.water?.kind!=='sea'&&t.water?.kind!=='river';
}
export function expeditionRoutes(tiles:Map<string,HexTile>, start:HexCoord, known:Known, entry=-1):Map<string,Trail> {
  const routes=new Map<string,Trail>(), seen=new Map<string,number>(), queued=new Map<string,number>();
  const queue:{pos:HexCoord; entry:number; path:HexCoord[]; cost:number}[]=[{pos:start,entry,path:[start],cost:0}];
  while(queue.length){
    queue.sort((a,b)=>b.cost-a.cost);
    const n=queue.pop()!,key=hexKey(n.pos),t=tiles.get(key);
    const state=key+'/'+(t&&expeditionRestTile(t)?-1:n.entry);
    if(!t||!known(t)||(seen.get(state)??Infinity)<=n.cost+1e-9)continue;
    seen.set(state,n.cost);
    if(!routes.has(key))routes.set(key,{path:n.path,cost:n.cost});
    for(let d=0;d<6;d++){
      if(!expeditionTurn(t,n.entry,d))continue;
      const next=hexNeighbor(n.pos,d),edge=expeditionEdge(tiles,n.pos,next,known);
      if(!Number.isFinite(edge))continue;
      const nt=tiles.get(hexKey(next))!, ns=hexKey(next)+'/'+(expeditionRestTile(nt)?-1:oppositeDir(d)),newCost=n.cost+edge;
      if(newCost+1e-9>=(queued.get(ns)??Infinity)||newCost+1e-9>=(seen.get(ns)??Infinity))continue;
      queued.set(ns,newCost);
      queue.push({pos:next,entry:oppositeDir(d),path:[...n.path,next],cost:newCost});
    }
  }
  return routes;
}
export function chooseFrontier(tiles:Map<string,HexTile>, group:Expedition,home:HexCoord,known:Known):Trail|undefined {
  const from=expeditionRoutes(tiles,group.pos,known,group.entry), back=expeditionRoutes(tiles,home,known);
  let best:Trail|undefined,score=-Infinity;
  for(const [key,route] of from){
    const t=tiles.get(key)!;
    if(!expeditionRestTile(t)||route.path.length<2)continue;
    const unknown=Array.from({length:6},(_,d)=>hexNeighbor(t,d)).filter(n=>tiles.has(hexKey(n))&&!known(n)).length;
    const reserve=back.get(key)?.cost??Infinity;
    if(!unknown||route.cost+reserve>group.endurance+1e-9)continue;
    // Aim outward, choose nearby frontier rather than unrelated cheap road loops.
    const value=unknown*2+hexDistance(home,t)*.35-route.cost*.7;
    if(value>score){score=value;best=route;}
  }
  return best;
}
