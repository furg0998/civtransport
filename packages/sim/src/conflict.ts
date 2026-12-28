import {hexDistance,hexKey,hexDisk,hexNeighbor,directionBetween,oppositeDir,type HexCoord} from './hex.js';
import {expeditionRoutes,expeditionRestTile,expeditionEdge,expeditionTurn} from './expeditions.js';
import {SIM_CONFIG} from './config.js';
import type {SimState,City,ResourceKind} from './types.js';

export type GameMode='peaceful'|'conflict';
export const CONFLICT_CONFIG={
  graceMonths:12, cooldownMonths:12, minRange:6,maxRange:15,maxCost:25,
  spawnChance:.28,maxCamps:8,citiesPerCamp:2,vision:2,checksPerMonth:3,
  observationSeconds:.25,scoutDelay:12,scoutDuration:96,scoutSpeed:1.6,scoutSight:2,scoutRange:17
} as const;
export interface RebelCamp {
  id:string; pos:HexCoord; eligibleCityId:string; foundedMonth:number;
  phase:'dormant'|'scouting'|'reported'; nextAction:number; targetCityId?:string;
}
export interface Scout {
  id:string;campId:string;pos:HexCoord;nextPos?:HexCoord;progress:number;entry:number;
  path:HexCoord[];known:Record<string,true>;visited:Record<string,true>;deadline:number;
  returning:boolean;targetCityId?:string;health:number;
}
export interface CityAlert {id:string;cityId:string;campId:string;observed:HexCoord;reported:boolean;at:number}
export const INFANTRY={id:'infantry',recipe:{wood:20,stone:10},residents:1,trainingSeconds:12,health:100,cap:3,residentFloor:18,urgency:1.5} as const;
export type DefenceCargo=keyof typeof INFANTRY.recipe;
export interface TrainingJob {id:string;finishAt:number}
export interface Infantry {id:string;kind:typeof INFANTRY.id;faction:'city'|'rebel';homeId:string;pos:HexCoord;health:number}
export interface DefenceStock {wood:number;stone:number;training:TrainingJob[];received:Record<DefenceCargo,number>;consumed:Record<DefenceCargo,number>}
export interface CampSighting {id:string;pos:HexCoord;seenAt:number}
export interface ConflictState {
  nextId:number;random:number;nextMonth:number;cityCursor:number;nextObservation:number;
  camps:RebelCamp[];defence:Record<string,DefenceStock>;infantry:Infantry[];scouts:Scout[];alerts:CityAlert[];sightings:CampSighting[];cooldowns:Record<string,number>;
  candidateChecks:number;pathSearches:number;
}
export function newConflict(seed:number):ConflictState {
  return {nextId:1,random:(seed^0x89abcd01)>>>0,nextMonth:CONFLICT_CONFIG.graceMonths,
    cityCursor:0,nextObservation:0,camps:[],defence:{},infantry:[],scouts:[],alerts:[],sightings:[],cooldowns:{},candidateChecks:0,pathSearches:0};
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
    s.vehicles.some(v=>hexDistance(v.pos,pos)<=CONFLICT_CONFIG.vision);
}
export function observeCamps(s:SimState):void {
  const c=s.conflict;if(!c||s.elapsedSeconds+1e-8<c.nextObservation)return;
  c.nextObservation=s.elapsedSeconds+CONFLICT_CONFIG.observationSeconds;
  for(const camp of c.camps){
    if(!currentlyObserved(s,camp.pos))continue;
    const sight=c.sightings.find(x=>x.id===camp.id);
    if(sight)sight.seenAt=s.elapsedSeconds;
    else c.sightings.push({id:camp.id,pos:{...camp.pos},seenAt:s.elapsedSeconds});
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
  if(!c||!Array.isArray(c.camps)||!Array.isArray(c.sightings)||!Array.isArray(c.scouts)||!Array.isArray(c.alerts)||!Array.isArray(c.infantry)||!c.defence||!c.cooldowns||
    ![c.nextId,c.random,c.nextMonth,c.cityCursor,c.nextObservation,c.candidateChecks,c.pathSearches].every(n=>Number.isFinite(n)&&n>=0)||
    !Number.isSafeInteger(c.nextId)||c.nextId<1||c.camps.length>CONFLICT_CONFIG.maxCamps||
    !Object.values(c.cooldowns).every(n=>Number.isSafeInteger(n)&&n>=0))return false;
  const ids=new Set<string>(),sites=new Set<string>(),targets=new Set<string>();
  for(const x of c.camps){
    if(!x||!x.pos||!keys.has(hexKey(x.pos))||!/^camp-\d+$/.test(x.id)||Number(x.id.slice(5))>=c.nextId||
      ids.has(x.id)||sites.has(hexKey(x.pos))||targets.has(x.eligibleCityId)||!cities.has(x.eligibleCityId)||
      !['dormant','scouting','reported'].includes(x.phase)||![x.foundedMonth,x.nextAction].every(n=>Number.isFinite(n)&&n>=0))return false;
    ids.add(x.id);sites.add(hexKey(x.pos));targets.add(x.eligibleCityId);
  }
  if(!c.scouts.every(g=>g&&ids.has(g.campId)&&g.pos&&keys.has(hexKey(g.pos))&&
    (!g.nextPos||keys.has(hexKey(g.nextPos)))&&g.progress>=0&&g.progress<=1&&Number.isFinite(g.deadline)&&
    Array.isArray(g.path)&&g.path.every(p=>keys.has(hexKey(p)))&&g.known&&g.visited&&g.health>0&&
    (!g.targetCityId||cities.has(g.targetCityId)))||new Set(c.scouts.map(g=>g.campId)).size!==c.scouts.length||
    !c.alerts.every(a=>a&&cities.has(a.cityId)&&ids.has(a.campId)&&a.observed&&keys.has(hexKey(a.observed))))return false;
  if(!Object.entries(c.defence).every(([id,d])=>cities.has(id)&&d&&Array.isArray(d.training)&&d.training.length<=INFANTRY.cap&&
    (['wood','stone'] as const).every(k=>[d[k],d.received?.[k],d.consumed?.[k]].every(n=>Number.isFinite(n)&&n>=0)&&d.received[k]-d.consumed[k]===d[k])&&
    d.training.every(j=>typeof j.id==='string'&&Number.isFinite(j.finishAt)))||
    !c.infantry.every(u=>u&&u.kind===INFANTRY.id&&u.pos&&keys.has(hexKey(u.pos))&&u.health>0&&u.health<=INFANTRY.health&&
      (u.faction==='city'?cities.has(u.homeId):ids.has(u.homeId))))return false;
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
  if(camp){camp.phase=success?'reported':'dormant';camp.targetCityId=success?g.targetCityId:undefined;camp.nextAction=s.elapsedSeconds+CONFLICT_CONFIG.scoutDelay;}
  c.alerts=c.alerts.filter(a=>a.campId!==g.campId||success);
  if(success)for(const a of c.alerts)if(a.campId===g.campId)a.reported=true;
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
    const known=(p:HexCoord)=>!!g.known[hexKey(p)]&&hexDistance(p,camp.pos)<=C.scoutRange;
    if(g.nextPos){
      const cost=expeditionEdge(s.tiles,g.pos,g.nextPos,known);
      if(!Number.isFinite(cost)){clearScout(s,g,false);continue;}
      g.progress=Math.min(1,g.progress+dt*C.scoutSpeed/cost);
      if(g.progress<1)continue;
      g.entry=oppositeDir(directionBetween(g.pos,g.nextPos));g.pos=g.nextPos;g.nextPos=undefined;g.progress=0;scoutSurvey(s,g);
    }
    if(!g.returning){
      // Detection uses immediate legal pedestrian observation, never eligibleCityId.
      const city=s.cities.find(x=>hexDistance(x.center,g.pos)<=C.scoutSight&&
        (hexDistance(x.center,g.pos)===0||hexDistance(x.center,g.pos)===1&&Number.isFinite(expeditionEdge(s.tiles,g.pos,x.center,()=>true))));
      if(city){
        g.returning=true;g.targetCityId=city.id;g.path=[];
        if(!c.alerts.some(a=>a.campId===camp.id))c.alerts.push({id:'alert-'+c.nextId++,cityId:city.id,campId:camp.id,observed:coord(g.pos),at:s.elapsedSeconds,reported:false});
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
export function defenceNeed(s:SimState,city:City,cargo:ResourceKind):number {
  const c=s.conflict;if(!c||!defenceCargo(cargo)||!c.alerts.some(a=>a.cityId===city.id))return 0;
  const d=c.defence[city.id],ready=c.infantry.filter(u=>u.faction==='city'&&u.homeId===city.id).length;
  const count=Math.max(0,Math.min(INFANTRY.cap-ready-(d?.training.length??0),Math.floor(city.population-INFANTRY.residentFloor)));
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
    // Already committed jobs finish even if the warning stands down. No free materials or new jobs while calm.
    for(const j of d.training.filter(j=>s.elapsedSeconds>=j.finishAt)){
      c.infantry.push({id:j.id,kind:INFANTRY.id,faction:'city',homeId:city.id,pos:coord(city.center),health:INFANTRY.health});
      d.training=d.training.filter(x=>x.id!==j.id);
    }
    if(!active)continue;
    let count=c.infantry.filter(u=>u.faction==='city'&&u.homeId===city.id).length+d.training.length;
    while(count<INFANTRY.cap&&city.population>=INFANTRY.residentFloor+INFANTRY.residents&&
      d.wood>=INFANTRY.recipe.wood&&d.stone>=INFANTRY.recipe.stone){
      for(const k of ['wood','stone'] as const){d[k]-=INFANTRY.recipe[k];d.consumed[k]+=INFANTRY.recipe[k];}
      city.population-=INFANTRY.residents;
      d.training.push({id:'infantry-'+c.nextId++,finishAt:s.elapsedSeconds+INFANTRY.trainingSeconds});count++;
    }
  }
}
