import {hexKey,type HexCoord} from './hex.js';
import type {ResourceKind,SimState,WharfFlow,WharfFlowPeriod} from './types.js';
import {SIM_CONFIG} from './config.js';

export const WHARF_CARGOS:readonly ResourceKind[]=['food','wood','stone','mail'];
const emptyCargo=():Record<ResourceKind,number>=>({food:0,wood:0,stone:0,mail:0});
const emptyPeriod=():WharfFlowPeriod=>({incoming:emptyCargo(),outgoing:emptyCargo()});
export const newWharfFlow=():WharfFlow=>({current:emptyPeriod(),last:null});
/** Count only units physically accepted by a wharf or removed by a carrier. */
export function recordWharfTransfer(state:SimState,coord:HexCoord,direction:'incoming'|'outgoing',cargo:ResourceKind,units:number){
  if(units<=0||state.tiles.get(hexKey(coord))?.building!=='wharf')return;
  const flow=state.wharfFlows[hexKey(coord)]??=newWharfFlow();
  flow.current[direction][cargo]+=units;
}
export function rolloverWharfFlows(state:SimState){
  for(const flow of Object.values(state.wharfFlows)){
    flow.last=flow.current;flow.current=emptyPeriod();
  }
}
function summarize(period:WharfFlowPeriod){
  const incoming=WHARF_CARGOS.reduce((n,c)=>n+period.incoming[c],0);
  const outgoing=WHARF_CARGOS.reduce((n,c)=>n+period.outgoing[c],0);
  return {incoming,outgoing,net:incoming-outgoing,byCargo:WHARF_CARGOS.map(c=>({cargo:c,incoming:period.incoming[c],outgoing:period.outgoing[c],net:period.incoming[c]-period.outgoing[c]}))};
}
/** Read-only actual flow, not a projection. Last is the previous completed
 * game month; current counts so far in the active month. */
export function wharfThroughput(state:SimState,coord:HexCoord){
  const tile=state.tiles.get(hexKey(coord));if(tile?.building!=='wharf')return null;
  const flow=state.wharfFlows[hexKey(coord)]??newWharfFlow();
  const stock=WHARF_CARGOS.reduce((n,c)=>n+tile.stockpile[c],0);
  return {stock,capacity:SIM_CONFIG.WHARF_STORAGE,stockByCargo:{...tile.stockpile},current:summarize(flow.current),last:flow.last?summarize(flow.last):null};
}
