/**
 * Headless map diagnostic, not a forecast of actual city founding.
 * npm run build --workspace=@civtransport/sim
 * node scripts/audit-regional-map.mjs > map-audit.json
 * For a quick comparison use --quick (4 seeds per preset instead of 20).
 */
import {
  GameSimulation, MAP_SIZES, hexDistance, hexKey, hexDisk, hexNeighbor, listEdges,
  expeditionEdge, expeditionTurn, expeditionRestTile, expeditionRoutes, nearFreshwater, SIM_CONFIG, TERRAIN_DEFS,
} from '../packages/sim/dist/index.js';
const center={q:0,r:0};
const seeds=process.argv.includes('--quick')?[0,42,77,4294967295]:
  [0,1,2,3,4,5,6,7,8,9,42,77,123,1337,1729,65535,123456789,2147483648,4294967294,4294967295];
const known=()=>true;
const isDry=t=>t&&expeditionRestTile(t);
const isProducer=t=>['farm','lumber_camp','quarry'].includes(t.building);

// Distinct mountain entries matter. On rest tiles one state suffices;
// no path strings or all-pairs search. This follows the actual expedition
// movement and turn rules; it ignores fog and endurance for this structural diagnostic.
function landReach(tiles){
  const visited=new Set(['0,0/-1']),reachable=new Set(),queue=[{t:tiles.get('0,0'),entry:-1}];
  for(let i=0;i<queue.length;i++){
    const {t,entry}=queue[i];reachable.add(hexKey(t));
    for(let d=0;d<6;d++){
      const n=tiles.get(hexKey(hexNeighbor(t,d)));
      if(!n||!expeditionTurn(t,entry,d)||!Number.isFinite(expeditionEdge(tiles,t,n,known)))continue;
      const nextEntry=expeditionRestTile(n)?-1:(d+3)%6,key=hexKey(n)+'/'+nextEntry;
      if(!visited.has(key)){visited.add(key);queue.push({t:n,entry:nextEntry});}
    }
  }
  return reachable;
}
function lakeCount(tiles){
  const checked=new Set();let count=0;
  for(const t of tiles.values()){
    if(t.water?.kind!=='lake'||checked.has(hexKey(t)))continue;
    count++;const queue=[t];checked.add(hexKey(t));
    for(let i=0;i<queue.length;i++)for(const d of listEdges(queue[i].water.mask)){
      const n=tiles.get(hexKey(hexNeighbor(queue[i],d)));
      if(n?.water?.kind==='lake'&&!checked.has(hexKey(n))){checked.add(hexKey(n));queue.push(n);}
    }
  }
  return count;
}
// One deterministic greedy spacing witness, restricted to the capital's
// bridge-free land component. This is neither a mathematical maximum nor
// proof of actual discovered/budgeted routes, nor a generator acceptance gate.
function witness(tiles,eligible,cap){
  const candidates=new Set(eligible),frontier=new Set(),result=[center],excluded=new Set();
  const extend=c=>{
    for(const n of hexDisk(c,SIM_CONFIG.SETTLEMENT_MIN_SPACING-1)){excluded.add(hexKey(n));frontier.delete(hexKey(n));}
    for(const n of hexDisk(c,SIM_CONFIG.SETTLEMENT_MAX_SPACING)){
      const key=hexKey(n);if(candidates.has(key)&&!excluded.has(key))frontier.add(key);
    }
  };
  extend(center);
  while(frontier.size&&result.length<cap){
    const key=[...frontier].sort((a,b)=>hexDistance(tiles.get(b),center)-hexDistance(tiles.get(a),center)||a.localeCompare(b))[0];
    const {q,r}=tiles.get(key);const c={q,r};result.push(c);extend(c);
  }
  return result;
}
function audit(seed,size,coastal,geography){
  const t0=performance.now(),s=new GameSimulation(seed,size.radius,{geography,coastal});
  const generationMs=+(performance.now()-t0).toFixed(2),tiles=s.state.tiles;
  const reachable=landReach(tiles),terrain={},water={},producers={},outerProducers={},sites=[];
  let available=0,branches=0;
  for(const t of tiles.values()){
    terrain[t.terrain]=(terrain[t.terrain]??0)+1;
    if(t.water){water[t.water.kind]=(water[t.water.kind]??0)+1;if(t.water.kind==='river'&&listEdges(t.water.mask).length>=3)branches++;}
    if(isDry(t))available++;
    if(isProducer(t)){
      producers[t.building]=(producers[t.building]??0)+1;
      if(hexDistance(t,center)>size.radius/2)outerProducers[t.building]=(outerProducers[t.building]??0)+1;
    }
    if(t.terrain==='plains'&&t.building==='none'&&isDry(t)&&nearFreshwater(tiles,t)&&
      hexDistance(t,center)>=SIM_CONFIG.SETTLEMENT_MIN_SPACING&&
      [...hexDisk(t,1)].some(n=>{const v=tiles.get(hexKey(n));return v&&v!==t&&isDry(v)&&v.cityId===null&&v.building==='none'&&TERRAIN_DEFS[v.terrain].buildableForCity&&Number.isFinite(expeditionEdge(tiles,t,v,known));}))
      sites.push(hexKey(t));
  }
  const routes=expeditionRoutes(tiles,center,s.isDiscovered);
  const starterRoutes=[{q:-3,r:1},{q:-1,r:-3},{q:3,r:-2}].map(p=>{
    const route=routes.get(hexKey(p));const quote=route?s.previewRoadRoute(route.path,'trail'):null;
    return {site:hexKey(p),cost:quote?.cost??null,legal:quote?.ok??false};
  });
  const earlySite=sites.some(k=>{
    const t=tiles.get(k),route=routes.get(k);return route&&hexDistance(t,center)<=SIM_CONFIG.SETTLEMENT_MAX_SPACING&&
      2*route.cost<=SIM_CONFIG.ADVENTURER_ENDURANCE&&[...hexDisk(t,2)].some(c=>{const w=s.getKnownTile(c)?.water;return w?.freshwater&&w.kind!=='shore';});
  });
  const reachableSites=sites.filter(k=>reachable.has(k)),greedy=witness(tiles,reachableSites,size.cityLimit);
  const outwardSites=sites.filter(k=>hexDistance(tiles.get(k),center)>size.radius/2).length;
  return {seed,radius:size.radius,cityCap:size.cityLimit,geography,coastal,tiles:tiles.size,terrain,water,
    lakeBodies:lakeCount(tiles),confluences:branches,producers,outerProducers,dryRestTiles:available,landReachTiles:reachable.size,
    freshwaterSites:sites.length,outerFreshwaterSites:outwardSites,capitalLandReachableSites:reachableSites.length,
    greedyWitness:greedy,starterRoutes,earlySite,generationMs};
}
const rows=[];
for(const size of MAP_SIZES)for(const coastal of [false,true])for(const seed of seeds)
  for(const geography of ['waterways','regional-v1'])rows.push(audit(seed,size,coastal,geography));
const total=x=>Object.values(x).reduce((a,b)=>a+b,0);
const avg=a=>+(a.reduce((x,y)=>x+y,0)/a.length).toFixed(1);
const summary=MAP_SIZES.flatMap(size=>['waterways','regional-v1'].map(geography=>{
  const group=rows.filter(r=>r.radius===size.radius&&r.geography===geography);
  const times=group.map(r=>r.generationMs).sort((a,b)=>a-b);
  return {size:size.label,geography,samples:group.length,meanRivers:avg(group.map(r=>r.water.river??0)),
    meanLakeBodies:avg(group.map(r=>r.lakeBodies)),meanOuterProducers:avg(group.map(r=>total(r.outerProducers))),
    meanFreshwaterSites:avg(group.map(r=>r.freshwaterSites)),meanOuterFreshwaterSites:avg(group.map(r=>r.outerFreshwaterSites)),
    witnessMin:Math.min(...group.map(r=>r.greedyWitness.length)),witnessMax:Math.max(...group.map(r=>r.greedyWitness.length)),
    capWitnesses:group.filter(r=>r.greedyWitness.length>=r.cityCap).length,
    earlySites:group.filter(r=>r.earlySite).length,allStarterRoutes:group.filter(r=>r.starterRoutes.every(t=>t.legal)).length,
    generationP95Ms:times[Math.ceil(times.length*.95)-1]};
}));
console.log(JSON.stringify({note:'QA-only full-map structural comparison. Witness capped at city limit; no guarantee of maximum, explorer endurance beyond early site, or actual settlements.',summary,rows},null,2));
