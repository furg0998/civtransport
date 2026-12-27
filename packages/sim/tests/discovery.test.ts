import { describe, expect, it } from 'vitest';
import { GameSimulation, hexDistance, hexKey, hexNeighbor, SIM_CONFIG, type HexCoord, type HexTile } from '../src/index.js';
import { makeTile } from './orderFixtures.js';

const a={q:0,r:0}, mid={q:1,r:0}, b={q:2,r:0};
const hidden={q:9,r:-3};
const stateSnapshot=(s:GameSimulation)=>JSON.stringify({...s.state,tiles:[...s.state.tiles]});

function sparse(tiles:HexTile[],known:HexCoord[]) {
  const s=new GameSimulation(42);
  s.state.tiles=new Map(tiles.map(t=>[hexKey(t),t]));
  s.state.discovered={};s.state.playerMoney=10_000;
  s.invalidateWaterRoutes();
  for(const c of known)s.revealFromObservation(c,0);
  return s;
}

describe('08a shared discovery',()=>{
  it('starts with exactly radius five, including every fixed starter opportunity across seeds',()=>{
    for(const seed of [1,2,42,99,456]){
      const s=new GameSimulation(seed);
      expect(s.state.tiles.size).toBe(721);
      expect(Object.keys(s.state.discovered)).toHaveLength(91);
      const capital=s.state.cities[0].center;
      for(const t of s.state.tiles.values())expect(s.isDiscovered(t)).toBe(hexDistance(t,capital)<=SIM_CONFIG.INITIAL_DISCOVERY_RADIUS);
      for(const [c,building] of [[{q:-3,r:1},'farm'],[{q:-1,r:-3},'lumber_camp'],[{q:3,r:-2},'quarry']] as const){
        expect(s.getKnownTile(c)?.building).toBe(building);
      }
      expect(s.getKnownTile(hidden)).toBeUndefined();
    }
    expect(Object.keys(new GameSimulation(42,undefined,{discovery:'all'}).state.discovered)).toHaveLength(721);
  });

  it('keeps the three starter industry roads and orders buildable without debug reveal',()=>{
    const sim=new GameSimulation(42);
    const routes:[HexCoord[], 'food'|'wood'|'stone', 'donkey'|'runner'][]=[
      [[a,{q:-1,r:0},{q:-2,r:1},{q:-3,r:1}],'food','donkey'],
      [[a,{q:0,r:-1},{q:0,r:-2},{q:-1,r:-2},{q:-1,r:-3}],'wood','donkey'],
      [[a,{q:1,r:0},{q:2,r:-1},{q:3,r:-2}],'stone','runner'],
    ];
    for(const [path,cargo,kind] of routes){
      for(let i=1;i<path.length;i++)expect(sim.connectHexes(path[i-1],path[i]).ok).toBe(true);
      const v=sim.buyVehicle(kind,a).vehicle!;
      expect(v).toBeDefined();
      expect(sim.assignOrder(v.id,{origin:path.at(-1)!,destination:a,cargo,repeat:true}).ok).toBe(true);
    }
    expect(sim.state.playerMoney).toBeGreaterThanOrEqual(0);
    expect(Object.keys(sim.state.discovered)).toHaveLength(91);
  });

  it('reveals only observed positions, monotonically and idempotently, with JSON-safe knowledge',()=>{
    const s=new GameSimulation(42),before=JSON.stringify([...s.state.tiles]),cities=JSON.stringify(s.state.cities);
    const start=s.state.discoveryRevision;
    const expected=[...s.state.tiles.values()].filter(t=>!s.isDiscovered(t)&&hexDistance(t,hidden)<=1).map(hexKey);
    expect(s.revealFromObservation(hidden,1)).toEqual(expected);
    expect(s.state.discoveryRevision).toBe(start+1);
    expect(s.revealFromObservation(hidden,1)).toEqual([]);
    expect(s.revealFromObservation({q:90,r:90},1)).toEqual([]);
    expect(s.revealFromObservation(hidden,-1)).toEqual([]);
    expect(s.state.discoveryRevision).toBe(start+1);
    expect(JSON.stringify([...s.state.tiles])).toBe(before);
    expect(JSON.stringify(s.state.cities)).toBe(cities);
    const restored=new GameSimulation(42);
    restored.state.discovered=JSON.parse(JSON.stringify(s.state.discovered));
    restored.state.discoveryRevision=s.state.discoveryRevision;
    expect([...restored.state.tiles.values()].filter(restored.isDiscovered).map(hexKey)).toEqual([...s.state.tiles.values()].filter(s.isDiscovered).map(hexKey));
    const initial=Object.keys(restored.state.discovered).sort();
    restored.step(3.21);restored.step(.15);
    expect(Object.keys(restored.state.discovered).sort()).toEqual(initial);
  });

  it('rejects all hidden construction, dock, purchase and order attempts before charging or exposing terrain',()=>{
    const s=new GameSimulation(42);
    const before=stateSnapshot(s), edge=hexNeighbor(hidden,0);
    const reason={ok:false,reason:'Undiscovered terrain'};
    expect(s.canBuildRoadSegment(hidden,edge)).toEqual(reason);
    expect(s.connectHexes(hidden,edge)).toEqual(reason);
    expect(s.getRoadSegmentCost(hidden,edge)).toBe(Infinity);
    expect(s.previewRoadRoute([a,hidden]).tiles.size).toBe(0);
    expect(s.previewRoadRoute([a,hidden]).cost).toBe(0);
    expect(s.buildRoadRoute([hidden,edge],'dirt',0).ok).toBe(false);
    expect(s.upgradeRoad(hidden,'dirt')).toEqual(reason);
    expect(s.buildStation(hidden)).toEqual(reason);
    expect(s.previewWharf(hidden)).toEqual(reason);
    expect(s.buildWharf(hidden)).toEqual(reason);
    expect(s.wharfDockEdges(hidden)).toEqual([]);
    expect(s.dockWater(hidden)).toBeNull();
    expect(s.buyVehicle('donkey',hidden)).toEqual(reason);
    expect(s.buyVehicle('barge',hidden)).toEqual(reason);
    expect(s.previewRoute(hidden,a,'donkey')).toBeNull();
    expect(stateSnapshot(s)).toBe(before);
    const bought=s.buyVehicle('donkey',a);
    expect(bought.ok).toBe(true);
    const v=bought.vehicle!,after=stateSnapshot(s);
    expect(s.assignOrder(v.id,{origin:hidden,destination:a,cargo:'food',repeat:false})).toEqual(reason);
    expect(s.assignOrder(v.id,{origin:a,destination:hidden,cargo:'mail',repeat:false})).toEqual(reason);
    expect(s.assignOrder(v.id,{origin:a,destination:mid,finalCity:hidden,cargo:'mail',repeat:false})).toEqual(reason);
    expect(stateSnapshot(s)).toBe(after);
  });

  it('never chooses a hidden shortcut; a real public road built beyond the frontier is usable only after observation',()=>{
    const s=sparse([makeTile(a,'farm'),makeTile(mid),makeTile(b,'station')],[a,b]);
    s.getTile(a)!.stockpile.food=12;
    expect(s.connectHexes(a,mid,true).ok).toBe(true);
    expect(s.connectHexes(mid,b,true).ok).toBe(true);
    expect(s.getKnownTile(a)?.roadMask).toBe(0);
    const v=s.buyVehicle('donkey',a).vehicle!;
    expect(v).toBeDefined();
    const before=stateSnapshot(s);
    expect(s.previewRoute(a,b,'donkey')).toBeNull();
    expect(s.assignOrder(v.id,{origin:a,destination:b,cargo:'food',repeat:false}).ok).toBe(false);
    expect(stateSnapshot(s)).toBe(before);
    expect(s.revealFromObservation(mid,0)).toEqual([hexKey(mid)]);
    expect(s.getKnownTile(a)?.roadMask).toBe(1);
    expect(s.previewRoute(a,b,'donkey')).toEqual([a,mid,b]);
    expect(s.assignOrder(v.id,{origin:a,destination:b,cargo:'food',repeat:false}).ok).toBe(true);
  });

  it('uses a discovered detour instead of a shorter hidden road',()=>{
    const c={q:0,r:1},d={q:1,r:1};
    const s=sparse([a,mid,b,c,d].map(x=>makeTile(x)),[a,b,c,d]);
    for(const [from,to] of [[a,mid],[mid,b],[a,c],[c,d],[d,b]])expect(s.connectHexes(from,to,true).ok).toBe(true);
    expect(s.previewRoute(a,b,'donkey')).toEqual([a,c,d,b]);
    s.revealFromObservation(mid,0);
    expect(s.previewRoute(a,b,'donkey')).toEqual([a,mid,b]);
  });

  it('masks dock directions and caches only known water routes; reveal invalidates a cached failure',()=>{
    const wa={q:0,r:1},wb={q:2,r:1};
    const waters=[a,mid,b].map((c,i):HexTile=>({...makeTile(c),terrain:'river',elevation:0,
      water:{kind:'river',freshwater:true,mask:(i>0?8:0)|(i<2?1:0),downstream:i<2?0:undefined}}));
    const s=sparse([...waters,makeTile(wa),makeTile(wb)],[wa,wb,a,b]);
    expect(s.buildWharf(wa,2).ok).toBe(true);
    expect(s.buildWharf(wb,2).ok).toBe(true);
    expect(s.getKnownTile(a)?.water?.mask).toBe(0);
    expect(s.getKnownTile(a)?.water?.downstream).toBeUndefined();
    const boat=s.buyVehicle('barge',wa).vehicle!;
    const order={stops:[{wharf:wa,load:['food'] as const,unload:[]},{wharf:wb,load:[],unload:['food'] as const}],repeat:false};
    // mutable arrays are part of an order; keep fixture values independently owned.
    const o={...order,stops:order.stops.map(x=>({...x,load:[...x.load],unload:[...x.unload]}))};
    expect(s.bargeRouteSeconds(wa,wb)).toBeNull();
    expect(s.previewRoute(wa,wb,'barge')).toBeNull();
    const before=stateSnapshot(s);
    expect(s.assignBargeOrder(boat.id,o).ok).toBe(false);
    expect(stateSnapshot(s)).toBe(before);
    s.revealFromObservation(mid,0);
    expect(s.previewRoute(wa,wb,'barge')).toEqual([a,mid,b]);
    expect(s.bargeRouteSeconds(wa,wb)).toBeGreaterThan(0);
    expect(s.assignBargeOrder(boat.id,o).ok).toBe(true);
    expect(s.getKnownTile(a)?.water?.downstream).toBe(0);
  });

  it('hides unobserved city identity, territory and aggregates while civilisation still simulates',()=>{
    const s=new GameSimulation(42);
    const original=s.getProsperityScore(true);
    const tile=s.getTile(hidden)!;tile.cityId='hidden';tile.building='city_hall';
    s.state.cities.push({...structuredClone(s.state.cities[0]),id:'hidden',name:'Hidden city',center:hidden,tiles:[hidden],population:99});
    expect(s.knownCities).toHaveLength(1);
    expect(s.getKnownCityAt(hidden)).toBeUndefined();
    expect(s.getKnownTerritoryOwner(hidden)).toBeNull();
    expect(s.getProsperityScore(true)).toBe(original);
    expect(s.getProsperityScore()).toBeGreaterThan(original);
    const border=hexNeighbor(hidden,0);
    s.revealFromObservation(border,0);
    expect(s.getKnownTerritoryOwner(border)).toBeNull();
    s.revealFromObservation(hidden,0);
    expect(s.getKnownCityAt(hidden)?.name).toBe('Hidden city');
    expect(s.getKnownTerritoryOwner(border)?.name).toBe('Hidden city');
    expect(s.knownCities).toHaveLength(2);
  });
});
