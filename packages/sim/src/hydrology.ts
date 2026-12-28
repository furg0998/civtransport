import { directionBetween, hexDisk, hexDistance, hexKey, hexNeighbor, oppositeDir, type HexCoord } from './hex.js';
import type { HexTile } from './types.js';

export const isOpenWater = (tile: HexTile) => !!tile.water && ['lake','sea'].includes(tile.water.kind);
export const isRiverChannel = (tile: HexTile) => tile.water?.kind === 'river';
export const navigableWater = (tile?: HexTile): boolean => tile?.water?.kind === 'river' || tile?.water?.kind === 'lake';
export function nearFreshwater(tiles: Map<string,HexTile>, coord: HexCoord, distance=2): boolean {
  for(const c of hexDisk(coord,distance)){
    const tile=tiles.get(hexKey(c));
    if(tile?.water?.freshwater&&tile.water.kind!=='shore')return true;
  }
  return false;
}

/** Seeded breadth-first corridors avoid all protected placements and intersect only at chosen joins.
 * Tiny maps intentionally use the original land-only layout if there is no space for water. */
export function generateHydrology(tiles: Map<string,HexTile>, seed:number, radius:number, coastal:boolean, protectedKeys:Set<string>) {
  if(radius<3)return;
  const origin={q:0,r:0};
  const available=(t:HexTile)=>!protectedKeys.has(hexKey(t))&&t.building==='none'&&t.roadMask===0;
  const order=Array.from({length:6},(_,i)=>(i+(((seed%6)+6)%6))%6);
  const candidates=[...tiles.values()].filter(available);
  const select=(target:HexCoord, filter:(t:HexTile)=>boolean=()=>true)=>
    candidates.filter(filter).sort((a,b)=>hexDistance(a,target)-hexDistance(b,target)||a.q-b.q||a.r-b.r)[0];
  const lake=select({q:Math.round(radius*.4),r:Math.round(radius*.35)},t=>hexDistance(t,origin)<radius && hexDistance(t,origin)>=2);
  if(!lake)return;
  const body:HexTile[]=[lake];
  if(radius>=6) for(const dir of order.slice(0,3)){
    const n=tiles.get(hexKey(hexNeighbor(lake,dir)));
    if(n&&available(n)&&hexDistance(n,origin)<radius)body.push(n);
  }
  function mark(t:HexTile,kind:'river'|'lake'|'sea'){
    t.water={kind,mask:0,freshwater:kind!=='sea'};t.terrain='river';t.elevation=0;
  }
  function link(a:HexTile,b:HexTile,flow=false){
    const d=directionBetween(a,b);
    if(d<0)throw Error('Non-adjacent water link');
    a.water!.mask|=1<<d;b.water!.mask|=1<<oppositeDir(d);
    if(flow)a.water!.downstream=d;
  }
  body.forEach(t=>mark(t,'lake'));
  for(const t of body)for(const dir of order){
    const n=tiles.get(hexKey(hexNeighbor(t,dir)));
    if(n?.water?.kind==='lake')link(t,n);
  }
  let outlet=lake;
  if(coastal&&radius>=6){
    const coast=select({q:radius,r:-Math.floor(radius/2)},t=>!t.water&&hexDistance(t,origin)===radius);
    if(coast){
      mark(coast,'sea');outlet=coast;
      for(const dir of order){const n=tiles.get(hexKey(hexNeighbor(coast,dir)));if(n&&available(n)&&!n.water&&hexDistance(n,origin)===radius){mark(n,'sea');link(coast,n);}}
    }
  }
  const source=select({q:2,r:0},t=>!t.water&&hexDistance(t,origin)===2);
  function path(start:HexTile,target:HexTile):HexTile[]{
    const queue=[start],prev=new Map<string,HexTile|null>([[hexKey(start),null]]);
    for(let i=0;i<queue.length;i++){
      const t=queue[i];
      if(t===target){const result:HexTile[]=[];let at:HexTile|null=t;while(at){result.push(at);at=prev.get(hexKey(at))??null;}return result.reverse();}
      for(const d of order){
        const n=tiles.get(hexKey(hexNeighbor(t,d)));
        if(n&&!prev.has(hexKey(n))&&(n===target || (available(n)&&!n.water))){
          prev.set(hexKey(n),t);queue.push(n);
        }
      }
    }
    return [];
  }
  function carve(route:HexTile[]){
    for(let i=0;i<route.length-1;i++){const t=route[i];if(!t.water)mark(t,'river');}
    for(let i=0;i<route.length-1;i++)link(route[i],route[i+1],true);
  }
  const main=source?path(source,outlet):[];
  carve(main);
  // Tributary starts on unoccupied land and joins a nonterminal river node.
  if(main.length>=3){
    const join=main[Math.floor((main.length-1)/2)];
    const branchSource=select({q:0,r:-Math.floor(radius*.8)},t=>!t.water&&hexDistance(t,join)>=2);
    if(branchSource)carve(path(branchSource,join));
    const branch2=select({q:-Math.floor(radius*.7),r:Math.floor(radius*.55)},t=>!t.water&&hexDistance(t,join)>=2);
    if(branch2)carve(path(branch2,join));
  }
  // Dry centres along lakes/coasts retain their original terrain and elevation.
  for(const t of tiles.values()){
    if(t.water)continue;
    let mask=0,fresh=false;
    for(const d of order){const n=tiles.get(hexKey(hexNeighbor(t,d)));
      if(n&&isOpenWater(n)){mask|=1<<d;fresh||=!!n.water?.freshwater;}
    }
    if(mask)t.water={kind:'shore',mask,freshwater:fresh};
  }
}
