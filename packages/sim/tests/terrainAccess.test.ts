import { describe, expect, it } from 'vitest';
import { GameSimulation, MOUNTAIN_TOPOLOGY, FIXED_PLACEMENTS, canAddRoadEdge, findRoadRoute, hexKey, hexNeighbor,
  isRoadMaskAllowed, mountainTopology, oppositeDir } from '../src/index.js';

describe('terrain access is a simulation rule, not an artwork hint',()=>{
  it('allows every entry and exit while retaining the six stable art variants',()=>{
    for(let q=-6;q<6;q++){
      const tile={q,r:0,terrain:'mountain' as const,roadMask:0};
      const topology=mountainTopology(tile)!;
      const masks=new Set<number>(Array.from({length:64},(_,m)=>m).filter(m=>m.toString(2).replaceAll("0","").length<=2));
      for(let mask=0;mask<64;mask++){
        expect(isRoadMaskAllowed(tile,mask)).toBe(masks.has(mask));
        for(let direction=0;direction<6;direction++)
          expect(canAddRoadEdge({...tile,roadMask:mask},direction)).toBe(masks.has(mask|(1<<direction)));
      }
    }
    expect(MOUNTAIN_TOPOLOGY).toHaveLength(6);
    expect(mountainTopology({q:4,r:-2,terrain:'mountain'})?.id).toBe('mountain_horn');
  });

  it('allows previously blocked approaches and rejects a third port without charging money',()=>{
    const sim=new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});
    sim.state.playerMoney=10000;
    const mountain=sim.getTile({q:4,r:-2})!;
    const west=hexNeighbor(mountain,3),east=hexNeighbor(mountain,0),north=hexNeighbor(mountain,2),se=hexNeighbor(mountain,5);
    const initial=sim.state.playerMoney;
    expect(sim.canBuildRoadSegment(north,mountain,'trail').ok).toBe(true);
    expect(sim.getRoadSegmentCost(north,mountain,'trail')).toBeGreaterThan(0);
    expect(sim.state.playerMoney).toBe(initial);
    expect(mountain.roadMask).toBe(0);
    expect(sim.connectHexes(west,mountain,false,'trail').ok).toBe(true);
    expect(sim.connectHexes(mountain,east,false,'trail').ok).toBe(true);
    expect(mountain.roadMask).toBe((1<<3)|(1<<0));
    const money=sim.state.playerMoney;
    const before=sim.getTile(se)!.roadMask;
    expect(sim.canBuildRoadSegment(mountain,se).ok).toBe(false);
    expect(sim.connectHexes(mountain,se).ok).toBe(false);
    expect(sim.connectHexes(se,mountain,true).ok).toBe(false);
    expect(sim.state.playerMoney).toBe(money);
    expect(sim.getTile(se)!.roadMask).toBe(before);
    expect(sim.previewRoute(west,east,'donkey')).not.toBeNull();
    expect(sim.previewRoute(west,east,'horse_cart')).toBeNull();
    sim.state.metrics.totalUnitsDelivered.wood=100; // prior terminal deliveries for research fixture
    expect(sim.researchPlayerTech('pack_saddles').ok).toBe(true);
    sim.state.playerTechsUnlocked.push('timber_bridges','surveying','warehousing');
    expect(sim.researchPlayerTech('cobblestone_roads').ok).toBe(true);
    expect(sim.upgradeRoadToCobble(mountain).ok).toBe(true);
    expect(mountain.roadMask).toBe(9);
    expect(sim.connectHexes(west,mountain,false,'dirt')).toEqual({ok:true,cost:0});
  });

  it('builds a winding pass across adjacent mountains of different art variants',()=>{
    const s=new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});
    s.state.playerMoney=10000;
    const path=[{q:3,r:-2},{q:4,r:-2},{q:4,r:-3},{q:5,r:-4}];
    expect(path.slice(1).every(c=>s.getTile(c)?.terrain==='mountain')).toBe(true);
    const quote=s.previewRoadRoute(path,'trail');
    expect(quote.ok).toBe(true);
    expect(s.buildRoadRoute(path,'trail',quote.cost).ok).toBe(true);
    expect(s.previewRoute(path[0],path.at(-1)!,'donkey')).not.toBeNull();
  });

  it('retains possible routes to starter industries across sampled seeds and all fixed resources on seed 42',()=>{
    // Potential road reachability is direction-aware: entering a pass through
    // one edge does not permit exiting along an unrelated access edge.
    for(const seed of [1,2,3,4,5,21,42,99,12345]){
      const sim=new GameSimulation(seed,undefined,{discovery:'all',geography:'legacy'}),todo=[{q:0,r:0,enter:-1}];
      const seen=new Set<string>(),reached=new Set<string>();
      for(let i=0;i<todo.length;i++){
        const p=todo[i],key=hexKey(p)+':'+p.enter;
        if(seen.has(key))continue;
        seen.add(key);reached.add(hexKey(p));
        const t=sim.getTile(p)!;
        for(let d=0;d<6;d++){
          if(d===p.enter)continue;
          const mask=t.roadMask|(1<<d)|(p.enter>=0?1<<p.enter:0);
          if(!isRoadMaskAllowed(t,mask))continue;
          const n=sim.getTile(hexNeighbor(t,d)),opp=oppositeDir(d);
          if(n&&canAddRoadEdge(n,opp))todo.push({q:n.q,r:n.r,enter:opp});
        }
      }
      for(const c of [{q:-3,r:1},{q:-1,r:-3},{q:3,r:-2}])expect(reached.has(hexKey(c)),`seed ${seed}`).toBe(true);
      if(seed===42)for(const p of FIXED_PLACEMENTS.filter(p=>['farm','lumber_camp','quarry'].includes(p.building)))
        expect(reached.has(hexKey(p.coord)),hexKey(p.coord)).toBe(true);
    }
  });

  it('cannot route through a malformed multi-port mountain mask',()=>{
    const sim=new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});
    const mountain=sim.getTile({q:4,r:-2})!;
    const A=sim.getTile(hexNeighbor(mountain,3))!,B=sim.getTile(hexNeighbor(mountain,0))!;
    // Isolate the three tiles so there is no alternate route.
    const tileMap=new Map([A,mountain,B].map(t=>[hexKey(t),t]));
    A.roadMask=1<<0;B.roadMask=1<<3;mountain.roadMask=9;
    A.roadSurface=B.roadSurface=mountain.roadSurface='trail';
    expect(findRoadRoute(tileMap,A,B,'donkey',[])).not.toBeNull();
    mountain.roadMask|=1<<5;
    expect(findRoadRoute(tileMap,A,B,'donkey',[])).toBeNull();
    expect(findRoadRoute(tileMap,A,mountain,'donkey',[])).toBeNull();
    expect(sim.upgradeRoadToCobble(mountain).ok).toBe(false);
    mountain.roadMask=1<<2;
    expect(findRoadRoute(tileMap,mountain,mountain,'donkey',[])).not.toBeNull();
  });
});
