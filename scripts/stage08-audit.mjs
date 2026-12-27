/** Build sim first. Fixed-seed non-browser integration audit. No production state edits
 * except declared equal starting cash and separate accelerated founding fixture. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {GameSimulation,SIM_CONFIG as C,hexKey,hexDistance,hexNeighbor,expeditionRoutes,nearFreshwater,WaterRouter,isRoadMaskComplete} from '../packages/sim/dist/index.js';
const out=process.env.CIV_STAGE08_OUT??'docs/evidence/stage-08d';await mkdir(out,{recursive:true});
const seeds=[40,41,42,43,44], FARM={q:-3,r:1},WOOD={q:-1,r:-3},STONE={q:3,r:-2};
const check=(r)=>{if(!r.ok)throw Error(r.reason);return r;};
function routes(s,start){return expeditionRoutes(s.state.tiles,start,c=>{const t=s.getKnownTile(c);return !!t&&!['mountain','river','marsh'].includes(t.terrain);});}
function quote(s,path){for(const surface of ['dirt','trail']){const q=s.previewRoadRoute(path,surface);if(q.ok)return {path,surface,cost:q.cost};}return null;}
function build(s,q){if(q&&q.path.length>1)check(s.buildRoadRoute(q.path,q.surface,q.cost));}
function connect(s,a,b){const path=routes(s,a).get(hexKey(b))?.path;return path?quote(s,path):null;}
function direct(s,source,dest,cargo){
  const q=connect(s,source,dest);if(!q)return false;build(s,q);
  const v=check(s.buyVehicle('donkey',source)).vehicle;check(s.assignOrder(v.id,{origin:source,destination:dest,cargo,repeat:true}));return true;
}
function aligned(s){
  const h=s.state.cities[0].center,r=routes(s,h);
  const candidates=[...r.values()].filter(v=>v.path.length>=4&&hexDistance(h,v.path.at(-1))===5)
    .sort((a,b)=>hexDistance(h,b.path.at(-1))-hexDistance(h,a.path.at(-1))||a.cost-b.cost);
  for(const v of candidates){const q=quote(s,v.path);if(q){build(s,q);return q;}}return null;
}
function multimodal(s,source,dest,cargo){
  const sr=routes(s,source),dr=routes(s,dest),water=new WaterRouter(s.state.tiles,s.isDiscovered);
  const docks=[...s.state.tiles.values()].flatMap(t=>s.wharfDockEdges(t).filter(d=>s.previewWharf(t,d).ok).map(d=>({t,d,n:hexNeighbor(t,d)})));
  let best=null;
  for(const a of docks){
    const p=sr.get(hexKey(a.t))?.path;if(!p||p.length<2)continue;
    for(const b of docks){
      if(hexKey(a.t)===hexKey(b.t))continue;
      const q=dr.get(hexKey(b.t))?.path;if(!q||q.length<2)continue;
      const w=water.find(a.n,b.n,1);if(!w||w.path.length<2)continue;
      const aq=quote(s,p),bq=quote(s,[...q].reverse());if(!aq||!bq)continue;
      const rank=p.length+q.length+w.cost*.4;
      if(!best||rank<best.rank)best={a,b,aq,bq,w,rank};
    }
  }
  if(!best)return null;
  const {a,b,aq,bq,w}=best;build(s,aq);
  // Requote after first route (shared segments can change price).
  const q=quote(s,bq.path);if(!q)return null;build(s,q);
  check(s.buildWharf(a.t,a.d));check(s.buildWharf(b.t,b.d));
  const feeder=check(s.buyVehicle('donkey',source)).vehicle,barge=check(s.buyVehicle('barge',a.t)).vehicle,last=check(s.buyVehicle('donkey',b.t)).vehicle;
  check(s.assignOrder(feeder.id,{origin:source,destination:a.t,cargo,repeat:true}));
  check(s.assignBargeOrder(barge.id,{stops:[{wharf:a.t,load:[cargo],unload:[]},{wharf:b.t,load:[],unload:[cargo]}],repeat:true}));
  check(s.assignOrder(last.id,{origin:b.t,destination:dest,cargo,repeat:true}));
  return {from:hexKey(a.t),to:hexKey(b.t),water:w.path.map(hexKey),vehicles:[feeder.id,barge.id,last.id]};
}
function invariant(s,initialCash){
  const st=s.state,l=st.populationLedger,m=st.metrics;
  const pop=st.cities.reduce((n,c)=>n+c.population,0)+st.expeditions.reduce((n,g)=>n+g.people,0);
  assert(Math.abs(pop-(l.initial+l.births-l.deaths+l.legacyCreated))<1e-6);
  const cash=initialCash+m.totalRevenue+m.totalVehicleSales-m.totalInfrastructureSpent-m.totalVehicleSpent-m.totalOperatingPaid-m.totalResearchSpent;
  assert(Math.abs(cash-st.playerMoney)<1e-5);
  assert(st.cities.every(c=>c.population>=0&&nearFreshwater(st.tiles,c.center)));
  assert.equal(new Set(st.cities.map(c=>hexKey(c.center))).size,st.cities.length);
  // Reconcile backed cargo inventory and single final-payment shares.
  const ids=new Set();const add=(lot)=>{assert(lot.units>=0);assert(!ids.has(lot.id));ids.add(lot.id);};
  for(const v of st.vehicles){assert(Math.abs(v.cargoLots.reduce((n,l)=>n+l.units,0)-v.cargoAmount)<1e-8);for(const l of v.cargoLots)add(l);}
  for(const [key,stock] of Object.entries(st.stationCargoLots))for(const [cargo,lots] of Object.entries(stock)){
    assert(Math.abs(lots.reduce((n,l)=>n+l.units,0)-st.tiles.get(key).stockpile[cargo])<1e-8);
    for(const l of lots)add(l);
  }
  for(const delivery of st.cargoHistory){
    assert(Math.abs(delivery.lots.reduce((n,l)=>n+l.units,0)-delivery.units)<1e-8);
    assert.equal(delivery.credits.reduce((n,c)=>n+c.amount,0),delivery.payout);
  }
  assert(st.expeditions.every(g=>g.endurance>=0&&s.isDiscovered(g.pos)&&(!g.nextPos||s.isDiscovered(g.nextPos))));
  for(const [key,id] of Object.entries(st.settlementReservations))assert(st.expeditions.some(g=>g.id===id&&g.target&&hexKey(g.target)===key));
  for(const t of st.tiles.values())assert(isRoadMaskComplete(t,t.roadMask));
  return {populationError:pop-(l.initial+l.births-l.deaths+l.legacyCreated),cashError:cash-st.playerMoney};
}
function snapshot(s){
  const st=s.state,e=st.expeditionEvents;
  const count=(kind,action)=>e.filter(x=>x.kind===kind&&x.action===action).length;
  return {known:Object.keys(st.discovered).length,tiles:st.tiles.size,explorers:count('adventurer','depart'),returned:count('adventurer','return'),
    stranded:st.expeditions.filter(g=>g.status==='stranded').length,strandEvents:e.filter(x=>x.action==='stranded').length,
    settlers:count('settler','depart'),found:count('settler','found'),cancelled:count('settler','cancel'),active:st.expeditions.length,
    cities:st.cities.map(c=>({id:c.id,center:hexKey(c.center),pop:c.population,wealth:c.wealth,food:c.foodLastSurplus,resilience:c.foodResilienceMonths,deliveries:c.totalDeliveriesReceived})),
    ledger:{...st.populationLedger},deliveries:st.metrics.totalDeliveries,units:st.metrics.totalUnitsDelivered,revenue:st.metrics.totalRevenue,cash:st.playerMoney,
    bargeCredits:st.vehicles.filter(v=>v.kind==='barge').reduce((n,v)=>n+v.totalEarned,0),metrics:{...st.metrics}};
}
function run(seed,scenario){
  const s=new GameSimulation(seed),initialCash=2500;s.state.playerMoney=initialCash;
  const c=s.state.cities[0].center,starter=[FARM,WOOD,STONE].map(t=>{const q=connect(s,c,t);return {key:hexKey(t),known:s.isDiscovered(t),cost:q?.cost??null,reachable:!!q};});
  const map={rivers:[...s.state.tiles.values()].filter(t=>t.water?.kind==='river').length,lakes:[...s.state.tiles.values()].filter(t=>t.water?.kind==='lake').length,
    branches:[...s.state.tiles.values()].filter(t=>t.water?.kind==='river'&&t.water.mask.toString(2).replaceAll('0','').length>=3).length,
    reachableKnown:expeditionRoutes(s.state.tiles,c,s.isDiscovered).size,starter};
  let road=null,relay=null,fallback=false;
  if(scenario==='roads')road=aligned(s);
  if(scenario==='multimodal'){
    relay=multimodal(s,FARM,c,'food');
    if(!relay)fallback=direct(s,FARM,c,'food');
    direct(s,WOOD,c,'wood');direct(s,STONE,c,'stone');
  }
  const history=[];
  for(let month=1;month<=120;month++){s.simulateMonths(1);const check=invariant(s,initialCash);if(month%12===0)history.push({month,...snapshot(s),...check});}
  const result={seed,scenario,map,road:road&&{path:road.path.map(hexKey),cost:road.cost},relay,fallback,history,final:snapshot(s),
    discovery:[...Object.keys(s.state.discovered)].sort(),events:s.state.expeditionEvents};
  return result;
}
const results=[];
for(const seed of seeds)for(const scenario of ['baseline','roads','multimodal']){
  const result=run(seed,scenario);results.push(result);
  console.log(seed,scenario,'known',result.final.known,'cities',result.final.cities.length,'explorers',result.final.explorers,'return',result.final.returned,'barge',result.final.bargeCredits,'deliveries',result.final.deliveries,'cash',result.final.cash,'relay',!!result.relay);
}
assert.deepEqual(run(42,'roads'),results.find(r=>r.seed===42&&r.scenario==='roads'));
const controlled=new GameSimulation(42,undefined,{discovery:'all'});controlled.state.playerMoney=5000;
const capital=controlled.state.cities[0];capital.population=65;capital.housingCapacity=100;capital.wealth=300;capital.foodDeliveredThisMonth=30;capital.foodResilienceMonths=5;capital.settlerProgress=100;controlled.state.populationLedger.initial=65;
controlled.simulateMonths(5);const child=controlled.state.cities[1];assert(child);
const relay=multimodal(controlled,FARM,child.center,'food');
if(relay)controlled.simulateMonths(36);
const controlledResult={seed:42,fixture:'Full-reveal QA; accelerated founding gates; $5000 starting cash; actual generated geography',child:hexKey(child.center),relay,childDeliveries:child.totalDeliveriesReceived,final:snapshot(controlled),invariant:invariant(controlled,5000)};
console.log('controlled water-linked child',JSON.stringify({child:controlledResult.child,relay:!!relay,deliveries:controlledResult.childDeliveries,barge:controlledResult.final.bargeCredits}));
const mapQuality=[];
for(let seed=30;seed<50;seed++)for(const geography of ['waterways-v1','waterways']){
  const s=new GameSimulation(seed,15,{geography}),h=s.state.cities[0].center,paths=expeditionRoutes(s.state.tiles,h,s.isDiscovered);
  mapQuality.push({seed,geography,reachable:[FARM,WOOD,STONE].map(t=>{const p=paths.get(hexKey(t))?.path;return p?!!quote(s,p):false;}),
    rivers:[...s.state.tiles.values()].filter(t=>t.water?.kind==='river').length,lakes:[...s.state.tiles.values()].filter(t=>t.water?.kind==='lake').length,
    freshwater:nearFreshwater(s.state.tiles,h)});
}
await writeFile(out+'/map-quality.json',JSON.stringify(mapQuality,null,2)+'\n');
const detail={seeds,months:120,startingCash:2500,deterministicRepeat:true,results,controlled:controlledResult};
await writeFile(out+'/audit.json.gz',gzipSync(JSON.stringify(detail)));
await writeFile(out+'/audit-summary.json',JSON.stringify({...detail,results:results.map(({events,discovery,...r})=>r)},null,2)+'\n');
await writeFile(out+'/summary.csv',['seed,scenario,known,tiles,explorers,returns,stranded,settlers,found,cancelled,population,births,deaths,wealth,deliveries,barge_credits,cash,relay,starter_reachable',
  ...results.map(r=>{const f=r.final;return [r.seed,r.scenario,f.known,f.tiles,f.explorers,f.returned,f.stranded,f.settlers,f.found,f.cancelled,f.cities.reduce((n,c)=>n+c.pop,0),f.ledger.births,f.ledger.deaths,f.cities.reduce((n,c)=>n+c.wealth,0),f.deliveries,f.bargeCredits,f.cash,!!r.relay,r.map.starter.filter(x=>x.reachable).length].join(',');})].join('\n')+'\n');
// Diagnostic geometry/knowledge comparison, not a gameplay screenshot.
// All hidden hexes use one colour and no hidden terrain, city or resource marker.
const cols=3,cellW=385,cellH=300,radius=5.3;
const colors={plains:'#9da95e',forest:'#426d4b',hills:'#9a855d',mountain:'#b3b6b5',marsh:'#708970',river:'#559ac0'};
const svg=[`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cols*cellW} ${cellH*seeds.length+38}" font-family="sans-serif"><rect width="100%" height="100%" fill="#182a32"/><text x="12" y="25" fill="#f3e7d2" font-size="15">Month 120 · baseline / aligned roads / supplied multimodal · fog = dark · city = gold</text>`];
for(let i=0;i<results.length;i++){
 const r=results[i],s=new GameSimulation(r.seed),known=new Set(r.discovery),cx=i%3*cellW+cellW/2,cy=Math.floor(i/3)*cellH+cellH/2+45;
 svg.push(`<text x="${cx}" y="${cy-138}" fill="#f3e7d2" text-anchor="middle" font-size="13">Seed ${r.seed} · ${r.scenario} · ${r.final.known}/721 · ${r.final.cities.length} cities</text>`);
 const pos=t=>[cx+radius*Math.sqrt(3)*(t.q+t.r/2),cy+1.5*radius*t.r];
 for(const t of s.state.tiles.values()){
  const [x,y]=pos(t),points=Array.from({length:6},(_,j)=>{const a=(j*60-30)*Math.PI/180;return `${(x+radius*Math.cos(a)).toFixed(2)},${(y+radius*Math.sin(a)).toFixed(2)}`;}).join(' ');
  svg.push(`<polygon points="${points}" fill="${known.has(hexKey(t))?colors[t.terrain]:'#263c47'}" stroke="#182a32" stroke-width=".35"/>`);
 }
 for(const c of r.final.cities){const [x,y]=pos(s.state.tiles.get(c.center));svg.push(`<circle cx="${x}" cy="${y}" r="4" fill="#ffdd83" stroke="#30251a" stroke-width="1"/>`);}
}
svg.push('</svg>');await writeFile(out+'/discovery-comparison.svg',svg.join('\n'));
