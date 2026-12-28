import { describe, expect, it } from 'vitest';
import { emptyCargoStock, GameSimulation, hexKey, hexNeighbor, mountainTopology, isRoadMaskAllowed, type HexTile, type RoadSurface } from '@civtransport/sim';
import { resolveTilePlan, riverPortMask, samplePolyline, splitPolyline, TileSystem } from '../src/renderer/tileSystem.js';
import { hexEdgeMidpoint, hexToWorld } from '../src/renderer/geometry.js';

function tile(q=0,r=0,terrain:HexTile['terrain']='plains',mask=0,surface:RoadSurface='none'):HexTile {
  return {q,r,terrain,elevation:terrain==='river'?0:terrain==='mountain'?3:1,roadMask:mask,roadSurface:surface,
    roadOwner:'player',building:'none',cityId:null,stockpile:emptyCargoStock(),productionRate:{},decorSeed:12};
}
const map=(...t:HexTile[])=>new Map(t.map(t=>[hexKey(t),t]));
const close=(a:{x:number;y:number},b:{x:number;y:number})=>{
  expect(a.x).toBeCloseTo(b.x,2);expect(a.y).toBeCloseTo(b.y,2);
};
function checkEndpoints(t:HexTile,plan:ReturnType<typeof resolveTilePlan>){
  for(let d=0;d<6;d++){
    if(!(t.roadMask&(1<<d)))continue;
    const arm=plan.arms[d];
    expect(arm).toBeDefined();
    close(arm![0],plan.hub);
    close(arm![arm!.length-1],hexEdgeMidpoint(0,0,d));
  }
}

describe('native 00b tile catalog resolver',()=>{
  it('renders every plains mask, all 3 variants and all 3 grades; grade upgrades keep the base',()=>{
    for(let q=0;q<3;q++)for(let mask=0;mask<64;mask++){
      const t=tile(q,0,'plains',mask,mask?'trail':'none');
      const m=map(t), base=resolveTilePlan(t,m).template?.id;
      expect(base).toBeTruthy();
      for(const grade of ['trail','dirt','cobble'] as const){
        t.roadSurface=mask?grade:'none';
        const plan=resolveTilePlan(t,m);
        expect(plan.template?.id).toBe(base);
        checkEndpoints(t,plan);
        expect(plan.roadOverlays.length).toBe(mask? (Object.keys(plan.arms).length===2?1:Object.keys(plan.arms).length):0);
      }
    }
  });
  it('has every two-port river orientation and composable bridges, preserving actual neighbour ports',()=>{
    for(let a=0;a<6;a++)for(let b=a+1;b<6;b++){
      const t=tile(0,0,'river');
      const A=hexNeighbor(t,a),B=hexNeighbor(t,b);
      const m=map(t,tile(A.q,A.r,'river'),tile(B.q,B.r,'river'));
      const ports=riverPortMask(t,m);
      expect(ports).toBe((1<<a)|(1<<b));
      for(let mask=0;mask<64;mask++){
        t.roadMask=mask;t.roadSurface=mask?'bridge':'none';
        const plan=resolveTilePlan(t,m);
        expect([...(plan.template?.riverEdges ?? [])].sort((a,b)=>a-b)).toEqual([a,b]);
        checkEndpoints(t,plan);
        expect(plan.roadOverlays.length>0).toBe(mask>0);
      }
    }
  });
  it('retains authored mountain roads and draws all other legal passes with shared winding geometry',()=>{
    for(let q=-6;q<6;q++){
      const t=tile(q,0,'mountain');
      const m=map(t);const tmpl=resolveTilePlan(t,m).template!;
      expect(tmpl.id).toBe(mountainTopology(t)?.id);
      expect(tmpl.access).toEqual(mountainTopology(t)?.access);
      expect(tmpl.routes.map(r=>r.edges)).toEqual(mountainTopology(t)?.pairs);
      const allowed=new Set(tmpl.routes.map(r=>r.edges.reduce((mask,d)=>mask|(1<<d),0)));
      for(let mask=1;mask<64;mask++){
        t.roadMask=mask;t.roadSurface='trail';
        const plan=resolveTilePlan(t,m);
        const single=tmpl.arms.some(a=>mask===(1<<a.edge));
        expect(!!plan.template).toBe(isRoadMaskAllowed(t,mask));
        if(plan.template)expect(!!plan.proceduralRoad).toBe(!single&&!allowed.has(mask));
        expect(!!plan.template).toBe(isRoadMaskAllowed(t,mask));
        if(plan.template){checkEndpoints(t,plan);t.roadSurface='cobble';expect(resolveTilePlan(t,m).template?.id).toBe(tmpl.id);}
        else expect(plan.fallbackReason).toBe('mountain-mask');
      }
    }
  });
  it('supports every forest, hills and marsh variant, mask and applicable road grade',()=>{
    for(const terrain of ['forest','hills','marsh'] as const){
      const variants=new Set<string>();
      for(let q=0;q<3;q++)for(let mask=0;mask<64;mask++){
        const t=tile(q,0,terrain,mask,mask?'trail':'none'),m=map(t);
        const base=resolveTilePlan(t,m).template!.id;variants.add(base);
        for(const grade of ['trail','dirt','cobble'] as const){
          t.roadSurface=mask?grade:'none';
          const plan=resolveTilePlan(t,m);
          if(mask&&terrain==='marsh'&&grade==='dirt'){expect(plan.fallbackReason).toBe('surface');continue;}
          expect(plan.template?.id).toBe(base);
          checkEndpoints(t,plan);
          expect(plan.roadOverlays.length>0).toBe(mask>0);
        }
      }
      expect(variants.size).toBe(3);
    }
  });
  it('uses an explicit legacy plan for unusual multiport rivers',()=>{
    const t=tile(0,0,'river');
    const neighbors=[0,1,2].map(d=>{const n=hexNeighbor(t,d);return tile(n.q,n.r,'river');});
    expect(resolveTilePlan(t,map(t,...neighbors)).fallbackReason).toBe('river-ports');
  });
  it('splits by arclength, not frame index',()=>{
    const [a,b]=splitPolyline([{x:0,y:0},{x:1,y:0},{x:10,y:0}]);
    close(a[0],{x:5,y:0});close(b[0],{x:5,y:0});
    close(samplePolyline(a,.5),{x:2.5,y:0});close(samplePolyline(b,.5),{x:7.5,y:0});
  });
  it('keeps two atlas tiles and mixed legacy tiles continuous at elevation joins',()=>{
    const ts=new TileSystem(false);
    // No DOM is needed for geometry; the test checks the same ready plans used
    // when the browser has successfully decoded both atlases.
    ts.stats.assetState='ready';
    const a=tile(0,0,'mountain',(1<<3)|(1<<0),'trail'),b=tile(1,0,'plains',(1<<3)|(1<<0),'dirt');
    const m=map(a,b);
    const join=ts.edgeJoin(a,b,0);
    close(ts.sample(a,b,0,.5,m),join);
    close(ts.sample(b,a,3,.5,m),join);
    close(ts.sample(a,b,0,0,m),ts.hub(a,m));
    close(ts.sample(a,b,0,1,m),ts.hub(b,m));
    const path=ts.edgePath(a,b,0,m);
    close(path[0],ts.hub(a,m));close(path[path.length-1],ts.hub(b,m));
    expect(path.some(p=>Math.hypot(p.x-join.x,p.y-join.y)<.0001)).toBe(true);
    // The cache must invalidate after road replacement, and legacy hub curves
    // still use the identical seam.
    b.terrain='river';const mixed=ts.edgePath(a,b,0,m);
    close(mixed[mixed.length-1],hexToWorld(b.q,b.r,b.elevation));
    close(ts.sample(a,b,0,.5,m),join);
  });
  it('covers the existing default 721-tile map with correct river orientation and preserves sim state',()=>{
    const sim=new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});
    const ts=new TileSystem(false);ts.stats.assetState='ready';
    let atlas=0,riverAtlas=0,riverLegacy=0;const initial=JSON.stringify([...sim.state.tiles]);
    for(const t of sim.state.tiles.values()){
      const plan=ts.plan(t,sim.state.tiles);
      if(plan.template)atlas++;
      if(t.terrain==='river'){if(plan.template)riverAtlas++;else riverLegacy++;}
    }
    expect(sim.state.tiles.size).toBe(721);expect(atlas).toBe(721);
    expect(riverAtlas).toBeGreaterThan(25);expect(riverLegacy).toBeLessThan(8);
    expect(JSON.stringify([...sim.state.tiles])).toBe(initial);
  });
});
