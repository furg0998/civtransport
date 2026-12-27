// Reproducible simulation evidence; run npm run build first.
// node artwork/00b/economy_evidence_stage05.mjs
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { GameSimulation, SIM_CONFIG as C, hexDistance, hexNeighbors, hexKey, hasEdge, directionBetween, oppositeDir } from '../../packages/sim/dist/index.js';

const dir='docs/evidence/stage-05';
await mkdir(dir,{recursive:true});
const capital={q:0,r:0};
function route(s,coords){
  for(let i=1;i<coords.length;i++) assert(s.connectHexes(coords[i-1],coords[i]).ok);
}
function haul(s,kind,origin,destination,cargo,repeat=true){
  const b=s.buyVehicle(kind,origin);assert(b.ok,b.reason);
  assert(s.assignOrder(b.vehicle.id,{origin,destination,cargo,repeat}).ok);
  return b.vehicle;
}
function summary(s){
  return {month:s.state.monthIndex,cash:s.state.playerMoney,prosperity:s.getProsperityScore(),
    metrics:structuredClone(s.state.metrics),tech:[...s.state.civTechsUnlocked],
    cities:s.state.cities.map(c=>({id:c.id,name:c.name,center:c.center,pop:c.population,houses:c.houseCount,
      workshops:c.workshopCount,wealth:c.wealth,resilience:c.foodResilienceMonths,received:c.totalDeliveriesReceived}))};
}
function tracker(s){
  let prev=new Map(),lastEvent=0;
  const projects=[],settlements=[],deliveries=[],annual=[summary(s)];
  return {step(){
    s.simulateMonths(1);
    for(const c of s.state.cities){
      const old=prev.get(c.id),p=c.activeProject;
      if(old && old.id!==p?.id) {
        const t=s.getTile(old.targetCoord);
        const d=old.roadFromCoord?directionBetween(old.roadFromCoord,old.targetCoord):-1;
        const complete=old.kind==='public_road' ? d>=0&&hasEdge(t.roadMask,oppositeDir(d))&&hasEdge(s.getTile(old.roadFromCoord).roadMask,d) : t.building===old.kind;
        projects.push({month:s.state.monthIndex,city:c.id,action:complete?'completed':'ended-without-build',project:old,targetBuilding:t.building,roadMask:t.roadMask});
      }
      if(p && old?.id!==p.id)projects.push({month:s.state.monthIndex,city:c.id,action:'selected',project:structuredClone(p)});
      if(p)prev.set(c.id,structuredClone(p));else prev.delete(c.id);
    }
    for(const e of s.state.recentEvents.filter(e=>e.id>lastEvent)){
      if(e.kind==='settlement')settlements.push({month:s.state.monthIndex,...e});
      if(e.kind==='delivery')deliveries.push({month:s.state.monthIndex,...e});
    }
    lastEvent=Math.max(lastEvent,...s.state.recentEvents.map(e=>e.id));
    if(s.state.monthIndex%C.MONTHS_PER_YEAR===0)annual.push(summary(s));
  },result(){return {annual,projects,settlements,deliveryCount:deliveries.length,firstDeliveries:deliveries.slice(0,8),lastDeliveries:deliveries.slice(-8)}}};
}
const base=new GameSimulation(42,undefined,{discovery:'all'}),help=new GameSimulation(42,undefined,{discovery:'all'}),bt=tracker(base),ht=tracker(help);
const farm={q:-3,r:1},wood={q:-1,r:-3},stone={q:3,r:-2};
route(help,[capital,{q:-1,r:0},{q:-2,r:1},farm]);
route(help,[capital,{q:0,r:-1},{q:0,r:-2},{q:-1,r:-2},wood]);
route(help,[capital,{q:1,r:0},{q:2,r:-1},stone]);
haul(help,'donkey',farm,capital,'food');
haul(help,'donkey',wood,capital,'wood');
for(let m=0;m<120;m++){
  if(m===12)haul(help,'donkey',stone,capital,'stone');
  bt.step();ht.step();
}
assert.equal(base.state.playerMoney,C.STARTING_MONEY);
assert.equal(base.state.metrics.totalDeliveries,0);
assert(help.getProsperityScore()>base.getProsperityScore());
assert(help.state.cities.length>=2);
const firstNew=help.state.cities[1];
const mapCities=structuredClone(help.state.cities);
// Separate post-scenario real mail leg on legal roads. BFS only chooses valid links.
const queue=[capital],paths=new Map([[hexKey(capital),[capital]]]);
while(queue.length&&!paths.has(hexKey(firstNew.center))){
  const at=queue.shift();
  for(const n of hexNeighbors(at)){
    if(paths.has(hexKey(n))||!help.canBuildRoadSegment(at,n).ok)continue;
    paths.set(hexKey(n),[...paths.get(hexKey(at)),n]);queue.push(n);
  }
}
const mailPath=paths.get(hexKey(firstNew.center));assert(mailPath);
route(help,mailPath);
const mail=haul(help,'runner',capital,firstNew.center,'mail',false);
const preMail=summary(help);
const invalid=help.assignOrder(mail.id,{origin:capital,destination:capital,cargo:'mail',repeat:false});
assert(!invalid.ok);
for(let i=0;i<12000&&mail.tripsCompleted===0;i++)help.step(C.FIXED_STEP_SECONDS);
assert.equal(mail.tripsCompleted,1);
const mailEvent=help.state.recentEvents.find(e=>e.transport?.vehicleId===mail.id&&e.kind==='delivery');
assert(mailEvent);
const trace={seed:42,months:120,baseline:bt.result(),assisted:ht.result(),mail:{path:mailPath,invalid,pre:preMail,event:mailEvent,post:summary(help)}};
await writeFile(dir+'/economy-trace.json',JSON.stringify(trace)+'\n');
// A diagnostic hex ownership map, drawn from the simulation (not a game screenshot).
const colours=['#5ba6e8','#e89c53','#71c899','#bd93dd','#e4d05e'];
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;');
const x=q=>500+q*19.5;const y=(q,r)=>426+(r+q/2)*22.5;
let svg='<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="850" viewBox="0 0 1000 850"><defs><polygon id="h" points="13,0 6.5,11.25 -6.5,11.25 -13,0 -6.5,-11.25 6.5,-11.25"/></defs><rect width="1000" height="850" fill="#18212b"/><g font-family="sans-serif" fill="#fff"><text x="24" y="32" font-size="23">Seed 42: territory after 120 months (assisted)</text><text x="24" y="55" font-size="14">Colour = nearest eligible city; white dot = overlapping radius; star = first new settlement</text>';
const centers=mapCities;
for(const t of help.state.tiles.values()){
  const cx=x(t.q),cy=y(t.q,t.r),owner=help.territoryOwnerAt(t),i=centers.findIndex(c=>c.id===owner?.id);
  const overlap=centers.filter(c=>hexDistance(t,c.center)<=C.TERRITORY_RADIUS).length>1;
  svg+='<use href="#h" x="'+cx+'" y="'+cy+'" fill="'+(i>=0?colours[i]:'#34414b')+'" fill-opacity="'+(t.terrain==='river'?'.25':'.85')+'" stroke="#18212b" stroke-width=".7"/>';
  if(overlap)svg+='<circle cx="'+cx+'" cy="'+cy+'" r="2.2" fill="#fff"/>';
}
for(const [i,c] of centers.entries()){
  const cx=x(c.center.q),cy=y(c.center.q,c.center.r);
  svg+='<circle cx="'+cx+'" cy="'+cy+'" r="9" fill="#18212b" stroke="white"/><text x="'+cx+'" y="'+(cy+4)+'" text-anchor="middle" font-size="11">'+(c.id===firstNew.id?'★':i+1)+'</text>';
  svg+='<rect x="'+(24+i*190)+'" y="798" width="16" height="16" fill="'+colours[i]+'"/><text x="'+(46+i*190)+'" y="811" font-size="14">'+esc(c.name)+' ('+c.center.q+','+c.center.r+')</text>';
}
svg+='</g></svg>';
await writeFile(dir+'/territory-map.svg',svg+'\n');
console.log(JSON.stringify({baseline:trace.baseline.annual.at(-1),assisted:trace.assisted.annual.at(-1),
  projectKinds:[...new Set([...trace.baseline.projects,...trace.assisted.projects].filter(p=>p.action==='completed').map(p=>p.project.kind))],
  firstSettlement:trace.assisted.settlements[0],mail:mailEvent},null,2));
