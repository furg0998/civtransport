import {hexDistance,hexKey,type HexCoord} from './hex.js';
import {expeditionRoutes,expeditionRestTile} from './expeditions.js';
import {SIM_CONFIG} from './config.js';
import type {SimState} from './types.js';

export type GameMode='peaceful'|'conflict';
export const CONFLICT_CONFIG={
  graceMonths:12, cooldownMonths:12, minRange:6,maxRange:15,maxCost:25,
  spawnChance:.28,maxCamps:8,citiesPerCamp:2,vision:2,checksPerMonth:3,
  observationSeconds:.25
} as const;
export interface RebelCamp {
  id:string; pos:HexCoord; eligibleCityId:string; foundedMonth:number;
  phase:'dormant'; nextAction:number;
}
export interface CampSighting {id:string;pos:HexCoord;seenAt:number}
export interface ConflictState {
  nextId:number;random:number;nextMonth:number;cityCursor:number;nextObservation:number;
  camps:RebelCamp[];sightings:CampSighting[];cooldowns:Record<string,number>;
  candidateChecks:number;pathSearches:number;
}
export function newConflict(seed:number):ConflictState {
  return {nextId:1,random:(seed^0x89abcd01)>>>0,nextMonth:CONFLICT_CONFIG.graceMonths,
    cityCursor:0,nextObservation:0,camps:[],sightings:[],cooldowns:{},candidateChecks:0,pathSearches:0};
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
      c.camps.push({id:'camp-'+c.nextId++,pos,eligibleCityId:city.id,foundedMonth:s.monthIndex,phase:'dormant',nextAction:s.elapsedSeconds});
    }
  }
}
export function validateConflict(mode:unknown,c:ConflictState|undefined,keys:Set<string>,cities:Set<string>):boolean {
  if(mode!==undefined&&mode!=='peaceful'&&mode!=='conflict')return false;
  if(mode!=='conflict')return c===undefined;
  if(!c||!Array.isArray(c.camps)||!Array.isArray(c.sightings)||!c.cooldowns||
    ![c.nextId,c.random,c.nextMonth,c.cityCursor,c.nextObservation,c.candidateChecks,c.pathSearches].every(n=>Number.isFinite(n)&&n>=0)||
    !Number.isSafeInteger(c.nextId)||c.nextId<1||c.camps.length>CONFLICT_CONFIG.maxCamps||
    !Object.values(c.cooldowns).every(n=>Number.isSafeInteger(n)&&n>=0))return false;
  const ids=new Set<string>(),sites=new Set<string>(),targets=new Set<string>();
  for(const x of c.camps){
    if(!x||!x.pos||!keys.has(hexKey(x.pos))||!/^camp-\d+$/.test(x.id)||Number(x.id.slice(5))>=c.nextId||
      ids.has(x.id)||sites.has(hexKey(x.pos))||targets.has(x.eligibleCityId)||!cities.has(x.eligibleCityId)||
      x.phase!=='dormant'||![x.foundedMonth,x.nextAction].every(n=>Number.isFinite(n)&&n>=0))return false;
    ids.add(x.id);sites.add(hexKey(x.pos));targets.add(x.eligibleCityId);
  }
  return c.sightings.every(x=>x&&x.pos&&keys.has(hexKey(x.pos))&&ids.has(x.id)&&Number.isFinite(x.seenAt)&&x.seenAt>=0);
}
