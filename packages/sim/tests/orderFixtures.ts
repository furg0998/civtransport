import { emptyCargoStock, GameSimulation, hexKey, type City, type HexCoord, type HexTile, type ResourceKind, type Vehicle, type VehicleKind, type RoadSurface, type SimulationOptions } from '../src/index.js';

export const A={q:0,r:0}, B={q:2,r:0}, FARM={q:-1,r:0}, WOOD={q:3,r:0},
  MID={q:1,r:0}, HOUSE={q:0,r:-1}, RELAY={q:-2,r:0}, APPROACH={q:0,r:1}, ADJACENT_STATION={q:1,r:-1};

export function makeTile(coord:HexCoord,building:HexTile['building']='none',cityId:string|null=null): HexTile {
  return {...coord,building,cityId,terrain:'plains',elevation:1,roadMask:0,roadSurface:'none',roadOwner:'none',
    stockpile:emptyCargoStock(),productionRate:{},decorSeed:42};
}

export function orderFixture(surface:'trail'|'dirt'|'cobble'='dirt',options:SimulationOptions={}) {
  const s=new GameSimulation(42,undefined,{discovery:'all',geography:'legacy',...options}),template=s.state.cities[0];
  const city=(id:string,name:string,center:HexCoord,tiles:HexCoord[]):City=>({
    ...structuredClone(template),id,name,center:{...center},tiles:tiles.map(t=>({...t})),wealth:0,
    population:20,housingCapacity:34,foodLastSurplus:5,foodDeliveredThisMonth:0,totalDeliveriesReceived:0,
    activeProject:null,settlerProgress:0,
  });
  s.state.cities=[city('city-a','Alderbrook',A,[A,HOUSE]),city('city-b','Stoneford',B,[B])];
  const tiles=[
    makeTile(A,'city_hall','city-a'),makeTile(B,'city_hall','city-b'),makeTile(HOUSE,'house','city-a'),
    makeTile(FARM,'farm'),makeTile(WOOD,'lumber_camp'),makeTile(MID),makeTile(RELAY,'station'),
    makeTile(APPROACH,'station'),makeTile(ADJACENT_STATION,'station'),
  ];
  s.state.tiles=new Map(tiles.map(t=>[hexKey(t),t]));
  s.state.playerMoney=10000;
  for (const t of [A,B]) {s.getTile(t)!.stockpile.mail=12;s.getTile(t)!.productionRate.mail=1.2;}
  s.getTile(FARM)!.stockpile.food=80;s.getTile(FARM)!.productionRate.food=12;
  s.getTile(WOOD)!.stockpile.wood=80;s.getTile(WOOD)!.productionRate.wood=11;
  if(surface==='cobble'){
    s.state.metrics.totalUnitsDelivered.wood=100; // historical researched-route fixture
    s.state.playerTechsUnlocked.push('timber_bridges','surveying','warehousing');
    if(!s.researchPlayerTech('pack_saddles').ok||!s.researchPlayerTech('cobblestone_roads').ok)throw Error('tech');
    s.state.playerTechsUnlocked.push('handcarts');
  }
  // Two independent feeder routes, plus the city-to-city connection and relay.
  for(const [a,b] of [[FARM,A],[WOOD,B],[A,MID],[MID,B],[A,HOUSE],[FARM,RELAY],[A,ADJACENT_STATION]]){
    const x=s.connectHexes(a,b,false,surface);
    if(!x.ok)throw Error(JSON.stringify(x));
  }
  return s;
}

export function buy(s:GameSimulation,kind:VehicleKind,at:HexCoord):Vehicle{
  const res=s.buyVehicle(kind,at);
  if(!res.ok||!res.vehicle)throw Error(res.reason??'buy failed');
  return res.vehicle;
}
export function order(s:GameSimulation,v:Vehicle,origin:HexCoord,destination:HexCoord,cargo:ResourceKind,repeat=false){
  const res=s.assignOrder(v.id,{origin,destination,cargo,repeat});
  if(!res.ok)throw Error(res.reason??'assignment failed');
}
export function until(s:GameSimulation,predicate:()=>boolean,maxSeconds=50){
  for(let i=0;i<=Math.ceil(maxSeconds/.025);i++){
    if(predicate())return;
    s.step(.025);
  }
  throw Error('fixture did not reach target within '+maxSeconds+' seconds');
}
