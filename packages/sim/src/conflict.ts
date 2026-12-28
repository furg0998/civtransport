import {hexDistance,hexKey,hexDisk,hexNeighbor,directionBetween,oppositeDir,addEdge,type HexCoord} from './hex.js';
import {expeditionRoutes,expeditionRestTile,expeditionEdge,expeditionTurn} from './expeditions.js';
import {isRoadMaskAllowed} from './terrainAccess.js';
import {SIM_CONFIG} from './config.js';
import type {SimState,City,ResourceKind,HexTile} from './types.js';

export type GameMode='peaceful'|'conflict';
export const CONFLICT_CONFIG={
  graceMonths:12, cooldownMonths:12, minRange:6,maxRange:15,maxCost:25,
  spawnChance:.28,maxCamps:8,citiesPerCamp:2,vision:2,checksPerMonth:3,
  observationSeconds:.25,scoutDelay:12,scoutDuration:270,scoutSpeed:.55,scoutSight:2,scoutRange:17,musterSeconds:72,raidSeconds:210,retreatSeconds:90,raidSize:2,combatInterval:.5,damagePerWork:20,damageTargets:3,repairCityWork:25,searchSeconds:180,searchRange:17,homeRecovery:.8
} as const;
export interface RebelCamp {
  id:string; pos:HexCoord; eligibleCityId:string; foundedMonth:number;
  phase:'dormant'|'scouting'|'reported'|'muster'|'raid'|'retreat'|'ended'; nextAction:number; targetCityId?:string; known?:Record<string,true>; damaged?:string[];
}
export interface Scout {
  id:string;campId:string;pos:HexCoord;nextPos?:HexCoord;progress:number;entry:number;
  path:HexCoord[];known:Record<string,true>;visited:Record<string,true>;deadline:number;
  returning:boolean;targetCityId?:string;health:number;
}
export interface CityAlert {id:string;cityId:string;campId:string;observed:HexCoord;reported:boolean;at:number;campLocated?:true}
export const INFANTRY={id:'infantry',recipe:{wood:20,stone:10},residents:1,trainingSeconds:12,recruitCost:300,health:100,speed:.4,attack:12,cityDefence:.8,cap:3,residentFloor:18,urgency:1.5} as const;
export type DefenceCargo=keyof typeof INFANTRY.recipe;
export interface TrainingJob {id:string;finishAt:number}
export interface Infantry {id:string;kind:typeof INFANTRY.id;faction:'city'|'rebel';homeId:string;pos:HexCoord;health:number;nextPos?:HexCoord;progress:number;entry:number;path:HexCoord[];nextPlan:number;status:'garrison'|'moving'|'fighting'|'retreating'|'blocked';observedKey?:string;goal?:HexCoord;known:Record<string,true>}
export interface SearchMemory {last:HexCoord;deadline:number;visited:Record<string,true>;nextSearch:number;goal?:HexCoord}
export interface DefenceStock {search?:SearchMemory;wood:number;stone:number;training:TrainingJob[];received:Record<DefenceCargo,number>;consumed:Record<DefenceCargo,number>}
export interface DamageRecord {
  id:string;type:'road'|'building';pos:HexCoord;other?:HexCoord;integrity:number;
  playerOwned:boolean;seen:boolean;observedIntegrity?:number;cost:number;cityId?:string;material?:DefenceCargo;materialDelivered?:number;
}
export interface CampSighting {id:string;pos:HexCoord;seenAt:number}
export interface ConflictState {
  nextId:number;random:number;nextMonth:number;cityCursor:number;nextObservation:number;
  camps:RebelCamp[];damage:Record<string,DamageRecord>;damageCount:number;repairCount:number;repairMaterialUsed:Record<DefenceCargo,number>;defence:Record<string,DefenceStock>;infantry:Infantry[];scouts:Scout[];alerts:CityAlert[];sightings:CampSighting[];cooldowns:Record<string,number>;
  paidRecruitmentSpent?:number;candidateChecks:number;pathSearches:number;nextCombat:number;cityDeaths:number;rebelDeaths:number;confirmedRaids:number;clearedCamps:number;
}
export function newConflict(seed:number):ConflictState {
  return {nextId:1,random:(seed^0x89abcd01)>>>0,nextMonth:CONFLICT_CONFIG.graceMonths,
    cityCursor:0,nextObservation:0,camps:[],damage:{},damageCount:0,repairCount:0,repairMaterialUsed:{wood:0,stone:0},defence:{},infantry:[],scouts:[],alerts:[],sightings:[],cooldowns:{},paidRecruitmentSpent:0,candidateChecks:0,pathSearches:0,nextCombat:0,cityDeaths:0,rebelDeaths:0,confirmedRaids:0,clearedCamps:0};
}
function random(c:ConflictState):number {
  c.random=(Math.imul(c.random,1664525)+1013904223)>>>0;
  return c.random/4294967296;
}
export function campReserved(s:SimState,p:HexCoord):boolean {
  return s.conflict?.camps.some(c=>hexKey(c.pos)===hexKey(p))??false;
}
export function currentlyObserved(s:SimState,pos:HexCoord):boolean {
  if(!s.discovered[hexKey(pos)])return false;
  return s.cities.some(c=>hexDistance(c.center,pos)<=CONFLICT_CONFIG.vision)||
    s.expeditions.some(g=>hexDistance(g.pos,pos)<=CONFLICT_CONFIG.vision)||
    s.vehicles.some(v=>hexDistance(v.pos,pos)<=CONFLICT_CONFIG.vision)||
    (s.conflict?.infantry.some(u=>u.faction==='city'&&hexDistance(u.pos,pos)<=CONFLICT_CONFIG.vision)??false);
}
/** Player-visible threats are reported to the nearest discovered town. The
 * rebel's own sighting/return is separate: it alone authorises a raid. */
function nearestKnownCity(s:SimState,pos:HexCoord):City|undefined {
  return s.cities.filter(city=>s.discovered[hexKey(city.center)])
    .sort((a,b)=>hexDistance(a.center,pos)-hexDistance(b.center,pos)||a.id.localeCompare(b.id))[0];
}
function warnCity(s:SimState,campId:string,city:City,pos:HexCoord,campLocated=false):void {
  const c=s.conflict!;
  const existing=c.alerts.find(a=>a.campId===campId&&a.cityId===city.id);
  if(existing){
    // A precise, discovered camp location is more useful than a passing scout.
    if(campLocated){existing.observed=coord(pos);existing.campLocated=true;}
    return;
  }
  c.alerts.push({id:'alert-'+c.nextId++,cityId:city.id,campId,observed:coord(pos),at:s.elapsedSeconds,reported:false,...(campLocated?{campLocated:true as const}:{})});
}
function warnVisibleScout(s:SimState,g:Scout):void {
  if(!s.discovered[hexKey(g.pos)])return;
  const c=s.conflict!;
  // Do not spread duplicate scout warnings from a single moving scout.
  if(c.alerts.some(a=>a.campId===g.campId))return;
  const city=nearestKnownCity(s,g.pos);
  if(city)warnCity(s,g.campId,city,g.pos);
}
export function observeCamps(s:SimState):void {
  const c=s.conflict;if(!c||s.elapsedSeconds+1e-8<c.nextObservation)return;
  c.nextObservation=s.elapsedSeconds+CONFLICT_CONFIG.observationSeconds;
  for(const damage of Object.values(c.damage))if(currentlyObserved(s,damage.pos)||(damage.other&&currentlyObserved(s,damage.other))){damage.seen=true;damage.observedIntegrity=damage.integrity;}
  for(const camp of c.camps){
    if(!s.discovered[hexKey(camp.pos)])continue;
    const sight=c.sightings.find(x=>x.id===camp.id);
    if(sight)sight.seenAt=s.elapsedSeconds;
    else c.sightings.push({id:camp.id,pos:{...camp.pos},seenAt:s.elapsedSeconds});
    // A camp in explored terrain is a credible persistent threat, even before
    // its scout reaches a city. Don't reveal its position from an unseen scout.
    if(!c.alerts.some(a=>a.campId===camp.id&&a.campLocated)){
      const city=nearestKnownCity(s,camp.pos);
      if(city)warnCity(s,camp.id,city,camp.pos,true);
    }
  }
}
export function generateCamps(s:SimState):void {
  const c=s.conflict,C=CONFLICT_CONFIG;
  if(!c||s.monthIndex<c.nextMonth)return;
  c.nextMonth=s.monthIndex+1;
  const cap=Math.min(C.maxCamps,Math.max(1,Math.ceil(s.cities.length/C.citiesPerCamp)));
  for(let i=0;i<Math.min(C.checksPerMonth,s.cities.length)&&c.camps.length<cap;i++){
    const city=s.cities[c.cityCursor++%s.cities.length];
    if(c.camps.some(x=>x.eligibleCityId===city.id)||(c.cooldowns[city.id]??0)>s.monthIndex||random(c)>=C.spawnChance)continue;
    c.pathSearches++;
    const reachable=expeditionRoutes(s.tiles,city.center,p=>hexDistance(city.center,p)<=C.maxRange);
    const candidates:HexCoord[]=[];
    for(const [key,route] of reachable){
      const t=s.tiles.get(key)!;if(hexDistance(t,city.center)<C.minRange||route.cost>C.maxCost)continue;
      c.candidateChecks++;
      if(!expeditionRestTile(t)||t.building!=='none'||t.cityId||t.roadMask||t.roadSurface!=='none'||
        Object.keys(t.productionRate).length||s.settlementReservations[key]||campReserved(s,t)||
        s.cities.some(x=>hexDistance(t,x.center)<=SIM_CONFIG.TERRITORY_RADIUS||x.activeProject&&hexKey(x.activeProject.targetCoord)===key))continue;
      candidates.push({q:t.q,r:t.r});
    }
    if(candidates.length){
      const pos=candidates[Math.floor(random(c)*candidates.length)];
      c.camps.push({id:'camp-'+c.nextId++,pos,eligibleCityId:city.id,foundedMonth:s.monthIndex,phase:'dormant',nextAction:s.elapsedSeconds+C.scoutDelay});
    }
  }
}
export function validateConflict(mode:unknown,c:ConflictState|undefined,keys:Set<string>,cities:Set<string>):boolean {
  if(mode!==undefined&&mode!=='peaceful'&&mode!=='conflict')return false;
  if(mode!=='conflict')return c===undefined;
  if(!c||!Array.isArray(c.camps)||!Array.isArray(c.sightings)||!Array.isArray(c.scouts)||!Array.isArray(c.alerts)||!Array.isArray(c.infantry)||!c.defence||!c.damage||!c.cooldowns||!c.repairMaterialUsed||
    (c.paidRecruitmentSpent!==undefined&&(!Number.isSafeInteger(c.paidRecruitmentSpent)||c.paidRecruitmentSpent<0))||
    !(['wood','stone'] as const).every(k=>Number.isFinite(c.repairMaterialUsed[k])&&c.repairMaterialUsed[k]>=0)||
    ![c.nextId,c.random,c.nextMonth,c.cityCursor,c.nextObservation,c.candidateChecks,c.pathSearches].every(n=>Number.isFinite(n)&&n>=0)||
    !Number.isSafeInteger(c.nextId)||c.nextId<1||c.camps.length>CONFLICT_CONFIG.maxCamps||
    !Object.values(c.cooldowns).every(n=>Number.isSafeInteger(n)&&n>=0))return false;
  const ids=new Set<string>(),sites=new Set<string>(),targets=new Set<string>();
  for(const x of c.camps){
    if(!x||!x.pos||!keys.has(hexKey(x.pos))||!/^camp-\d+$/.test(x.id)||Number(x.id.slice(5))>=c.nextId||
      ids.has(x.id)||sites.has(hexKey(x.pos))||targets.has(x.eligibleCityId)||!cities.has(x.eligibleCityId)||
      !['dormant','scouting','reported','muster','raid','retreat','ended'].includes(x.phase)||![x.foundedMonth,x.nextAction].every(n=>Number.isFinite(n)&&n>=0))return false;
    ids.add(x.id);sites.add(hexKey(x.pos));targets.add(x.eligibleCityId);
  }
  if(!c.scouts.every(g=>g&&ids.has(g.campId)&&g.pos&&keys.has(hexKey(g.pos))&&
    (!g.nextPos||keys.has(hexKey(g.nextPos))&&hexDistance(g.pos,g.nextPos)===1)&&g.progress>=0&&g.progress<=1&&Number.isFinite(g.deadline)&&
    Array.isArray(g.path)&&g.path.every(p=>keys.has(hexKey(p)))&&g.known&&g.visited&&g.health>0&&
    (!g.targetCityId||cities.has(g.targetCityId)))||new Set(c.scouts.map(g=>g.campId)).size!==c.scouts.length||
    !c.alerts.every(a=>a&&cities.has(a.cityId)&&ids.has(a.campId)&&a.observed&&keys.has(hexKey(a.observed))&&(a.campLocated===undefined||a.campLocated===true)))return false;
  if(!Object.entries(c.defence).every(([id,d])=>cities.has(id)&&d&&Array.isArray(d.training)&&d.training.length<=INFANTRY.cap&&
    (['wood','stone'] as const).every(k=>[d[k],d.received?.[k],d.consumed?.[k]].every(n=>Number.isFinite(n)&&n>=0)&&d.received[k]-d.consumed[k]===d[k])&&
    d.training.every(j=>typeof j.id==='string'&&Number.isFinite(j.finishAt)))||
    !c.infantry.every(u=>u&&u.kind===INFANTRY.id&&u.pos&&keys.has(hexKey(u.pos))&&u.health>0&&u.health<=INFANTRY.health&&u.progress>=0&&u.progress<=1&&(!u.nextPos||keys.has(hexKey(u.nextPos))&&hexDistance(u.pos,u.nextPos)===1)&&Array.isArray(u.path)&&u.path.every(p=>p&&keys.has(hexKey(p)))&&u.known&&Number.isFinite(u.nextPlan)&&
      (u.faction==='city'?cities.has(u.homeId):ids.has(u.homeId))))return false;
  const allIds=[...c.camps.map(x=>x.id),...c.scouts.map(x=>x.id),...c.infantry.map(x=>x.id),...c.alerts.map(x=>x.id),...Object.values(c.defence).flatMap(d=>d.training.map(j=>j.id))];
  if(new Set(allIds).size!==allIds.length||!allIds.every(id=>typeof id==='string'&&/^(camp|scout|infantry|alert)-\d+$/.test(id)&&Number(id.split('-')[1])<c.nextId)||
    ![c.nextCombat,c.cityDeaths,c.rebelDeaths,c.confirmedRaids,c.clearedCamps,c.damageCount,c.repairCount].every(n=>Number.isFinite(n)&&n>=0))return false;
  if(!Object.values(c.damage).every(d=>d&&d.pos&&keys.has(hexKey(d.pos))&&
    (d.type==='building'||d.type==='road'&&d.other&&keys.has(hexKey(d.other))&&hexDistance(d.pos,d.other)===1)&&
    Number.isFinite(d.integrity)&&d.integrity>=0&&d.integrity<100&&Number.isFinite(d.cost)&&d.cost>0))return false;
  return c.sightings.every(x=>x&&x.pos&&keys.has(hexKey(x.pos))&&ids.has(x.id)&&Number.isFinite(x.seenAt)&&x.seenAt>=0);
}

const coord=(p:HexCoord):HexCoord=>({q:p.q,r:p.r});
function scoutSurvey(s:SimState,g:Scout):void {
  for(const p of hexDisk(g.pos,1))if(s.tiles.has(hexKey(p)))g.known[hexKey(p)]=true;
  g.visited[hexKey(g.pos)]=true;
}
function clearScout(s:SimState,g:Scout,success:boolean):void {
  const c=s.conflict!,camp=c.camps.find(x=>x.id===g.campId);
  c.scouts=c.scouts.filter(x=>x.id!==g.id);
  if(camp){camp.phase=success?'reported':'dormant';camp.targetCityId=success?g.targetCityId:undefined;camp.nextAction=s.elapsedSeconds+CONFLICT_CONFIG.scoutDelay;if(success)camp.known={...g.known};}
  c.alerts=c.alerts.filter(a=>a.campId!==g.campId||a.campLocated||success&&a.cityId===g.targetCityId);
  if(success)for(const a of c.alerts)if(a.campId===g.campId&&a.cityId===g.targetCityId)a.reported=true;
}
export function stepScouts(s:SimState,dt:number):void {
  const c=s.conflict;if(!c)return;const C=CONFLICT_CONFIG;
  for(const camp of c.camps)if(camp.phase==='dormant'&&s.elapsedSeconds>=camp.nextAction){
    camp.phase='scouting';
    const g:Scout={id:'scout-'+c.nextId++,campId:camp.id,pos:coord(camp.pos),progress:0,entry:-1,path:[],known:{},visited:{},deadline:s.elapsedSeconds+C.scoutDuration,returning:false,health:60};
    scoutSurvey(s,g);c.scouts.push(g);
  }
  for(const g of [...c.scouts]){
    const camp=c.camps.find(x=>x.id===g.campId);
    if(!camp||g.health<=0||s.elapsedSeconds>=g.deadline){clearScout(s,g,false);continue;}
    warnVisibleScout(s,g);
    const known=(p:HexCoord)=>!!g.known[hexKey(p)]&&hexDistance(p,camp.pos)<=C.scoutRange;
    if(g.nextPos){
      const cost=expeditionEdge(s.tiles,g.pos,g.nextPos,known);
      if(!Number.isFinite(cost)){clearScout(s,g,false);continue;}
      g.progress=Math.min(1,g.progress+dt*C.scoutSpeed/cost);
      if(g.progress<1)continue;
      g.entry=oppositeDir(directionBetween(g.pos,g.nextPos));g.pos=g.nextPos;g.nextPos=undefined;g.progress=0;scoutSurvey(s,g);warnVisibleScout(s,g);
    }
    if(!g.returning){
      // Detection uses immediate legal pedestrian observation, never eligibleCityId.
      const city=s.cities.find(x=>hexDistance(x.center,g.pos)<=C.scoutSight&&
        (hexDistance(x.center,g.pos)===0||hexDistance(x.center,g.pos)===1&&Number.isFinite(expeditionEdge(s.tiles,g.pos,x.center,()=>true))));
      if(city){
        g.returning=true;g.targetCityId=city.id;g.path=[];
        warnCity(s,camp.id,city,g.pos);
      }else if(s.elapsedSeconds>=g.deadline-C.scoutDuration*.45){g.returning=true;g.path=[];}
    }
    if(g.returning&&hexKey(g.pos)===hexKey(camp.pos)){
      clearScout(s,g,!!g.targetCityId&&s.cities.some(x=>x.id===g.targetCityId));continue;
    }
    if(!g.path.length){
      c.pathSearches++;
      const routes=expeditionRoutes(s.tiles,g.pos,known,g.entry);
      if(g.returning)g.path=routes.get(hexKey(camp.pos))?.path.slice(1)??[];
      else{
        // An observed, unvisited frontier. Deterministic seeded tie break, no hidden city position.
        let best=-Infinity;
        for(const [key,route] of routes){
          if(g.visited[key]||route.path.length<2)continue;
          const endpoint=route.path.at(-1)!;
          if(!expeditionRestTile(s.tiles.get(key)!))continue;
          const unknown=Array.from({length:6},(_,d)=>hexNeighbor(endpoint,d)).filter(p=>!g.known[hexKey(p)]).length;
          const score=unknown*2+hexDistance(endpoint,camp.pos)*.20-route.cost*.6+random(c)*.7;
          if(score>best){best=score;g.path=route.path.slice(1);}
        }
        if(!g.path.length){g.returning=true;continue;}
      }
    }
    const next=g.path.shift();
    if(!next){clearScout(s,g,false);continue;}
    const tile=s.tiles.get(hexKey(g.pos)),dir=directionBetween(g.pos,next);
    if(!tile||dir<0||!expeditionTurn(tile,g.entry,dir)||!Number.isFinite(expeditionEdge(s.tiles,g.pos,next,known))){clearScout(s,g,false);continue;}
    g.nextPos=next;
  }
}

export function defenceCargo(cargo:ResourceKind):cargo is DefenceCargo {
  return Object.prototype.hasOwnProperty.call(INFANTRY.recipe,cargo);
}
function defenceStock(s:SimState,cityId:string):DefenceStock {
  const c=s.conflict!;
  return c.defence[cityId]??=( {wood:0,stone:0,training:[],received:{wood:0,stone:0},consumed:{wood:0,stone:0}} );
}
function rosterCount(s:SimState,city:City):number {
  const c=s.conflict!;
  return c.infantry.filter(u=>u.faction==='city'&&u.homeId===city.id).length+(c.defence[city.id]?.training.length??0);
}
function reserveRecruit(s:SimState,city:City,d:DefenceStock):void {
  city.population-=INFANTRY.residents;
  d.training.push({id:'infantry-'+s.conflict!.nextId++,finishAt:s.elapsedSeconds+INFANTRY.trainingSeconds});
}
/** Cash is an alternative procurement route, not a freight delivery or a
 * player-owned unit. It obeys the same room, population and training rules. */
export function infantryRecruitmentQuote(s:SimState,city:City):{ok:boolean;cost:number;reason?:string} {
  const cost=INFANTRY.recruitCost;
  if(!s.conflict)return {ok:false,cost,reason:'Only available in Conflict mode'};
  const hall=s.tiles.get(hexKey(city.center));
  if(hall?.building!=='city_hall'||buildingIntegrity(hall)<=0)return {ok:false,cost,reason:'Town hall needs repair'};
  if(rosterCount(s,city)>=INFANTRY.cap)return {ok:false,cost,reason:'Garrison is full'};
  if(city.population<INFANTRY.residentFloor+INFANTRY.residents)return {ok:false,cost,reason:'Not enough residents'};
  if(s.playerMoney<cost)return {ok:false,cost,reason:'Insufficient funds'};
  return {ok:true,cost};
}
export function recruitInfantry(s:SimState,city:City):ReturnType<typeof infantryRecruitmentQuote> {
  const quote=infantryRecruitmentQuote(s,city);
  if(!quote.ok)return quote;
  const c=s.conflict!;
  reserveRecruit(s,city,defenceStock(s,city.id));
  s.playerMoney-=quote.cost;c.paidRecruitmentSpent=(c.paidRecruitmentSpent??0)+quote.cost;
  return quote;
}
export function defenceNeed(s:SimState,city:City,cargo:ResourceKind):number {
  const c=s.conflict;if(!c||!defenceCargo(cargo)||!c.alerts.some(a=>a.cityId===city.id))return 0;
  const d=c.defence[city.id];
  const count=Math.max(0,Math.min(INFANTRY.cap-rosterCount(s,city),Math.floor((city.population-INFANTRY.residentFloor)/INFANTRY.residents)));
  return Math.max(0,count*INFANTRY.recipe[cargo]-(d?.[cargo]??0));
}
export function receiveDefence(s:SimState,city:City,cargo:ResourceKind,units:number):number {
  if(!s.conflict||!defenceCargo(cargo))return 0;
  const amount=Math.min(units,defenceNeed(s,city,cargo));
  if(amount>0){const d=defenceStock(s,city.id);d[cargo]+=amount;d.received[cargo]+=amount;}
  return amount;
}
export function stepTraining(s:SimState):void {
  const c=s.conflict;if(!c)return;
  for(const city of s.cities){
    const active=c.alerts.some(a=>a.cityId===city.id);
    if(!active&&!c.defence[city.id])continue;
    const d=defenceStock(s,city.id);
    const alert=c.alerts.find(a=>a.cityId===city.id);
    if(alert&&!d.search)d.search={last:coord(alert.observed),deadline:s.elapsedSeconds+CONFLICT_CONFIG.searchSeconds,visited:{},nextSearch:0};
    // Already committed jobs finish even if the warning stands down. No free materials or new jobs while calm.
    for(const j of d.training.filter(j=>s.elapsedSeconds>=j.finishAt)){
      c.infantry.push({id:j.id,kind:INFANTRY.id,faction:'city',homeId:city.id,pos:coord(city.center),health:INFANTRY.health,progress:0,entry:-1,path:[],nextPlan:0,status:'garrison',known:{}});
      d.training=d.training.filter(x=>x.id!==j.id);
    }
    if(!active)continue;
    let count=rosterCount(s,city);
    while(count<INFANTRY.cap&&city.population>=INFANTRY.residentFloor+INFANTRY.residents&&
      d.wood>=INFANTRY.recipe.wood&&d.stone>=INFANTRY.recipe.stone){
      for(const k of ['wood','stone'] as const){d[k]-=INFANTRY.recipe[k];d.consumed[k]+=INFANTRY.recipe[k];}
      reserveRecruit(s,city,d);count++;
    }
  }
}

function legalCombat(s:SimState,a:HexCoord,b:HexCoord):boolean {
  return hexKey(a)===hexKey(b)||hexDistance(a,b)===1&&Number.isFinite(expeditionEdge(s.tiles,a,b,()=>true));
}
function infantrySurvey(s:SimState,u:Infantry):void {
  for(const p of hexDisk(u.pos,2))if(s.tiles.has(hexKey(p)))u.known[hexKey(p)]=true;
}
function moveInfantry(s:SimState,u:Infantry,goal:HexCoord|undefined,dt:number):void {
  if(u.nextPos){
    const cost=expeditionEdge(s.tiles,u.pos,u.nextPos,()=>true);
    if(!Number.isFinite(cost)){u.nextPos=undefined;u.progress=0;u.path=[];u.status='blocked';u.nextPlan=s.elapsedSeconds+2;return;}
    u.progress=Math.min(1,u.progress+dt*INFANTRY.speed/cost);u.status='moving';
    if(u.progress<1)return;
    u.entry=oppositeDir(directionBetween(u.pos,u.nextPos));u.pos=u.nextPos;u.nextPos=undefined;u.progress=0;infantrySurvey(s,u);
  }
  if(!goal||hexKey(goal)===hexKey(u.pos)){u.path=[];u.goal=undefined;u.status='garrison';return;}
  if((!u.goal||hexKey(u.goal)!==hexKey(goal)||!u.path.length)&&s.elapsedSeconds>=u.nextPlan){
    u.nextPlan=s.elapsedSeconds+1;u.goal=coord(goal);s.conflict!.pathSearches++;
    infantrySurvey(s,u);
    // Rebel coordinates learned from the returned scout; friendly units use local survey and friendly discovery.
    const known=(p:HexCoord)=>hexDistance(p,u.pos)<=CONFLICT_CONFIG.scoutRange&&
      (!!u.known[hexKey(p)]||u.faction==='city'&&!!s.discovered[hexKey(p)]);
    u.path=expeditionRoutes(s.tiles,u.pos,known,u.entry).get(hexKey(goal))?.path.slice(1)??[];
  }
  const next=u.path.shift(),tile=s.tiles.get(hexKey(u.pos)),dir=next?directionBetween(u.pos,next):-1;
  if(!next||!tile||dir<0||!expeditionTurn(tile,u.entry,dir)||!Number.isFinite(expeditionEdge(s.tiles,u.pos,next,()=>true))){
    u.path=[];u.status='blocked';return;
  }
  u.nextPos=next;u.status='moving';
}
function endRaid(s:SimState,camp:RebelCamp):void {
  const c=s.conflict!;camp.phase='ended';camp.nextAction=s.elapsedSeconds+CONFLICT_CONFIG.cooldownMonths*SIM_CONFIG.SECONDS_PER_MONTH;
  c.cooldowns[camp.eligibleCityId]=s.monthIndex+CONFLICT_CONFIG.cooldownMonths;
  if(camp.targetCityId)c.cooldowns[camp.targetCityId]=s.monthIndex+CONFLICT_CONFIG.cooldownMonths;
  c.alerts=c.alerts.filter(a=>a.campId!==camp.id);
}
export function stepInfantry(s:SimState,dt:number):void {
  const c=s.conflict;if(!c)return;const C=CONFLICT_CONFIG;
  for(const camp of c.camps){
    if(camp.phase==='ended'&&s.elapsedSeconds>=camp.nextAction){camp.phase='dormant';camp.targetCityId=undefined;camp.known=undefined;camp.damaged=[];camp.nextAction=s.elapsedSeconds+C.scoutDelay;}
    else if(camp.phase==='reported'){camp.phase='muster';camp.nextAction=s.elapsedSeconds+C.musterSeconds;}
    else if(camp.phase==='muster'&&s.elapsedSeconds>=camp.nextAction){
      if(!s.cities.some(x=>x.id===camp.targetCityId)){endRaid(s,camp);continue;}
      camp.phase='raid';camp.damaged=[];camp.nextAction=s.elapsedSeconds+C.raidSeconds;c.confirmedRaids++;
      for(let i=0;i<C.raidSize;i++)c.infantry.push({id:'infantry-'+c.nextId++,kind:INFANTRY.id,faction:'rebel',homeId:camp.id,pos:coord(camp.pos),health:INFANTRY.health,progress:0,entry:-1,path:[],nextPlan:0,status:'moving',known:{...camp.known}});
    }else if(camp.phase==='raid'&&(s.elapsedSeconds>=camp.nextAction||!c.infantry.some(u=>u.faction==='rebel'&&u.homeId===camp.id))){
      camp.phase='retreat';camp.nextAction=s.elapsedSeconds+C.retreatSeconds;
    }else if(camp.phase==='retreat'){
      c.infantry=c.infantry.filter(u=>u.faction!=='rebel'||u.homeId!==camp.id||hexKey(u.pos)!==hexKey(camp.pos)||!!u.nextPos);
      if(s.elapsedSeconds>=camp.nextAction||!c.infantry.some(u=>u.faction==='rebel'&&u.homeId===camp.id)){
        // Expired rebels disperse, not city casualties, and cannot restart a wave.
        c.infantry=c.infantry.filter(u=>u.faction!=='rebel'||u.homeId!==camp.id);endRaid(s,camp);
      }
    }
  }
  const troops=c.infantry;
  for(const u of troops){
    const city=u.faction==='city'?s.cities.find(x=>x.id===u.homeId):undefined;
    const camp=u.faction==='rebel'?c.camps.find(x=>x.id===u.homeId):undefined;
    const enemies=troops.filter(v=>v.faction!==u.faction&&v.health>0&&(hexDistance(u.pos,v.pos)<=C.vision||!!city&&hexDistance(city.center,v.pos)<=5&&currentlyObserved(s,v.pos)))
      .sort((a,b)=>hexDistance(a.pos,u.pos)-hexDistance(b.pos,u.pos)||a.id.localeCompare(b.id));
    const scout=city?c.scouts.find(g=>hexDistance(city.center,g.pos)<=C.maxRange&&(hexDistance(u.pos,g.pos)<=C.vision||!!s.discovered[hexKey(g.pos)]&&c.alerts.some(a=>a.cityId===city.id&&a.campId===g.campId))):undefined;
    if(!u.nextPos&&(enemies.some(v=>legalCombat(s,u.pos,v.pos))||scout&&legalCombat(s,u.pos,scout.pos))){u.status='fighting';continue;}
    if(camp?.phase==='raid'&&!u.nextPos&&damageTarget(s,u,camp)){u.status='fighting';continue;}
    let goal:HexCoord|undefined;
    if(city){
      const near=enemies[0];
      const clue=near?.pos??scout?.pos;
      if(clue){
        const d=defenceStock(s,city.id);
        if(!d.search)d.search={last:coord(clue),deadline:s.elapsedSeconds+C.searchSeconds,visited:{},nextSearch:0};
        if(hexDistance(clue,city.center)>hexDistance(d.search.last,city.center)){d.search.last=coord(clue);d.search.goal=undefined;}
        d.search.deadline=s.elapsedSeconds+C.searchSeconds;
      }
      if(near&&hexDistance(near.pos,city.center)<=5)goal=near.pos;
      else if(scout&&hexDistance(scout.pos,city.center)<=5)goal=scout.pos;
      else {
        const d=c.defence[city.id],active=c.alerts.some(a=>a.cityId===city.id);
        const campAlert=c.alerts.find(a=>a.cityId===city.id&&a.campLocated&&s.discovered[hexKey(a.observed)]);
        const homeGuard=troops.filter(v=>v.faction==='city'&&v.homeId===city.id).sort((a,b)=>a.id.localeCompare(b.id));
        // Reserve one home guard while others search. If only one survives, search only once warning ends.
        const canSearch=homeGuard.length>1?homeGuard[0].id!==u.id:!active||!!campAlert;
        if(campAlert&&canSearch)goal=campAlert.observed;
        else if(scout&&canSearch&&!c.alerts.some(a=>a.cityId===city.id&&a.reported))goal=scout.pos;
        else if(d?.search&&canSearch&&!active)goal=counterattackGoal(s,u,city,d.search);
        goal??=city.center;
        if(hexKey(u.pos)===hexKey(city.center)&&hexKey(goal)===hexKey(city.center))u.health=Math.min(INFANTRY.health,u.health+dt*C.homeRecovery);
      }
    }else if(camp){
      goal=camp.phase==='retreat'?camp.pos:enemies[0]?.pos??s.cities.find(x=>x.id===camp.targetCityId)?.center;
    }
    moveInfantry(s,u,goal,dt);
  }
  for(const u of troops)if(u.faction==='city'&&!u.nextPos){
    const reached=c.camps.find(camp=>legalCombat(s,u.pos,camp.pos)&&
      !troops.some(v=>v.faction==='rebel'&&v.homeId===camp.id&&v.health>0));
    if(reached)clearCamp(s,reached,u.homeId);
  }
  for(const d of Object.values(c.defence))if(d.search&&s.elapsedSeconds>=d.search.deadline)delete d.search;
  if(s.elapsedSeconds+1e-8<c.nextCombat)return;
  c.nextCombat=s.elapsedSeconds+C.combatInterval;
  const damage=new Map<string,number>();
  for(const u of troops){
    if(u.nextPos||u.health<=0)continue;
    const enemy=troops.filter(v=>v.faction!==u.faction&&!v.nextPos&&legalCombat(s,u.pos,v.pos)).sort((a,b)=>a.health-b.health||a.id.localeCompare(b.id))[0];
    const scout=u.faction==='city'?c.scouts.find(g=>(!g.nextPos||g.progress<.5)&&legalCombat(s,u.pos,g.pos)):undefined;
    const target=enemy??scout;
    if(!target){if(u.faction==='rebel'&&c.camps.find(x=>x.id===u.homeId)?.phase==='raid')workDamage(s,u);continue;}
    u.status='fighting';
    const home=enemy?.faction==='city'?s.cities.find(x=>x.id===enemy.homeId):undefined;
    const hit=INFANTRY.attack*(home&&hexDistance(home.center,enemy!.pos)<=3?INFANTRY.cityDefence:1);
    damage.set(target.id,(damage.get(target.id)??0)+hit);
  }
  for(const u of troops)u.health=Math.max(0,u.health-(damage.get(u.id)??0));
  for(const g of c.scouts)g.health=Math.max(0,g.health-(damage.get(g.id)??0));
  for(const u of troops.filter(x=>x.health<=0)){
    if(u.faction==='city'){c.cityDeaths++;s.populationLedger.deaths++;}
    else c.rebelDeaths++;
  }
  c.infantry=troops.filter(u=>u.health>0);
  for(const g of [...c.scouts])if(g.health<=0)clearScout(s,g,false);
}

const roadDamageId=(a:HexCoord,b:HexCoord)=>'road:'+ [hexKey(a),hexKey(b)].sort().join('|');
const buildingDamageId=(p:HexCoord)=>'building:'+hexKey(p);
function damageTarget(s:SimState,u:Infantry,camp:RebelCamp):DamageRecord|undefined {
  const c=s.conflict!,C=CONFLICT_CONFIG;
  const prior=camp.damaged??=[];
  const candidates:DamageRecord[]=[];
  // Physical tile or legal adjacent interaction, bounded seven tiles, roads before buildings.
  for(const p of [u.pos,...hexDisk(u.pos,1)]){
    const t=s.tiles.get(hexKey(p));if(!t||!legalCombat(s,u.pos,p))continue;
    for(let d=0;d<6;d++){
      const other=hexNeighbor(t,d),next=s.tiles.get(hexKey(other)),id=roadDamageId(t,other);
      if(!next)continue;
      const existing=c.damage[id];
      if(existing&&existing.integrity===0)continue;
      if(!existing&&(!(t.roadMask&(1<<d))||!(next.roadMask&(1<<oppositeDir(d)))))continue;
      if(!prior.includes(id)&&prior.length>=C.damageTargets)continue;
      const [a,b]=[coord(t),other].sort((a,b)=>hexKey(a).localeCompare(hexKey(b)));
      const owner=t.roadOwner==='player'||next.roadOwner==='player';
      candidates.push(existing??{id,type:'road',pos:a,other:b,integrity:100,playerOwned:owner,seen:false,cost:Math.max(1,Math.round(SIM_CONFIG.MIN_ROAD_SEGMENT_COST*.6))});
    }
    if(t.building!=='none'){
      const id=buildingDamageId(t),existing=c.damage[id];
      if((existing?.integrity??100)<=(t.building==='city_hall'?25:0)||!prior.includes(id)&&prior.length>=C.damageTargets)continue;
      candidates.push(existing??{id,type:'building',pos:coord(t),integrity:100,
        playerOwned:t.building==='station'||t.building==='wharf',
        seen:false,cost:Math.round((t.building==='station'?SIM_CONFIG.STATION_BUILD_COST:t.building==='wharf'?SIM_CONFIG.WHARF_BUILD_COST:40)*.6)});
    }
  }
  return candidates.sort((a,b)=>Number(a.type==='building')-Number(b.type==='building')||a.integrity-b.integrity||a.id.localeCompare(b.id))[0];
}
function workDamage(s:SimState,u:Infantry):void {
  const c=s.conflict!,camp=c.camps.find(x=>x.id===u.homeId);if(!camp)return;
  const d=damageTarget(s,u,camp);if(!d)return;
  const t=s.tiles.get(hexKey(d.pos))!;
  if(!camp.damaged!.includes(d.id))camp.damaged!.push(d.id);
  if(!c.damage[d.id]){
    c.damageCount++;
    if(!d.playerOwned){
      d.cityId=t.cityId??[...s.cities].sort((a,b)=>hexDistance(a.center,d.pos)-hexDistance(b.center,d.pos))[0]?.id;
      d.material=d.type==='road'?'stone':'wood';d.materialDelivered=0;
    }
    (t.damageIds??=[]).push(d.id);
    if(d.other)(s.tiles.get(hexKey(d.other))!.damageIds??=[]).push(d.id);
  }
  c.damage[d.id]=d;
  const floor=d.type==='building'&&t.building==='city_hall'?25:0;
  d.integrity=Math.max(floor,d.integrity-CONFLICT_CONFIG.damagePerWork);
  if(currentlyObserved(s,d.pos)||(d.other&&currentlyObserved(s,d.other))){d.seen=true;d.observedIntegrity=d.integrity;}
  if(d.type==='building'){t.buildingIntegrity=d.integrity;return;}
  const b=s.tiles.get(hexKey(d.other!))!,dir=directionBetween(t,b);
  // Canonical storage on the sorted anchor only. Zero removes the reciprocal edge.
  (t.roadIntegrity??={})[dir]=d.integrity;
  if(d.integrity===0){t.roadMask&=~(1<<dir);b.roadMask&=~(1<<oppositeDir(dir));}
}
export function buildingIntegrity(t:HexTile|undefined):number{return t?.buildingIntegrity??100;}
export function repairDamage(s:SimState,d:DamageRecord,amount:number):boolean {
  const c=s.conflict,t=s.tiles.get(hexKey(d.pos));
  if(!c||!t||!c.damage[d.id]||amount<=0)return false;
  if(d.type==='road'){
    const b=s.tiles.get(hexKey(d.other!)),dir=b?directionBetween(t,b):-1;
    if(!b||dir<0||!isRoadMaskAllowed(t,addEdge(t.roadMask,dir))||!isRoadMaskAllowed(b,addEdge(b.roadMask,oppositeDir(dir))))return false;
  }
  d.integrity=Math.min(100,d.integrity+amount);
  if(d.type==='building'){
    if(d.integrity===100)delete t.buildingIntegrity;else t.buildingIntegrity=d.integrity;
  }else{
    const b=s.tiles.get(hexKey(d.other!)),dir=b?directionBetween(t,b):-1;
    if(!b||dir<0)return false;
    // Restore original reciprocal connection only; original surface/owner remain on tiles.
    if(d.integrity>0){t.roadMask=addEdge(t.roadMask,dir);b.roadMask=addEdge(b.roadMask,oppositeDir(dir));}
    if(d.integrity===100){delete t.roadIntegrity?.[dir];if(!Object.keys(t.roadIntegrity??{}).length)delete t.roadIntegrity;}
    else (t.roadIntegrity??={})[dir]=d.integrity;
  }
  if(currentlyObserved(s,d.pos)){d.seen=true;d.observedIntegrity=d.integrity;}
  if(d.integrity===100){
    if(d.material)c.repairMaterialUsed[d.material]+=d.materialDelivered??0;
    for(const p of [d.pos,...(d.other?[d.other]:[])]){
      const tile=s.tiles.get(hexKey(p))!;tile.damageIds=tile.damageIds?.filter(id=>id!==d.id);if(!tile.damageIds?.length)delete tile.damageIds;
    }
    delete c.damage[d.id];c.repairCount++;
  }
  return true;
}
export function stepCivicRepairs(s:SimState):boolean {
  const c=s.conflict;if(!c)return false;
  let changed=false;
  for(const d of Object.values(c.damage)){
    if(d.playerOwned||c.infantry.some(u=>u.faction==='rebel'&&hexDistance(u.pos,d.pos)<=2))continue;
    const city=s.cities.find(c=>c.id===d.cityId)??[...s.cities].sort((a,b)=>hexDistance(a.center,d.pos)-hexDistance(b.center,d.pos))[0];
    const price=Math.max(1,d.cost/4);
    if(city&&city.wealth>=price&&repairDamage(s,d,CONFLICT_CONFIG.repairCityWork+(d.materialDelivered??0)*2.5)){city.wealth-=price;changed=true;}
  }
  return changed;
}
export function damagedRoad(s:SimState,a:HexCoord,b:HexCoord):boolean{return !!s.conflict?.damage[roadDamageId(a,b)];}

function clearCamp(s:SimState,camp:RebelCamp,cityId:string):void {
  const c=s.conflict!;if(!c.camps.some(x=>x.id===camp.id))return;
  for(const g of [...c.scouts])if(g.campId===camp.id)clearScout(s,g,false);
  endRaid(s,camp);
  c.camps=c.camps.filter(x=>x.id!==camp.id);c.sightings=c.sightings.filter(x=>x.id!==camp.id);
  c.clearedCamps++;
  if(c.defence[cityId])delete c.defence[cityId].search;
}
function counterattackGoal(s:SimState,u:Infantry,city:City,search:SearchMemory):HexCoord|undefined {
  const c=s.conflict!,C=CONFLICT_CONFIG;
  if(s.elapsedSeconds>=search.deadline)return undefined;
  // Only a camp that the unit can physically see becomes a goal. Do not route to camps from hidden report IDs.
  const seen=c.camps.find(camp=>hexDistance(u.pos,camp.pos)<=C.vision&&
    !!u.known[hexKey(camp.pos)]);
  if(seen)return seen.pos;
  if(search.goal&&hexKey(u.pos)!==hexKey(search.goal)&&s.elapsedSeconds<search.nextSearch)return search.goal;
  if(u.nextPos)return search.goal;
  search.visited[hexKey(u.pos)]=true;
  if(s.elapsedSeconds<search.nextSearch)return search.goal;
  search.nextSearch=s.elapsedSeconds+2;
  infantrySurvey(s,u);
  const known=(p:HexCoord)=>hexDistance(city.center,p)<=C.searchRange&&
    (!!s.discovered[hexKey(p)]||!!u.known[hexKey(p)]);
  c.pathSearches++;
  const routes=expeditionRoutes(s.tiles,u.pos,known,u.entry);
  if(!search.visited[hexKey(search.last)]&&routes.has(hexKey(search.last))){
    search.goal=coord(search.last);return search.goal;
  }
  let best=-Infinity;search.goal=undefined;
  for(const [key,r] of routes){
    if(search.visited[key]||r.path.length<2||r.cost>7)continue;
    const p=r.path.at(-1)!;
    if(!expeditionRestTile(s.tiles.get(key)!))continue;
    const unknown=Array.from({length:6},(_,i)=>hexNeighbor(p,i)).filter(n=>!known(n)).length;
    const heading=(p.q-city.center.q)*(search.last.q-city.center.q)+(p.r-city.center.r)*(search.last.r-city.center.r);
    const score=unknown*3+hexDistance(p,city.center)*.35+heading/Math.max(1,hexDistance(city.center,search.last))*.6-hexDistance(p,search.last)*.15-r.cost*.3;
    if(score>best){best=score;search.goal=coord(p);}
  }
  return search.goal;
}

/** Last observed integrity, not the current hidden mutation. The canonical
 * damage record is referenced by each affected tile, never copied. */
export function projectConflictTile(s:SimState,t:HexTile):HexTile {
  if(!t.damageIds?.length||!s.conflict)return t;
  const out={...t,roadIntegrity:{...t.roadIntegrity}};delete out.damageIds;
  for(const id of t.damageIds){
    const d=s.conflict.damage[id];if(!d)continue;
    const seen=d.observedIntegrity??(d.seen?d.integrity:100);
    if(d.type==='building'){
      if(seen===100)delete out.buildingIntegrity;else out.buildingIntegrity=seen;
    }else if(d.other){
      const anchor=hexKey(t)===hexKey(d.pos),other=anchor?d.other:d.pos,dir=directionBetween(t,other);
      if(seen>0)out.roadMask=addEdge(out.roadMask,dir);else out.roadMask&=~(1<<dir);
      if(anchor){if(seen===100)delete out.roadIntegrity![dir];else out.roadIntegrity![dir]=seen;}
    }
  }
  return out;
}
export function civicRepairNeed(s:SimState,city:City,cargo:ResourceKind):number {
  if(!s.conflict||!defenceCargo(cargo))return 0;
  return Object.values(s.conflict.damage).filter(d=>d.cityId===city.id&&d.material===cargo&&d.seen)
    .reduce((n,d)=>n+Math.max(0,10-(d.materialDelivered??0)),0);
}
export function receiveRepair(s:SimState,city:City,cargo:ResourceKind,units:number):number {
  if(!s.conflict||!defenceCargo(cargo))return 0;
  let remainder=units;
  for(const d of Object.values(s.conflict.damage)){
    if(d.cityId!==city.id||d.material!==cargo||!d.seen||remainder<=0)continue;
    const n=Math.min(remainder,Math.max(0,10-(d.materialDelivered??0)));
    d.materialDelivered=(d.materialDelivered??0)+n;remainder-=n;
  }
  return units-remainder;
}
