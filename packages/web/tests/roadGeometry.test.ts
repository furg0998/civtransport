import { describe, expect, it } from 'vitest';
import {
  emptyCargoStock, GameSimulation, hexKey, hexNeighbor, listEdges, mountainTopology, oppositeDir,
  directionBetween, type HexTile, type RoadSurface,
} from '@civtransport/sim';
import { TileSystem } from '../src/renderer/tileSystem.js';
import { type Point2D } from '../src/renderer/geometry.js';
import { drawHexRoads } from '../src/renderer/terrainArt.js';

const makeTile=(q:number,r:number,terrain:HexTile['terrain'],roadMask:number,elevation=1,roadSurface:RoadSurface='trail'):HexTile=>({
  q,r,terrain,roadMask,elevation,roadSurface,roadOwner:'player',cityId:null,building:'none',
  stockpile:emptyCargoStock(),productionRate:{},decorSeed:12,
});
const map=(...tiles:HexTile[])=>new Map(tiles.map(t=>[hexKey(t),t]));
const system=(native:boolean)=>{const ts=new TileSystem(false); if(native)ts.stats.assetState='ready';return ts;};
const distance=(a:Point2D,b:Point2D)=>Math.hypot(a.x-b.x,a.y-b.y);
const length=(ps:Point2D[])=>ps.slice(1).reduce((n,p,i)=>n+distance(p,ps[i]),0);
const deviation=(ps:Point2D[])=>{
  const a=ps[0],b=ps[ps.length-1],d=distance(a,b);
  return Math.max(...ps.map(p=>Math.abs((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x))/d));
};
function nearest(p:Point2D,ps:Point2D[]):number{
  return Math.min(...ps.slice(1).map((b,i)=>{
    const a=ps[i],dx=b.x-a.x,dy=b.y-a.y;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));
    return distance(p,{x:a.x+t*dx,y:a.y+t*dy});
  }));
}

describe('Prompt 01: shared per-hex geometry',()=>{
  for(const native of [true,false]){
    const mode=native?'native atlas':'vector fallback';
    it(`${mode}: every eligible two-port land mask forms one continuous path, and three/six ports share a hub`,()=>{
      const ts=system(native);
      for(const terrain of ['plains','forest','hills','marsh','mountain'] as const){
        for(let mask=1;mask<64;mask++){
          const ds=listEdges(mask);
          const t=makeTile(2,0,terrain,mask);
          const topology=mountainTopology(t);
          if(topology&&!topology.pairs.some(pair=>ds.length===2&&pair.every(d=>ds.includes(d)))&&!(ds.length===1&&topology.access.some(d=>d===ds[0])))continue;
          const m=map(t),paths=ts.roadPaths(t,m);
          expect(paths.length).toBe(ds.length===2?1:ds.length);
          if(ds.length===2){
            expect(paths[0][0]).toEqual(ts.edgePort(t,ds[0]));
            expect(paths[0].at(-1)).toEqual(ts.edgePort(t,ds[1]));
            expect(nearest(ts.hub(t,m),paths[0])).toBeLessThan(1e-8);
          }else for(const [i,d] of ds.entries()){
            expect(paths[i][0]).toEqual(ts.hub(t,m));
            expect(paths[i].at(-1)).toEqual(ts.edgePort(t,d));
          }
          expect(system(native).roadPaths({...t},m)).toEqual(paths);
        }
      }
    });
    it(`${mode}: exact reciprocal joins in all six directions across every elevation difference; reverse traversal uses the same path`,()=>{
      const ts=system(native);
      for(let d=0;d<6;d++)for(let elevation=0;elevation<=3;elevation++){
        const a=makeTile(-5,4,'plains',1<<d,1);
        const nb=hexNeighbor(a,d),b=makeTile(nb.q,nb.r,'forest',1<<oppositeDir(d),elevation);
        const m=map(a,b),join=ts.edgeJoin(a,b,d),p=ts.edgePath(a,b,d,m);
        expect(ts.edgeJoin(b,a,oppositeDir(d))).toEqual(join);
        expect(ts.sample(a,b,d,.5,m)).toEqual(join);
        expect(ts.sample(b,a,oppositeDir(d),.5,m)).toEqual(join);
        expect(ts.edgePath(b,a,oppositeDir(d),m).reverse()).toEqual(p);
        expect(ts.halfPath(a,b,d,m).at(-1)).toEqual(join);
        expect(ts.halfPath(b,a,oppositeDir(d),m).at(-1)).toEqual(join);
        if(elevation===1)expect(ts.edgePort(a,d)).toEqual(ts.edgePort(b,oppositeDir(d)));
        for(let i=0;i<=20;i++){
          const t=i/20,pos=ts.sample(a,b,d,t,m);
          expect(nearest(pos,p)).toBeLessThan(1e-8);
          expect(distance(pos,ts.sample(b,a,oppositeDir(d),1-t,m))).toBeLessThan(1e-8);
        }
      }
    });
  }

  it('native roads preserve the actual authored terrain-dependent profiles',()=>{
    const ts=system(true);
    const paths=['plains','forest','hills','mountain'].map(terrain=>{
      const t=makeTile(0,0,terrain as HexTile['terrain'],(1<<0)|(1<<3));
      const plan=ts.plan(t,map(t));
      expect(plan.template).not.toBeNull();
      expect(plan.roadOverlays).toHaveLength(1);
      return ts.roadPaths(t,map(t))[0];
    });
    const [plains,forest,hills,mountain]=paths.map(deviation);
    expect(plains).toBeLessThan(1);
    expect(forest).toBeGreaterThan(2);
    expect(hills).toBeGreaterThan(forest+2);
    expect(mountain).toBeGreaterThan(hills);
    expect(length(paths[3])).toBeGreaterThan(length(paths[0])*1.2);
  });

  it('fallback draw commands are the exact continuous geometry sampled by vehicles',()=>{
    const ts=system(false),t=makeTile(0,0,'hills',9),m=map(t);
    const paths=ts.roadPaths(t,m),drawn:Point2D[][]=[];let current:Point2D[]=[];
    const ctx={
      save(){},restore(){},setLineDash(){},beginPath(){current=[];},
      moveTo(x:number,y:number){current.push({x,y});},lineTo(x:number,y:number){current.push({x,y});},
      stroke(){drawn.push([...current]);},
    } as unknown as CanvasRenderingContext2D;
    drawHexRoads(ctx,t,paths);
    expect(drawn.length).toBeGreaterThan(1);
    for(const stroke of drawn)expect(stroke).toEqual(paths[0]);
    const p=paths[0],i=p.findIndex(x=>distance(x,ts.hub(t,m))<1e-9);
    const u={x:p[i].x-p[i-1].x,y:p[i].y-p[i-1].y},v={x:p[i+1].x-p[i].x,y:p[i+1].y-p[i].y};
    expect((u.x*v.x+u.y*v.y)/(Math.hypot(u.x,u.y)*Math.hypot(v.x,v.y))).toBeGreaterThan(.98);
  });

  it('invalidates a fallback plan when atlas loads and when a second edge changes the route',()=>{
    const ts=system(false),t=makeTile(0,0,'plains',1),m=map(t);
    const a=ts.plan(t,m);expect(a.template).toBeNull();expect(ts.plan(t,m)).toBe(a);
    ts.stats.assetState='ready';
    const b=ts.plan(t,m);expect(b.template).not.toBeNull();expect(b).not.toBe(a);
    t.roadMask|=8;
    const c=ts.plan(t,m);expect(c).not.toBe(b);expect(ts.roadPaths(t,m)).toHaveLength(1);
  });

  it('real simulated donkey follows each road through a mountain pass, including hub and elevation transitions and delivery',()=>{
    const sim=new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'}),ts=system(true),m=sim.state.tiles;
    sim.state.playerMoney=100000;
    const route=[[0,0],[1,0],[2,-1],[3,-2],[4,-2],[5,-2],[5,-1],[6,-1],[7,-1],[8,-1]].map(([q,r])=>({q,r}));
    for(let i=1;i<route.length;i++)expect(sim.connectHexes(route[i-1],route[i]).ok).toBe(true);
    expect(sim.buildStation({q:8,r:-1}).ok).toBe(true);
    const bought=sim.buyVehicle('donkey',{q:3,r:-2});expect(bought.ok).toBe(true);
    const v=bought.vehicle!;
    expect(sim.assignOrder(v.id,{origin:{q:3,r:-2},destination:{q:8,r:-1},cargo:'stone',repeat:false}).ok).toBe(true);
    let mountain=false,grade=false,edges=new Set<string>(),prior:Point2D|null=null,previousEdge='';
    for(let i=0;i<3000&&v.tripsCompleted===0;i++){
      sim.step(.05);
      const a=sim.getTile(v.pos)!;
      if(!v.nextPos){prior=null;continue;}
      const b=sim.getTile(v.nextPos)!,d=directionBetween(a,b),key=hexKey(a)+'>'+hexKey(b);
      const path=ts.edgePath(a,b,d,m),pos=ts.sample(a,b,d,v.edgeProgress,m);
      expect(nearest(pos,path)).toBeLessThan(1e-7);
      if(prior&&key!==previousEdge)expect(distance(pos,prior)).toBeLessThan(5);
      prior=pos;previousEdge=key;edges.add(key);
      mountain ||= a.terrain==='mountain';grade ||= a.elevation!==b.elevation;
      expect(distance(ts.sample(a,b,d,0,m),ts.hub(a,m))).toBeLessThan(1e-8);
      expect(distance(ts.sample(a,b,d,1,m),ts.hub(b,m))).toBeLessThan(1e-8);
    }
    expect(mountain&&grade).toBe(true);expect(edges.size).toBeGreaterThan(3);
    expect(v.tripsCompleted).toBe(1);
    expect(sim.getTile({q:8,r:-1})!.stockpile.stone).toBeGreaterThan(0);
  });
});
