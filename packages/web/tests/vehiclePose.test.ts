import { describe, expect, it } from 'vitest';
import { emptyCargoStock, GameSimulation, directionBetween, hexKey, hexNeighbor, oppositeDir, type HexTile } from '@civtransport/sim';
import { TileSystem } from '../src/renderer/tileSystem.js';
import { hexEdgeMidpoint, type Point2D } from '../src/renderer/geometry.js';
import { pickVehicleInWorld, type VehiclePickCandidate } from '../src/renderer/vehiclePicking.js';
import { transportHitBounds } from '../src/renderer/transportArt.js';

const modes=[true,false];
const system=(native:boolean)=>{const ts=new TileSystem(false);if(native)ts.stats.assetState='ready';return ts;};
const tile=(q:number,r:number,elevation:number,roadMask:number):HexTile=>({
  q,r,elevation,roadMask,terrain:'hills',roadSurface:'trail',roadOwner:'player',
  building:'none',cityId:null,stockpile:emptyCargoStock(),productionRate:{},decorSeed:42,
});
const distance=(a:Point2D,b:Point2D)=>Math.hypot(a.x-b.x,a.y-b.y);

function setup(){
  const s=new GameSimulation(42,undefined,{discovery:'all',geography:'legacy'});
  s.state.playerMoney=100000;
  const route=[[0,0],[1,0],[2,-1],[3,-2],[4,-2],[5,-2],[5,-1],[6,-1],[7,-1],[8,-1]].map(([q,r])=>({q,r}));
  for(let i=1;i<route.length;i++)expect(s.connectHexes(route[i-1],route[i]).ok).toBe(true);
  expect(s.buildStation({q:8,r:-1}).ok).toBe(true);
  const v=s.buyVehicle('donkey',{q:3,r:-2}).vehicle!;
  expect(s.assignOrder(v.id,{origin:{q:3,r:-2},destination:{q:8,r:-1},cargo:'stone',repeat:false}).ok).toBe(true);
  return {s,v};
}
describe('Prompt 03 road-following vehicle pose',()=>{
  for(const native of modes){
    const mode=native?'native':'fallback';
    it(`${mode}: actual pose matches shared road positions and reverses correctly across elevation seams`,()=>{
      const ts=system(native);
      for(let d=0;d<6;d++){
        const a=tile(1,2,1,1<<d),n=hexNeighbor(a,d),b=tile(n.q,n.r,3,1<<oppositeDir(d));
        const m=new Map([[hexKey(a),a],[hexKey(b),b]]);
        for(let i=0;i<=100;i++){
          const t=i/100,p=ts.samplePose(a,b,d,t,m,4);
          expect(p.position).toEqual(ts.sample(a,b,d,t,m));
          expect(distance(p.position,ts.samplePose(b,a,oppositeDir(d),1-t,m,d).position)).toBeLessThan(1e-8);
          expect(p.facing).toBeGreaterThanOrEqual(0);expect(p.facing).toBeLessThan(6);
        }
        for(const t of [.49,.5,.51]){
          const p=ts.samplePose(a,b,d,t,m,4),reverse=ts.samplePose(b,a,oppositeDir(d),1-t,m,d);
          expect(p.facing).toBe(d);expect(reverse.facing).toBe(oppositeDir(d));
        }
        const stopped=ts.samplePose(a,null,d,0,m,4);
        expect(stopped).toEqual({position:ts.hub(a,m),facing:4});
      }
    });
    it(`${mode}: facing tracks curved road rather than just logical edge direction`,()=>{
      const ts=system(native),a=tile(1,2,2,33),b=tile(2,2,2,8);
      const m=new Map([[hexKey(a),a],[hexKey(b),b]]);
      const facings=new Set<number>();
      for(let i=1;i<45;i++){
        const t=i/100,p=ts.samplePose(a,b,0,t,m,0);
        const from=ts.sample(a,b,0,t-.004,m),to=ts.sample(a,b,0,t+.004,m);
        const e=hexEdgeMidpoint(0,0,p.facing);
        const cosine=((to.x-from.x)*e.x+(to.y-from.y)*e.y)/(distance(from,to)*Math.hypot(e.x,e.y));
        // A discrete direction must point along (not against) its local curve.
        expect(cosine).toBeGreaterThan(.5);
        facings.add(p.facing);
      }
      expect(facings.size).toBeGreaterThan(1);
    });
  }

  it('real loaded mountain traversal is continuous across hubs and grades; sampling does not mutate simulation or depend on display cadence',()=>{
    const fast=setup(),slow=setup(),ts=system(true);
    let previous:Point2D|undefined,maxStep=0,grade=false,mountain=false;
    for(let i=0;i<2400&&fast.v.tripsCompleted===0;i++){
      fast.s.step(.025);
      const v=fast.v,a=fast.s.getTile(v.pos)!,b=v.nextPos?fast.s.getTile(v.nextPos)!:null;
      const before=JSON.stringify(v);
      const pose=ts.samplePose(a,b,b?directionBetween(a,b):v.facingDir,v.edgeProgress,fast.s.state.tiles,v.facingDir);
      if(previous)maxStep=Math.max(maxStep,distance(pose.position,previous));
      previous=pose.position;
      grade ||= !!b&&a.elevation!==b.elevation&&v.cargoAmount>0;
      mountain ||= a.terrain==='mountain'&&v.cargoAmount>0;
      expect(JSON.stringify(v)).toBe(before);
      // Different update batch size and no calls to the renderer.
      if(i%4===3){
        slow.s.step(.1);
        expect(slow.v).toEqual(v);
        expect(slow.s.state.metrics).toEqual(fast.s.state.metrics);
      }
    }
    expect(grade&&mountain).toBe(true);
    expect(fast.v.tripsCompleted).toBe(1);
    expect(maxStep).toBeLessThan(2);
  });
});

describe('independent CSS-pixel selection targets',()=>{
  const candidate:VehiclePickCandidate={id:'donkey',position:{x:50,y:70},bounds:transportHitBounds('donkey')};
  const centreY=70+(candidate.bounds.bottom-candidate.bounds.top)/2;
  it('mouse gets original padding and touch gets 32 CSS px minimum at all representative zooms',()=>{
    for(const zoom of [.45,.62,1.3,3.2,4]){
      const point=(px:number)=>({x:50+px/zoom,y:centreY});
      expect(pickVehicleInWorld(point(3),[candidate],zoom)).toBe('donkey');
      expect(pickVehicleInWorld(point(15),[candidate],zoom,true)).toBe('donkey');
      // At close zoom the natural sprite+padding already exceeds 32 px.
      const outside=Math.max(16,candidate.bounds.halfW*zoom+4)+.1;
      expect(pickVehicleInWorld(point(outside),[candidate],zoom,true)).toBeNull();
    }
    expect(pickVehicleInWorld({x:50+15/.62,y:centreY},[candidate],.62)).toBeNull();
    expect(transportHitBounds('donkey')).toEqual({halfW:6,top:7.5,bottom:1.5});
  });
  it('prefers actual bounds over padded overlap, then closest centre; no hit outside target',()=>{
    const near={...candidate,id:'second',position:{x:64,y:70}};
    expect(pickVehicleInWorld({x:63,y:centreY},[candidate,near],.62,true)).toBe('second');
    expect(pickVehicleInWorld({x:56.5,y:centreY},[candidate,near],.62,true)).toBe('donkey');
    expect(pickVehicleInWorld({x:100,y:100},[candidate,near],.62,true)).toBeNull();
  });
});
