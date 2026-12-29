import {isWaterVehicle} from '@civtransport/sim';
import {CARGO_DEFS,CARGO_KINDS,industryDefinition,processorInputCapacity,cargoRecord,producedCargoKinds,hexDistance,hexEquals,hexKey,type City,type GameSimulation,type HexCoord,type ResourceKind} from '@civtransport/sim';

export interface RecommendedTask {
  id:string; cargo:ResourceKind; city:Pick<City,'id'|'name'|'center'>; origin:HexCoord|null; stock:number;
  reason:string; amount:number; priority:'Urgent'|'Growth'|'Opportunity';
  activeServices:number; distance:number|null; roadConnected:boolean;
}
type Candidate=Omit<RecommendedTask,'roadConnected'> & { score:number };
interface Source { pos:HexCoord; stock:number; cityId:string|null }

/** A read-only shortlist of discovered economic opportunities, never a contract
 * or guaranteed profit. Find one nearest available source per city/cargo need.
 * Keep pathfinding bounded to the displayed shortlist, not every pair of tiles. */
export function recommendedTasks(sim:GameSimulation,limit=16):RecommendedTask[] {
  const cities=sim.knownCities;
  const sources = cargoRecord<Source[]>(()=>[]);
  for(const t of sim.state.tiles.values()){
    if(!sim.isDiscovered(t)||t.buildingIntegrity===0)continue;
    if(!['farm','lumber_camp','quarry','station','wharf','city_hall'].includes(t.building)&&!producedCargoKinds(t).length)continue;
    for(const cargo of CARGO_KINDS){
      // Ordinary mail must originate from a city hall. Wharf mail has a
      // specific final city, so don't suggest generic mail from a relay.
      if(cargo==='mail'&&t.building!=='city_hall')continue;
      if(cargo==='mail'&&!cities.some(c=>c.id===t.cityId&&hexEquals(c.center,t)))continue;
      const stock=Math.floor(t.stockpile[cargo]);
      if(stock>0)sources[cargo].push({pos:{q:t.q,r:t.r},stock,cityId:t.cityId});
    }
  }

  const coverage=new Map<string,number>();
  const mailOrigins=new Set<string>();
  for(const v of sim.knownVehicles){
    const o=v.order;
    if(!o||isWaterVehicle(v.kind)||v.paused||v.state==='blocked'||v.state==='idle'||
      !sim.isDiscovered(o.origin)||!sim.isDiscovered(o.destination))continue;
    const city=sim.getKnownCityAt(o.destination);
    if(!city)continue;
    const key=city.id+':'+o.cargo;
    coverage.set(key,(coverage.get(key)??0)+1);
    if(o.cargo==='mail')mailOrigins.add(hexKey(o.origin));
  }
  const tasks:Candidate[]=[];
  const town=(c:City)=>({id:c.id,name:c.name,center:{...c.center}});
  const need=(city:City,cargo:ResourceKind,amount:number,reason:string,priority:RecommendedTask['priority'],score:number)=>{
    let source:Source|undefined,distance=Infinity;
    for(const s of sources[cargo]){
      if(hexEquals(s.pos,city.center))continue;
      const d=hexDistance(s.pos,city.center);
      if(d<distance||(d===distance&&s.stock>(source?.stock??0))){source=s;distance=d;}
    }
    const activeServices=coverage.get(city.id+':'+cargo)??0;
    tasks.push({id:city.id+':'+cargo+(reason.startsWith('Defence')?':defence':reason.startsWith('Repair')?':repair':''),cargo,city:town(city),origin:source?.pos??null,stock:source?.stock??0,
      amount,reason,priority,activeServices,distance:source?distance:null,score:score-(activeServices?15:0)});
  };

  for(const city of cities){
    const deficit=Math.ceil(city.foodDemand-city.foodLocalProduction-city.foodDeliveredThisMonth-1e-9);
    if(deficit>0){
      const urgent=city.foodResilienceMonths<2;
      need(city,'food',deficit,`Needs ${deficit} more food this month · ${city.foodResilienceMonths.toFixed(1)} months of resilience`,
        urgent?'Urgent':'Growth', (urgent?100:65)+Math.min(15,deficit));
    }
    const defence=sim.civicDefence(city.id);
    if(defence?.alert){
      if(defence.woodNeed>0)need(city,'wood',defence.woodNeed,'Defence training needs wood','Urgent',135);
      if(defence.stoneNeed>0)need(city,'stone',defence.stoneNeed,'Defence training needs stone','Urgent',135);
    }
    const repair=sim.civicRepairRequests(city.id);
    if(repair?.wood)need(city,'wood',repair.wood,'Repair public buildings','Growth',85);
    if(repair?.stone)need(city,'stone',repair.stone,'Repair public roads','Growth',85);
    const p=city.activeProject;
    if(p&&sim.isDiscovered(p.targetCoord))for(const cargo of CARGO_KINDS){
      const remaining=Math.ceil((p.quota[cargo]??0)-(p.delivered[cargo]??0));
      if(remaining>0)need(city,cargo,remaining,`${p.kind.replaceAll('_',' ')} project needs ${remaining} ${CARGO_DEFS[cargo].label.toLowerCase()}`,'Growth',50+Math.min(15,remaining));
    }
  }
  // Processor inputs are independent terminal destinations, not city quotas.
  for(const t of sim.state.tiles.values()){
    if(!sim.isDiscovered(t)||t.buildingIntegrity===0)continue;
    const recipe=industryDefinition(t.building);
    if(!recipe)continue;
    const city=sim.knownCities.find(c=>c.id===t.cityId);if(!city)continue;
    for(const cargo of CARGO_KINDS){
      const amount=processorInputCapacity(t,cargo);if(!amount)continue;
      let source:Source|undefined,distance=Infinity;
      for(const candidate of sources[cargo]){if(hexEquals(candidate.pos,t))continue;const d=hexDistance(candidate.pos,t);if(d<distance){source=candidate;distance=d;}}
      tasks.push({id:hexKey(t)+':input:'+cargo,cargo,city:{id:city.id,name:t.building.replaceAll('_',' '),center:{q:t.q,r:t.r}},
        origin:source?.pos??null,stock:source?.stock??0,amount,reason:'Processor needs '+CARGO_DEFS[cargo].label,priority:'Opportunity',activeServices:0,distance:source?distance:null,score:45});
    }
  }
  for(const city of cities){const demand=sim.knownCityCargoDemand(city.id,'luxury');if(demand>0)need(city,'luxury',demand,'Market luxury demand','Opportunity',30);}
  // One new mail opportunity per producing city, to its nearest other city.
  // Do not advertise a duplicate if a working order is already serving it.
  for(const s of sources.mail){
    if(mailOrigins.has(hexKey(s.pos)))continue;
    let dest:City|undefined,distance=Infinity;
    for(const c of cities){
      if(c.id===s.cityId)continue;
      const d=hexDistance(c.center,s.pos);
      if(d<distance){dest=c;distance=d;}
    }
    if(dest)tasks.push({id:'mail:'+hexKey(s.pos),cargo:'mail',city:town(dest),origin:s.pos,stock:s.stock,
      amount:s.stock,reason:'Deliver accumulated mail to another town',priority:'Opportunity',activeServices:0,distance,score:20});
  }
  return tasks.sort((a,b)=>b.score-a.score||(a.distance??Infinity)-(b.distance??Infinity)||a.id.localeCompare(b.id))
    .slice(0,limit).map(({score:_,...task})=>({...task,
      // A donkey can use every land-road class and carry each current cargo.
      // One path search per surfaced task is enough to check connectivity.
      roadConnected:!!task.origin&&sim.getCargoCapacity('donkey',task.cargo).units>0&&
        !!sim.previewRoute(task.origin,task.city.center,'donkey')}));
}
