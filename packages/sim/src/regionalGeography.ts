// Experimental, versioned geography for new games. All water uses the existing
// reciprocal channel/shore representation; no new terrain or travel rules.
import { SIM_CONFIG, TERRAIN_DEFS } from './config.js';
import { directionBetween, hexDisk, hexDistance, hexKey, hexNeighbor, oppositeDir, type HexCoord } from './hex.js';
import { isOpenWater, nearFreshwater } from './hydrology.js';
import type { HexTile, TerrainType } from './types.js';

const origin = {q:0,r:0};
const dirs = [0,1,2,3,4,5] as const;

/** Coordinate-hashed, independent random substreams: iteration order and the
 * number of random decisions in another pass don't shift the geography. */
function randomAt(seed:number,q:number,r:number,salt:number):number {
  let h = (seed ^ Math.imul(q,0x9e3779b1) ^ Math.imul(r,0x85ebca77) ^ Math.imul(salt,0xc2b2ae3d)) | 0;
  h = Math.imul(h ^ (h >>> 16),0x7feb352d);
  h = Math.imul(h ^ (h >>> 15),0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(seed:number,c:HexCoord,scale:number,salt:number):number {
  // Euclidean planar coordinates of the axial hex centres.
  const x=(c.q+c.r*.5)/scale,y=c.r*.8660254/scale;
  const q=Math.floor(x),r=Math.floor(y),u=x-q,v=y-r;
  const smooth=(t:number)=>t*t*(3-2*t);
  const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
  return mix(mix(randomAt(seed,q,r,salt),randomAt(seed,q+1,r,salt),smooth(u)),
    mix(randomAt(seed,q,r+1,salt),randomAt(seed,q+1,r+1,salt),smooth(u)),smooth(v));
}
interface Climate {height:number;moisture:number}
function climate(seed:number,c:HexCoord,radius:number):Climate {
  // Smaller maps still contain several regions instead of one broad
  // noise cell covering the whole playable world.
  const broad=noise(seed,c,Math.min(16,Math.max(9,radius*.7)),1),detail=noise(seed,c,5,2);
  return {height:broad*.74+detail*.26,moisture:noise(seed,c,Math.min(13,Math.max(8,radius*.65)),3)*.78+noise(seed,c,4,4)*.22};
}
function terrainAt({height,moisture}:Climate):TerrainType {
  if(height>.71)return 'mountain';
  if(height>.56)return 'hills';
  if(height<.32&&moisture>.57)return 'marsh';
  if(moisture>.49)return 'forest';
  return 'plains';
}
function setTerrain(t:HexTile,terrain:TerrainType) {
  t.terrain=terrain;t.elevation=TERRAIN_DEFS[terrain].elevation;
}
function wet(t:HexTile,kind:'river'|'lake'|'sea') {
  t.water={kind,mask:0,freshwater:kind!=='sea'};setTerrain(t,'river');
}
function link(a:HexTile,b:HexTile,flow=false) {
  const d=directionBetween(a,b);
  if(d<0||!a.water||!b.water)throw new Error('Invalid generated water edge');
  a.water.mask|=1<<d;b.water.mask|=1<<oppositeDir(d);
  if(flow)a.water.downstream=d;
}

/**
 * Partition the world before hydrology. A two-sided erosion of the labelled
 * regions yields at least two saltwater hexes between landmasses; a seeded
 * third layer along parts of the channels makes their widths less uniform.
 * Only the largest connected piece of each region survives as land.
 */
function continentalMask(tiles:Map<string,HexTile>,seed:number,radius:number,starterLake:HexCoord):HexTile[][] {
  const count=radius<=15?2:radius<=30?3:radius<=60?4:5;
  const labels=new Map<string,number>();
  const angle=randomAt(seed,0,0,51)*Math.PI*2;
  const anchors=[{x:0,y:0},...Array.from({length:count-1},(_,i)=>{
    const a=angle+i*2*Math.PI/(count-1);
    return {x:Math.cos(a)*radius*.82,y:Math.sin(a)*radius*.82};
  })];
  for(const t of tiles.values()){
    const k=hexKey(t);
    if(count===2){
      // A northern island on the tightest map leaves the starter's river,
      // industries and first-settlement approach on the larger island.
      const cut=-5-Math.floor(noise(seed,{q:t.q,r:0},5,52)*3);
      labels.set(k,t.r<=cut?1:0);
    }else{
      const x=t.q+t.r*.5+(noise(seed,t,9,53)-.5)*6;
      const y=t.r*.8660254+(noise(seed,t,9,54)-.5)*6;
      let label=0,best=Infinity;
      for(let i=0;i<anchors.length;i++){
        const a=anchors[i],d=(x-a.x)**2+(y-a.y)**2;
        if(d<best){best=d;label=i;}
      }
      // Keep the short starting river and lake together, even with a
      // channel on the southern side of the capital's landmass.
      if(hexDistance(t,origin)<=7||hexDistance(t,starterLake)<=4)label=0;
      labels.set(k,label);
    }
  }
  const sea=new Set<string>();
  const groups=Array.from({length:count},()=>[] as HexTile[]);
  for(const t of tiles.values()){
    const k=hexKey(t),label=labels.get(k)!,d=hexDistance(t,origin);
    const rim=radius-d,coast=noise(seed,t,5,55);
    const outer=rim===0||(rim===1&&coast>.52&&hexDistance(t,starterLake)>3)||
      (rim===2&&coast>.8&&hexDistance(t,starterLake)>4);
    const boundary=dirs.some(dir=>{const n=labels.get(hexKey(hexNeighbor(t,dir)));return n!==undefined&&n!==label;});
    // Widen one side only; boundary label changes originally had two
    // erosion layers. Intersections and ocean mouths can be wider.
    const widen=count===2?t.q>=2+Math.floor(randomAt(seed,0,0,58)*4):noise(seed,t,6,56)>.49;
    const extra=label>0&&widen&&[...hexDisk(t,2)].some(c=>{
      const n=labels.get(hexKey(c));return n!==undefined&&n<label;
    });
    if(outer||boundary||extra)sea.add(k);else groups[label].push(t);
  }
  const seen=new Set<string>();
  const landmasses:HexTile[][]=[];
  for(const cells of groups){
    let largest:HexTile[]=[];
    for(const t of cells){
      const k=hexKey(t);if(seen.has(k))continue;
      const component=[t],label=labels.get(k);seen.add(k);
      for(let i=0;i<component.length;i++)for(const dir of dirs){
        const key=hexKey(hexNeighbor(component[i],dir));
        if(labels.get(key)===label&&!sea.has(key)&&!seen.has(key)){
          seen.add(key);component.push(tiles.get(key)!);
        }
      }
      // The capital component always wins for label zero.
      if(component.some(c=>c.q===0&&c.r===0)||
         (!largest.some(c=>c.q===0&&c.r===0)&&component.length>largest.length))largest=component;
    }
    const retained=new Set(largest.map(hexKey));
    for(const t of cells)if(!retained.has(hexKey(t)))sea.add(hexKey(t));
    landmasses.push(largest);
  }
  // All ocean cells use ordinary saltwater masks, including the entire rim.
  for(const k of sea)wet(tiles.get(k)!,'sea');
  for(const k of sea){
    const t=tiles.get(k)!;
    for(const dir of dirs){const n=tiles.get(hexKey(hexNeighbor(t,dir)));if(n?.water?.kind==='sea')link(t,n);}
  }
  return landmasses;
}

interface QueueNode {tile:HexTile;cost:number}
/** Small binary priority queue; watershed searches are bounded to a local
 * disk, rather than repeatedly scanning/sorting the entire world. */
class MinQueue {
  private nodes:QueueNode[]=[];
  push(node:QueueNode) {
    const a=this.nodes;let i=a.length;a.push(node);
    while(i){const p=(i-1)>>1;if(a[p].cost<=node.cost)break;a[i]=a[p];i=p;}
    a[i]=node;
  }
  pop():QueueNode|undefined {
    const a=this.nodes,first=a[0],last=a.pop();
    if(a.length&&last){let i=0;while(i*2+1<a.length){
      let child=i*2+1;if(child+1<a.length&&a[child+1].cost<a[child].cost)child++;
      if(a[child].cost>=last.cost)break;a[i]=a[child];i=child;
    }a[i]=last;}
    return first;
  }
}
interface Drainage {next:Map<string,HexTile>;cost:Map<string,number>}

export function generateRegionalGeography(tiles:Map<string,HexTile>,seed:number,radius:number,coastal:boolean,protectedKeys:Set<string>,continents=false) {
  const fields=new Map<string,Climate>();
  const at=(c:HexCoord)=>tiles.get(hexKey(c));
  const available=(t:HexTile)=>!protectedKeys.has(hexKey(t))&&t.building==='none'&&!t.roadMask&&!t.water;
  for(const t of tiles.values()){
    const f=climate(seed,t,radius);fields.set(hexKey(t),f);
    if(available(t))setTerrain(t,terrainAt(f));
  }
  const field=(t:HexTile)=>fields.get(hexKey(t))!;
  const neighbours=(t:HexCoord)=>dirs.map(d=>at(hexNeighbor(t,d))).filter((n):n is HexTile=>!!n);
  const local=(c:HexCoord,r:number)=>[...hexDisk(c,r)].map(at).filter((n):n is HexTile=>!!n);
  // The initial valley is the one deliberately friendly part of the map.
  // It supplies observed fresh water and a dry 5-hex first-settlement approach.
  const spring:HexCoord[]=[{q:2,r:0},{q:2,r:1},{q:2,r:2},{q:1,r:3},{q:1,r:4}];
  const springKeys=new Set(spring.map(hexKey));
  const lakeTarget={q:1+Math.floor(randomAt(seed,0,0,11)*3),r:7+Math.floor(randomAt(seed,0,0,12)*2)};
  const landmasses=continents?continentalMask(tiles,seed,radius,lakeTarget):[];
  const waterFree=(t:HexTile)=>available(t)&&!springKeys.has(hexKey(t));

  function waterBody(center:HexTile,kind:'lake'|'sea',size:number):HexTile[] {
    const body=[center];wet(center,kind);
    // Expand one connected, irregular shape, never more than 5 hexes
    // across for lakes (two rings around the lake centre).
    while(body.length<size){
      const candidates=new Map<string,HexTile>();
      for(const t of body)for(const n of neighbours(t))if(waterFree(n)&&hexDistance(center,n)<=(kind==='lake'?2:5)&&
        !neighbours(n).some(adj=>adj.water&&!body.includes(adj)))
        candidates.set(hexKey(n),n);
      const next=[...candidates.values()].sort((a,b)=>
        (field(a).height+randomAt(seed,a.q,a.r,21)*.18)-(field(b).height+randomAt(seed,b.q,b.r,21)*.18))[0];
      if(!next)break;
      wet(next,kind);body.push(next);
    }
    const keys=new Set(body.map(hexKey));
    for(const t of body)for(const n of neighbours(t))if(keys.has(hexKey(n)))link(t,n);
    return body;
  }

  function drainage(body:HexTile[],center:HexTile,range:number,first=false):Drainage {
    // Grow a least-cost drainage tree outward from the basin. Rivers trace
    // it backwards to the lake/sea: shared suffixes become real confluences
    // with exactly one downstream arm. High rocky ridges are costly;
    // outside the starter valley, avoid mountain tiles entirely.
    const next=new Map<string,HexTile>(),cost=new Map<string,number>(),queue=new MinQueue();
    for(const t of body){cost.set(hexKey(t),0);queue.push({tile:t,cost:0});}
    const terminal=hexKey(spring[spring.length-1]);
    for(let node=queue.pop();node;node=queue.pop()){
      const t=node.tile;if(node.cost!==cost.get(hexKey(t)))continue;
      for(const n of neighbours(t)){
        const key=hexKey(n);
        if(!available(n)||hexDistance(center,n)>range||(!first&&n.terrain==='mountain')||
           (springKeys.has(key)&&!(first&&key===terminal)))continue;
        if(key!==terminal&&neighbours(n).some(adj=>adj.water&&adj.water.kind!=='shore'&&!body.includes(adj)))continue;
        const f=field(n),uphill=Math.max(0,field(t).height-f.height);
        const score=node.cost+1+f.height*3+uphill*8+(n.terrain==='mountain'?12:0)+randomAt(seed,n.q,n.r,22)*.8;
        if(score>=(cost.get(key)??Infinity))continue;
        cost.set(key,score);next.set(key,t);queue.push({tile:n,cost:score});
      }
    }
    return {next,cost};
  }
  function carve(start:HexTile,tree:Drainage):HexTile[] {
    const route:HexTile[]=[];
    let t=start;
    while(!t.water){
      const next=tree.next.get(hexKey(t));if(!next)break;
      if(!next.water&&!tree.next.has(hexKey(next)))break;
      route.push(t);t=next;
    }
    if(!t.water)return [];
    route.push(t);
    for(let i=0;i<route.length-1;i++)if(!route[i].water)wet(route[i],'river');
    for(let i=0;i<route.length-1;i++)link(route[i],route[i+1],true);
    return route;
  }
  function tributaries(body:HexTile[],center:HexTile,range:number,first=false) {
    const tree=drainage(body,center,range,first);
    if(first){
      const tail=at(spring[spring.length-1])!;
      if(!carve(tail,tree).length)throw new Error('Unable to connect the starting river to its lake');
      // Preserve the dry bank and early sites, only force this short headwater.
      for(const c of spring.slice(0,-1))wet(at(c)!,'river');
      for(let i=0;i<spring.length-1;i++)link(at(spring[i])!,at(spring[i+1])!,true);
    }
    const sources:HexTile[]=[];
    const candidates=local(center,range).filter(t=>waterFree(t)&&tree.next.has(hexKey(t))&&
      hexDistance(t,center)>=Math.max(4,Math.floor(range*.55)));
    // Prefer higher headwaters far from the outlet, and separated from one another.
    for(let branch=0;branch<3;branch++){
      const source=candidates.filter(t=>waterFree(t)&&sources.every(s=>hexDistance(t,s)>=5))
        .sort((a,b)=> {
          const score=(t:HexTile)=>field(t).height*3+hexDistance(t,center)*.24+randomAt(seed,t.q,t.r,30+branch)*1.4;
          return score(b)-score(a);
        })[0];
      if(!source)break;
      const route=carve(source,tree);
      if(route.length>1)sources.push(source);
    }
  }
  // A nearby lake with a few variable full-water hexes. This is the
  // controlled exception to the regional catchments, not a road network.
  const starterLake=local(lakeTarget,2).filter(t=>waterFree(t)&&(!continents||!neighbours(t).some(n=>n.water?.kind==='sea'))).sort((a,b)=>
    (hexDistance(a,lakeTarget)*.12+field(a).height)-(hexDistance(b,lakeTarget)*.12+field(b).height))[0]!;
  const starterBody=waterBody(starterLake,'lake',3+Math.floor(randomAt(seed,0,0,13)*5));
  tributaries(starterBody,starterLake,13,true);

  // Coastal games get a wider connected sea, never a freshwater source.
  if(coastal&&!continents){
    const angle=Math.floor(randomAt(seed,0,0,14)*6),edge=hexNeighbor(origin,angle);
    const target={q:edge.q*radius,r:edge.r*radius};
    const coast=local(target,4).filter(t=>waterFree(t)&&hexDistance(t,origin)===radius)
      .sort((a,b)=>hexDistance(a,target)-hexDistance(b,target))[0];
    if(coast){
      const sea=waterBody(coast,'sea',12+Math.floor(randomAt(seed,0,0,15)*13));
      tributaries(sea,coast,12);
    }
  }
  // Jittered catchment grid: the number of distinct regional watersheds
  // grows with map area, not just the length of one central river.
  const spacing=18,anchors:HexTile[]=[starterLake];
  const candidates:HexTile[]=[];
  for(let q=-radius;q<=radius;q+=spacing)for(let r=-radius;r<=radius;r+=spacing){
    const target={q:q+Math.round(randomAt(seed,q,r,16)*10)-5,r:r+Math.round(randomAt(seed,q,r,17)*10)-5};
    const options=local(target,5).filter(t=>waterFree(t)&&hexDistance(t,origin)>=9&&hexDistance(t,origin)<=radius-2&&
      field(t).height<.61&&!neighbours(t).some(n=>n.water&&n.water.kind!=='shore'));
    const anchor=options.sort((a,b)=>
      (field(a).height+hexDistance(target,a)*.075)-(field(b).height+hexDistance(target,b)*.075))[0];
    if(anchor)candidates.push(anchor);
  }
  for(const anchor of candidates.sort((a,b)=>randomAt(seed,a.q,a.r,18)-randomAt(seed,b.q,b.r,18))){
    if(!waterFree(anchor)||anchors.some(a=>hexDistance(a,anchor)<12)||
       neighbours(anchor).some(n=>n.water&&n.water.kind!=='shore'))continue;
    anchors.push(anchor);
    const size=2+Math.floor(randomAt(seed,anchor.q,anchor.r,19)*10);
    const lake=waterBody(anchor,'lake',size);
    tributaries(lake,anchor,10+Math.floor(randomAt(seed,anchor.q,anchor.r,20)*4));
  }

  // Remote continents need not be easy to settle, but give each a
  // freshwater watershed even if the sparse grid missed a whole island.
  for(const land of landmasses){
    if(land.some(t=>t.water?.kind==='lake'||t.water?.kind==='river'))continue;
    const anchor=land.filter(t=>waterFree(t)&&!neighbours(t).some(n=>n.water))
      .sort((a,b)=>field(a).height-field(b).height)[0];
    if(anchor){
      const lake=waterBody(anchor,'lake',3+Math.floor(randomAt(seed,anchor.q,anchor.r,57)*4));
      tributaries(lake,anchor,10);
    }
  }

  // Low lying, river-adjacent land forms valley bottoms and occasional
  // wetlands; high ridges/catchment divides stay intact.
  for(const t of tiles.values()){
    if(!available(t))continue;
    const near=neighbours(t);
    if(near.some(n=>n.water?.kind==='river'||n.water?.kind==='lake')&&field(t).height<.65){
      const f=field(t);
      setTerrain(t,f.height<.27&&f.moisture>.7?'marsh':f.moisture>.65?'forest':'plains');
    }
  }

  for(const t of tiles.values()){
    if(t.water)continue;
    let mask=0,fresh=false;
    for(const d of dirs){const n=at(hexNeighbor(t,d));
      if(n&&isOpenWater(n)){mask|=1<<d;fresh||=!!n.water?.freshwater;}
    }
    if(mask)t.water={kind:'shore',mask,freshwater:fresh};
  }

  // Regional producers arise from terrain rather than identical clusters.
  // Each 12×12 region can support a small number, depending on usable land;
  // no town or speculative industry chain is created by this pass.
  const regions=new Map<string,HexTile[]>();
  for(const t of tiles.values()){
    if(hexDistance(t,origin)<6||protectedKeys.has(hexKey(t))||t.building!=='none'||
       (t.water&&t.water.kind!=='shore')||!['plains','forest','hills'].includes(t.terrain))continue;
    const region=hexKey({q:Math.floor(t.q/12),r:Math.floor(t.r/12)});
    const list=regions.get(region)??[];list.push(t);regions.set(region,list);
  }
  const producers=new Set([...tiles.values()].filter(t=>t.building==='farm'||t.building==='lumber_camp'||t.building==='quarry').map(hexKey));
  const hasProducer=(t:HexTile)=>[...hexDisk(t,3)].some(c=>producers.has(hexKey(c)));
  for(const cells of regions.values()){
    const quota=Math.min(3,Math.floor(cells.length/36));
    const ranked=cells.map(t=>{
      const f=field(t),fresh=nearFreshwater(tiles,t,3);
      const score=t.terrain==='plains'?(fresh?1.15:f.moisture*.8):t.terrain==='forest'?f.moisture+.2:f.height+.1;
      return {t,score:score+randomAt(seed,t.q,t.r,40)*.65};
    }).sort((a,b)=>b.score-a.score);
    let placed=0;
    for(const {t} of ranked){
      if(placed>=quota)break;
      if(hasProducer(t)||!neighbours(t).some(n=>!n.water&&['plains','forest','hills'].includes(n.terrain)&&n.building==='none'))continue;
      if(t.terrain==='plains'){t.building='farm';t.productionRate={food:SIM_CONFIG.FARM_PRODUCTION_RATE};t.stockpile.food=30;}
      else if(t.terrain==='forest'){t.building='lumber_camp';t.productionRate={wood:SIM_CONFIG.LUMBER_PRODUCTION_RATE};t.stockpile.wood=SIM_CONFIG.LUMBER_INITIAL_STOCK;}
      else {t.building='quarry';t.productionRate={stone:SIM_CONFIG.QUARRY_PRODUCTION_RATE};t.stockpile.stone=SIM_CONFIG.QUARRY_INITIAL_STOCK;}
      producers.add(hexKey(t));placed++;
    }
  }

  // Wood must not compete with the general producer quota: fertile valleys
  // otherwise win the ranking and can leave the whole map with only the
  // hand-placed starter camp. On continental maps, distribute camps across
  // each landmass in proportion to its area, where forest actually exists.
  for (const land of landmasses) {
    const camps = land.filter(t => t.building === 'lumber_camp');
    const capitalLand = land.some(t => hexDistance(t, origin) === 0);
    const target = Math.max(capitalLand ? 2 : 1,
      Math.ceil(land.length / 240));
    const eligible = land.filter(t => t.terrain === 'forest' && t.building === 'none' &&
      !protectedKeys.has(hexKey(t)) && (!t.water || t.water.kind === 'shore') &&
      neighbours(t).some(n => (!n.water || n.water.kind === 'shore') &&
        ['plains','forest','hills'].includes(n.terrain)))
      .sort((a,b) => Number(hexDistance(b,origin)>5) - Number(hexDistance(a,origin)>5) ||
        randomAt(seed,b.q,b.r,61) - randomAt(seed,a.q,a.r,61));
    // Prefer well-separated forest sites, with a stable seed-based tie break.
    // Relax spacing on small/sparse islands, but never manufacture forest
    // or overwrite a previous producer to make a quota.
    for (const spacing of [5, 2]) {
      while (camps.length < target) {
        const t = eligible.find(t => t.building === 'none' &&
          camps.every(c => hexDistance(t, c) >= spacing));
        if (!t) break;
        t.building = 'lumber_camp';
        t.productionRate = {wood: SIM_CONFIG.LUMBER_PRODUCTION_RATE};
        t.stockpile.wood = SIM_CONFIG.LUMBER_INITIAL_STOCK;
        camps.push(t);
      }
    }
    // Rare dry seeds have almost no forest after coast and hydrology passes.
    // Ensure the capital's continent has a second source by generating a
    // small woodland on unused dry plains, without changing water or routes.
    if (capitalLand && camps.length < 2) {
      const patch = land.filter(t => t.terrain === 'plains' && !t.water &&
        t.building === 'none' && !t.roadMask && !protectedKeys.has(hexKey(t)) &&
        hexDistance(t,origin) > 5 && camps.every(c => hexDistance(t,c) >= 3) &&
        neighbours(t).some(n => n.terrain === 'plains' && !n.water &&
          n.building === 'none' && !n.roadMask && !protectedKeys.has(hexKey(n))))
        .sort((a,b) => field(b).moisture - field(a).moisture)[0];
      if (patch) {
        setTerrain(patch,'forest');
        const neighbour=neighbours(patch).find(n=>n.terrain==='plains'&&!n.water&&
          n.building==='none'&&!n.roadMask&&!protectedKeys.has(hexKey(n)));
        if(neighbour)setTerrain(neighbour,'forest');
        patch.building='lumber_camp';
        patch.productionRate={wood:SIM_CONFIG.LUMBER_PRODUCTION_RATE};
        patch.stockpile.wood=SIM_CONFIG.LUMBER_INITIAL_STOCK;
      }
    }
  }
}
