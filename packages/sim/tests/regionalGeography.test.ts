import {describe,it,expect} from 'vitest';
import {generateWorld,GameSimulation,MAP_SIZES,mapTileCount,hexDisk,hexDistance,hexKey,hexNeighbor,listEdges,oppositeDir,
  nearFreshwater,expeditionRoutes,SIM_CONFIG,type HexTile} from '../src/index.js';

const center={q:0,r:0},starter=[{q:-3,r:1},{q:-1,r:-3},{q:3,r:-2}];
const seeds=[0,1,2,3,4,5,6,7,8,9,42,77,123,1337,1729,65535,123456789,2147483648,4294967294,4294967295];

function checkWater(tiles:Map<string,HexTile>,context:string){
  const checked=new Set<string>();
  let branches=0,lakes=0,rivers=0,seas=0;
  const verify=(condition:unknown,message:string)=>{if(!condition)throw Error(context+': '+message);};
  for(const t of tiles.values()){
    const w=t.water;if(!w)continue;
    if(w.kind==='shore'){
      verify(t.terrain!=='river','shore is not dry');
      for(const d of listEdges(w.mask)){
        const n=tiles.get(hexKey(hexNeighbor(t,d)))?.water;
        verify(n?.kind==='lake'||n?.kind==='sea','shore edge does not face open water');
      }
      continue;
    }
    verify(!t.roadMask&&t.building==='none'&&t.terrain==='river','water occupied by building/road');
    verify(w.freshwater===(w.kind!=='sea'),'incorrect water salinity');
    for(const d of listEdges(w.mask)){
      const n=tiles.get(hexKey(hexNeighbor(t,d)))?.water;
      verify(n&&n.kind!=='shore'&&(n.mask&(1<<oppositeDir(d))), 'nonreciprocal water edge');
    }
    if(w.kind==='river'){
      rivers++;if(listEdges(w.mask).length>=3)branches++;
      // Memoized downstream traversal across the whole graph, no cycles.
      let current=t;const path=new Set<string>();
      while(current.water?.kind==='river'&&!checked.has(hexKey(current))){
        const k=hexKey(current),d=current.water.downstream;
        verify(!path.has(k),'flow cycle');path.add(k);
        verify(d!==undefined&&!!(current.water.mask&(1<<d)),'river has no connected outlet');
        current=tiles.get(hexKey(hexNeighbor(current,d!)))!;
        verify(current?.water&&current.water.kind!=='shore','flow exits water');
      }
      for(const k of path)checked.add(k);
    }
    if(w.kind==='sea')seas++;
  }
  // A connected freshwater full-water body fits within 5 hexes across.
  const lakeSeen=new Set<string>();
  for(const t of tiles.values()){
    if(t.water?.kind!=='lake'||lakeSeen.has(hexKey(t)))continue;
    lakes++;const body=[t];lakeSeen.add(hexKey(t));
    for(let i=0;i<body.length;i++)for(const d of listEdges(body[i].water!.mask)){
      const n=tiles.get(hexKey(hexNeighbor(body[i],d)))!;
      if(n.water?.kind==='lake'&&!lakeSeen.has(hexKey(n))){body.push(n);lakeSeen.add(hexKey(n));}
    }
    verify(body.length<=19&&body.every(a=>body.every(b=>hexDistance(a,b)<=4)),'oversize freshwater lake');
  }
  return {branches,lakes,rivers,seas};
}
describe('regional-v1 geography (new game only)',()=>{
  for(const {radius,label} of MAP_SIZES)it(`validates 20 inland and 20 coastal seeds on ${label}`,()=>{
    let sumRivers=0,sumLakes=0,sumBranches=0,sumProducers=0;
    for(const seed of seeds)for(const coastal of [false,true]){
      const context=`seed ${seed} radius ${radius} coastal ${coastal}`;
      const s=new GameSimulation(seed,radius,{geography:'regional-v1',coastal}),tiles=s.state.tiles;
      expect(tiles.size,context).toBe(mapTileCount(radius));expect(s.state.cities,context).toHaveLength(1);
      expect(Object.keys(s.state.discovered),context).toHaveLength(91);
      expect(nearFreshwater(tiles,center),context).toBe(true);
      const metrics=checkWater(tiles,context);
      expect(metrics.lakes,context).toBeGreaterThan(0);
      expect(metrics.rivers,context).toBeGreaterThan(0);
      expect(metrics.seas>0,context).toBe(coastal);
      sumRivers+=metrics.rivers;sumLakes+=metrics.lakes;sumBranches+=metrics.branches;
      const routes=expeditionRoutes(tiles,center,s.isDiscovered);
      for(const p of starter){
        const route=routes.get(hexKey(p));
        expect(route,context).toBeDefined();
        expect(s.previewRoadRoute(route!.path,'trail').ok,context).toBe(true);
      }
      // The dry first-settlement opportunity meets the game's actual
      // freshwater/spacing/observed budget constraints, not a hidden order.
      const first={q:0,r:5},route=routes.get(hexKey(first));
      expect(s.getKnownTile(first)?.terrain,context).toBe('plains');
      expect(s.getTile(first)?.building,context).toBe('none');
      expect(route,context).toBeDefined();
      expect(2*route!.cost,context).toBeLessThanOrEqual(SIM_CONFIG.ADVENTURER_ENDURANCE);
      expect([...hexDisk(first,2)].some(c=>{const w=s.getKnownTile(c)?.water;return w?.freshwater&&w.kind!=='shore';}),context).toBe(true);
      let far=0;
      for(const t of tiles.values())if(['farm','lumber_camp','quarry'].includes(t.building)){
        const expected={farm:'plains',lumber_camp:'forest',quarry:'hills'}[t.building as 'farm'|'lumber_camp'|'quarry'];
        if(t.terrain!==expected||t.water&&t.water.kind!=='shore')throw Error(context+': misplaced industry '+hexKey(t));
        if(hexDistance(center,t)>=6)far++;
      }
      sumProducers+=far;
    }
    // Scale geography, not realised city counts. Broad lower bounds measure
    // distributed systems without requiring any seed to fill the city cap.
    expect(sumRivers/40).toBeGreaterThan(radius);
    expect(sumLakes/40).toBeGreaterThanOrEqual(radius/15);
    expect(sumBranches).toBeGreaterThan(0);
    expect(sumProducers/40).toBeGreaterThan(radius/4);
  },60000);

  it('replays seeded worlds, changes geography between seeds and round-trips stored old/new maps',()=>{
    for(const geography of ['waterways','regional-v1'] as const){
      const a=new GameSimulation(42,30,{geography,coastal:true}),b=new GameSimulation(42,30,{geography,coastal:true});
      expect(a.snapshot()).toEqual(b.snapshot());
      expect(GameSimulation.fromSnapshot(a.snapshot()).snapshot()).toEqual(a.snapshot());
    }
    const a=generateWorld(42,30,{geography:'regional-v1'}),b=generateWorld(77,30,{geography:'regional-v1'});
    expect([...a.tiles].filter(([k,t])=>t.terrain!==b.tiles.get(k)?.terrain).length).toBeGreaterThan(300);
    expect([...a.tiles].filter(([k,t])=>t.water?.kind!==b.tiles.get(k)?.water?.kind).length).toBeGreaterThan(100);
  });

  it('can physically found an observed settlement when the existing economy gates are satisfied',()=>{
    // QA sets the founding preconditions; the actual party, traversal,
    // reservation and three-ring reveal remain authoritative.
    for(const geography of ['regional-v1','regional-v2'] as const)for(const seed of [1,42,77,4294967295]){
      const s=new GameSimulation(seed,15,{geography}),capital=s.state.cities[0];
      capital.population=65;capital.housingCapacity=100;capital.wealth=300;
      capital.foodDeliveredThisMonth=30;capital.foodResilienceMonths=5;capital.settlerProgress=100;
      s.state.populationLedger.initial=65;
      s.step(12);
      expect(s.state.expeditions.some(p=>p.kind==='settler')).toBe(true);
      for(let i=0;i<1800&&s.state.cities.length===1;i++)s.step(.1);
      expect(s.state.cities).toHaveLength(2);
      const site=s.state.cities[1].center;
      expect(nearFreshwater(s.state.tiles,site)).toBe(true);
      expect(hexDistance(center,site)).toBeGreaterThanOrEqual(SIM_CONFIG.SETTLEMENT_MIN_SPACING);
      expect([...hexDisk(site,3)].filter(t=>s.getTile(t)).every(t=>s.isDiscovered(t))).toBe(true);
    }
  },30000);

  it('makes an actual first delivery with starting money, no bridge, no knowledge cheats',()=>{
    for(const geography of ['regional-v1','regional-v2'] as const)for(const {radius} of MAP_SIZES){
      const s=new GameSimulation(42,radius,{geography});
      const path=[center,{q:-1,r:0},{q:-2,r:1},starter[0]],quote=s.previewRoadRoute(path,'trail');
      expect(quote.ok).toBe(true);expect(s.buildRoadRoute(path,'trail',quote.cost).ok).toBe(true);
      const unit=s.buyVehicle('donkey',starter[0]);
      expect(unit.ok).toBe(true);
      expect(s.assignOrder(unit.vehicle!.id,{origin:starter[0],destination:center,cargo:'food',repeat:false}).ok).toBe(true);
      for(let i=0;i<3600&&s.state.metrics.totalDeliveries===0;i++)s.step(.1);
      expect(s.state.metrics.totalUnitsDelivered.food).toBeGreaterThan(0);
      expect(s.state.metrics.totalRevenue).toBeGreaterThan(0);
      expect(s.state.playerMoney).toBeGreaterThan(0);
    }
  },30000);
});

describe('regional-v2 continental sea geography',()=>{
  for(const [index,{radius,label}] of MAP_SIZES.entries())it(`generates ${index+2} distinct continents with sea passages on ${label}`,()=>{
    for(const seed of seeds){
      const context=`seed ${seed} radius ${radius}`,s=new GameSimulation(seed,radius,{geography:'regional-v2'}),tiles=s.state.tiles;
      expect(tiles.size,context).toBe(mapTileCount(radius));
      expect(s.state.cities,context).toHaveLength(1);
      expect(Object.keys(s.state.discovered),context).toHaveLength(91);
      const tileAt=(c:{q:number;r:number})=>tiles.get(hexKey(c));
      const ocean=(t:HexTile)=>t.water?.kind==='sea';
      const components=(wanted:boolean)=>{
        const seen=new Map<string,number>(),groups:HexTile[][]=[];
        for(const t of tiles.values()){
          const k=hexKey(t);if(ocean(t)!==wanted||seen.has(k))continue;
          const body=[t],id=groups.length;seen.set(k,id);
          for(let i=0;i<body.length;i++)for(let d=0;d<6;d++){
            const n=tileAt(hexNeighbor(body[i],d));
            if(n&&ocean(n)===wanted&&!seen.has(hexKey(n))){seen.set(hexKey(n),id);body.push(n);}
          }
          groups.push(body);
        }
        return {seen,groups};
      };
      const land=components(false),sea=components(true);
      const wood=[...tiles.values()].filter(t=>t.building==='lumber_camp');
      expect(wood.length,context+' multiple wood sources').toBeGreaterThan(1);
      expect(wood.every(t=>t.terrain==='forest'&&(!t.water||t.water.kind==='shore')&&t.productionRate.wood!>0),context).toBe(true);
      expect(wood.some(t=>hexDistance(center,t)>5),context+' dispersed wood').toBe(true);
      expect(land.groups,context).toHaveLength(index+2);
      expect(sea.groups,context).toHaveLength(1);
      expect([...tiles.values()].filter(t=>hexDistance(center,t)===radius).every(ocean),context).toBe(true);
      expect(land.groups.every(g=>g.length>35&&g.some(t=>t.water?.kind==='lake'||t.water?.kind==='river')),context).toBe(true);
      let two=false,three=false;
      for(const t of tiles.values()){
        if(ocean(t))continue;
        const id=land.seen.get(hexKey(t));
        for(let d=0;d<6;d++){
          let n=tileAt(hexNeighbor(t,d));
          if(!n||!ocean(n))continue;
          // All foreign land must be at least three hex steps away,
          // including bends / diagonals across the channels.
          for(const c of hexDisk(t,2)){
            const other=land.seen.get(hexKey(c));
            if(other!==undefined&&other!==id)throw Error(context+': channel narrower than two sea tiles');
          }
          let width=0;
          while(n&&ocean(n)&&width<4){width++;n=tileAt(hexNeighbor(n,d));}
          if(n&&!ocean(n)&&land.seen.get(hexKey(n))!==id){two||=width===2;three||=width===3;}
        }
      }
      expect(two,context+' two-hex passage').toBe(true);
      expect(three,context+' three-hex passage').toBe(true);
      checkWater(tiles,context);
      expect(nearFreshwater(tiles,center),context).toBe(true);
      const routes=expeditionRoutes(tiles,center,s.isDiscovered);
      for(const p of starter){
        expect(land.seen.get(hexKey(p)),context).toBe(land.seen.get(hexKey(center)));
        const route=routes.get(hexKey(p));expect(route,context).toBeDefined();
        expect(s.previewRoadRoute(route!.path,'trail').ok,context).toBe(true);
      }
      const first={q:0,r:5},route=routes.get(hexKey(first));
      expect(s.getKnownTile(first)?.terrain,context).toBe('plains');
      expect(route,context).toBeDefined();
      expect(2*route!.cost,context).toBeLessThanOrEqual(SIM_CONFIG.ADVENTURER_ENDURANCE);
      expect([...hexDisk(first,2)].some(c=>{const w=s.getKnownTile(c)?.water;return w?.freshwater&&w.kind!=='shore';}),context).toBe(true);
    }
  },60000);

  it('creates a second woodland source on exceptionally sparse small maps',()=>{
    for(const seed of [154,348,364,397,408]){
      const {tiles}=generateWorld(seed,15,{geography:'regional-v2'});
      const camps=[...tiles.values()].filter(t=>t.building==='lumber_camp');
      expect(camps.length,`seed ${seed}`).toBeGreaterThanOrEqual(2);
      expect(camps.every(t=>t.terrain==='forest'&&(!t.water||t.water.kind==='shore'))).toBe(true);
    }
  });

  it('replays a continental seed, ignores the old optional coast flag and preserves saved world data',()=>{
    const a=new GameSimulation(42,30,{geography:'regional-v2'}),b=new GameSimulation(42,30,{geography:'regional-v2',coastal:true});
    const replay=new GameSimulation(42,30,{geography:'regional-v2'});
    expect(a.snapshot()).toEqual(replay.snapshot());
    // The option is retained in save metadata, but has no effect on the map.
    expect(a.state).toEqual(b.state);
    expect(GameSimulation.fromSnapshot(a.snapshot()).snapshot()).toEqual(a.snapshot());
    const c=generateWorld(77,30,{geography:'regional-v2'});
    expect([...a.state.tiles].filter(([k,t])=>(t.water?.kind==='sea')!==(c.tiles.get(k)?.water?.kind==='sea')).length).toBeGreaterThan(100);
  });
});
