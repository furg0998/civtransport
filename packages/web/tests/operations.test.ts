import {describe,it,expect} from 'vitest';
import {BULK_CARGO_KINDS,CARGO_DEFS,emptyCargoStock,GameSimulation,hexKey,type ResourceKind} from '@civtransport/sim';
import {fleetRows,type FleetFilters} from '../src/ui/fleetList.js';
import {recommendedTasks} from '../src/ui/recommendedTasks.js';
import {stationCargoPiles,drawStationStock} from '../src/renderer/waterArt.js';
import {stationDetailsHtml} from '../src/ui/stationDetails.js';

const filter:FleetFilters={search:'',kind:'',status:'',cargo:''};
describe('on-demand operations tools',()=>{
  it('filters search, type, cargo and status and sorts on numeric earnings/profit',()=>{
    const sim=new GameSimulation(42);sim.state.playerMoney=10000;
    const a=sim.buyVehicle('donkey',{q:0,r:0}).vehicle!;
    const b=sim.buyVehicle('runner',{q:0,r:0}).vehicle!;
    const c=sim.buyVehicle('donkey',{q:0,r:0}).vehicle!;
    a.name='Donkey 10';b.name='Runner 1';c.name='Donkey 2';
    a.totalEarned=100;b.totalEarned=9;c.totalEarned=24;
    a.operating.upkeep.assessed=95;c.operating.upkeep.assessed=3;
    a.order={origin:{q:-3,r:1},destination:{q:0,r:0},cargo:'food',repeat:true};
    a.paused=true;c.state='blocked';
    expect(fleetRows(sim.knownVehicles,filter,'name',false).map(r=>r.name)).toEqual(['Donkey 2','Donkey 10','Runner 1']);
    expect(fleetRows(sim.knownVehicles,filter,'earned',true).map(r=>r.earned)).toEqual([100,24,9]);
    expect(fleetRows(sim.knownVehicles,filter,'profit',true).map(r=>r.profit)).toEqual([21,9,5]);
    expect(fleetRows(sim.knownVehicles,{...filter,search:'donkey',kind:'donkey',status:'Paused',cargo:'food'},'name',false).map(r=>r.vehicle.id)).toEqual([a.id]);
    expect(fleetRows(sim.knownVehicles,{...filter,status:'Blocked'},'name',false).map(r=>r.vehicle.id)).toEqual([c.id]);
    expect(fleetRows(sim.knownVehicles,{...filter,search:'nothing'},'name',false)).toEqual([]);
  });
  it('ranks live food needs and visible material quotas, updates on delivery and never mutates simulation',()=>{
    const sim=new GameSimulation(42),city=sim.state.cities[0];city.foodDemand=20;city.foodLocalProduction=10;city.foodResilienceMonths=0;
    city.activeProject={id:'project',kind:'house',targetCoord:{q:1,r:0},totalMonths:12,progressMonths:1,quota:{wood:24},delivered:{wood:4}};
    const before=sim.snapshot(),tasks=recommendedTasks(sim);
    expect(tasks[0]).toMatchObject({cargo:'food',amount:10,priority:'Urgent',roadConnected:false});
    expect(tasks[0].origin).toEqual({q:-3,r:1});
    expect(tasks.find(t=>t.cargo==='wood')).toMatchObject({amount:20,priority:'Growth'});
    expect(sim.snapshot()).toEqual(before);
    const path=[city.center,{q:-1,r:0},{q:-2,r:1},{q:-3,r:1}];
    for(let i=1;i<path.length;i++)expect(sim.connectHexes(path[i-1],path[i],true).ok).toBe(true);
    expect(recommendedTasks(sim).find(t=>t.cargo==='food')?.roadConnected).toBe(true);
    const v=sim.buyVehicle('donkey',path[3]).vehicle!;
    expect(sim.assignOrder(v.id,{origin:path[3],destination:city.center,cargo:'food',repeat:true}).ok).toBe(true);
    expect(recommendedTasks(sim).find(t=>t.cargo==='food')?.activeServices).toBe(1);
    city.foodDeliveredThisMonth=10;city.activeProject.delivered.wood=24;
    expect(recommendedTasks(sim)).toEqual([]);
  });
  it('does not reveal hidden producers, cities or hidden construction projects; updates on discovery',()=>{
    const sim=new GameSimulation(42),city=sim.state.cities[0];
    city.foodDemand=20;city.foodLocalProduction=10;
    for(const t of sim.state.tiles.values())t.stockpile.food=0;
    const hidden=[...sim.state.tiles.values()].find(t=>!sim.isDiscovered(t)&&t.terrain==='plains'&&t.building==='none')!;
    hidden.building='farm';hidden.stockpile.food=80;
    city.activeProject={id:'project',kind:'farm',targetCoord:{q:hidden.q,r:hidden.r},totalMonths:10,progressMonths:0,quota:{wood:12},delivered:{}};
    const hiddenCity=[...sim.state.tiles.values()].find(t=>!sim.isDiscovered(t)&&t!==hidden&&t.terrain==='plains')!;
    const c={...structuredClone(city),id:'city-2',name:'Secret Town',center:{q:hiddenCity.q,r:hiddenCity.r}};
    sim.state.cities.push(c);hiddenCity.building='city_hall';hiddenCity.cityId=c.id;hiddenCity.stockpile.mail=40;
    const before=recommendedTasks(sim);
    expect(before).toHaveLength(1);expect(before[0].origin).toBeNull();
    expect(JSON.stringify(before)).not.toContain('Secret Town');
    sim.revealFromObservation(hidden,0);
    const after=recommendedTasks(sim);
    expect(after.find(t=>t.cargo==='food')).toMatchObject({origin:{q:hidden.q,r:hidden.r},stock:80});
    expect(after.some(t=>t.cargo==='wood')).toBe(true);
    sim.revealFromObservation(hiddenCity,0);
    expect(recommendedTasks(sim).some(t=>t.cargo==='mail'&&t.city.id==='city-2')).toBe(true);
  });
  it('represents actual per-cargo station stock, bounded by 12 piles, and clears when emptied',()=>{
    const sim=new GameSimulation(42),tile=sim.getTile({q:1,r:0})!;tile.building='station';
    const empty=emptyCargoStock();
    tile.stockpile={...empty};expect(stationCargoPiles(tile.stockpile)).toEqual([]);
    const low=stationCargoPiles({...empty,wood:1});expect(low).toEqual(['wood']);
    tile.stockpile=emptyCargoStock({food:80,wood:80,stone:80});
    const mixed=stationCargoPiles(tile.stockpile);expect(mixed).toHaveLength(Math.max(3,Math.ceil(36/BULK_CARGO_KINDS.length)));expect(new Set(mixed)).toEqual(new Set<ResourceKind>(['food','wood','stone']));
    expect(stationDetailsHtml(tile)).toContain('240 units');expect(stationDetailsHtml(tile)).toContain('80/80');
    const calls:number[][]=[];
    const ctx={fillStyle:'',fillRect(...a:number[]){calls.push(a);}} as unknown as CanvasRenderingContext2D;
    drawStationStock(ctx,tile,{x:0,y:0});expect(calls.length).toBeGreaterThan(12);
    tile.stockpile=empty;calls.length=0;drawStationStock(ctx,tile,{x:0,y:0});expect(calls).toHaveLength(0);
    expect(stationDetailsHtml(tile)).toContain('0 units');
  });
});

it('renders distinct compact cargo icons, with no word or stock number at any amount',async()=>{
  const {drawPixelBuildingLabels}=await import('../src/renderer/terrainArt.js');
  const {buildingVariant}=await import('../src/renderer/buildingArt.js');
  const sim=new GameSimulation(42);
  const shapes:string[]=[];
  for(const [kind,cargo,coord] of [
    ['farm','food',{q:-3,r:1}], ['lumber_camp','wood',{q:-1,r:-3}], ['quarry','stone',{q:3,r:-2}],
  ] as const){
    const tile=sim.getTile(coord)!;
    const texts:string[]=[],rects:Array<[string,number[]]>=[];
    const ctx={fillStyle:'',save(){},restore(){},translate(){},scale(){},beginPath(){},roundRect(){},fill(){},
      fillText(s:string){texts.push(s);},fillRect(...a:number[]){rects.push([this.fillStyle,a]);}} as unknown as CanvasRenderingContext2D;
    const draw=()=>drawPixelBuildingLabels(ctx,tile,{kind,position:{x:10,y:10},variant:buildingVariant(kind,tile)},sim.knownCities);
    tile.stockpile[cargo]=80;draw();
    expect(texts).toEqual([]);expect(rects.length).toBeGreaterThan(3);
    const shape=JSON.stringify(rects);shapes.push(shape);
    rects.length=0;tile.stockpile[cargo]=0;draw();
    expect(JSON.stringify(rects)).toBe(shape);expect(texts).toEqual([]);
  }
  expect(new Set(shapes).size).toBe(3);
});

it.each(BULK_CARGO_KINDS)('surfaces registered freight %s in station stock and project opportunities',cargo=>{
  const sim=new GameSimulation(42),city=sim.knownCities[0];
  const producer=sim.getTile({q:-3,r:1})!;
  for(const tile of sim.state.tiles.values())tile.stockpile[cargo]=0;
  city.foodDemand=city.foodLocalProduction;
  producer.building='workshop';
  producer.productionRate={[cargo]:4};
  producer.stockpile=emptyCargoStock({[cargo]:10});
  city.activeProject={id:'cargo-project',kind:'workshop',targetCoord:city.center,
    totalMonths:4,progressMonths:0,quota:{[cargo]:5},delivered:{}};
  const task=recommendedTasks(sim).find(t=>t.id===city.id+':'+cargo);
  expect(task).toMatchObject({cargo,amount:5,origin:{q:producer.q,r:producer.r},stock:10});
  const station=sim.getTile({q:1,r:0})!;
  station.building='station';station.stockpile=emptyCargoStock({[cargo]:10});
  expect(stationDetailsHtml(station)).toContain(CARGO_DEFS[cargo].label);
  expect(stationDetailsHtml(station)).toContain('10 units');
  expect(stationCargoPiles(station.stockpile)).toContain(cargo);
});
