/** Production-renderer evidence using a real Canvas2D implementation in Node.
 * Run npm run build first; then CANVAS_MODULE=/path/to/@napi-rs/canvas
 * node artwork/00b/canvas_smoke_stage03.mjs
 * With @napi-rs/canvas installed in the workspace, CANVAS_MODULE is optional.
 * No gameplay state is forged beyond choosing a funded seed-42 test fixture.
 * This is renderer evidence, not a browser DOM or target-device benchmark.
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const require=createRequire(import.meta.url);
const {createCanvas,Image}=require(process.env.CANVAS_MODULE || '@napi-rs/canvas');
const OUT=resolve(process.env.CIV_STAGE03_OUT || 'docs/evidence/stage-03');
const dir=resolve('packages/web/src/renderer');
const bundle=resolve(dir,'.stage03-renderer-evidence.mjs');
const W=1440,H=900;
const makeCanvas=(w,h)=>{
  const c=createCanvas(w,h);
  c.getBoundingClientRect=()=>({width:c.width,height:c.height,left:0,top:0});
  return c;
};
globalThis.window={devicePixelRatio:1,location:{search:''}};
globalThis.document={createElement:(tag)=>{assert.equal(tag,'canvas');return makeCanvas(1,1);}};
globalThis.Image=class FileImage extends Image{
  set src(value){super.src=readFileSync(fileURLToPath(value));}
};

async function waitForArt(r){
  for(let i=0;i<100;i++){
    if(r.tileArt.ready&&r.transportArt.ready&&r.buildingArt.ready)return;
    await new Promise(resolve=>setTimeout(resolve,30));
  }
  throw Error('Native terrain/transport/building art did not load');
}
function bbox(canvas){
  const {width:w,height:h}=canvas,raw=canvas.getContext('2d').getImageData(0,0,w,h).data;
  let left=w,right=-1,top=h,bottom=-1,count=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(raw[(y*w+x)*4+3]){
    count++;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  return {left,top,right,bottom,width:right-left+1,height:bottom-top+1,inkPixels:count};
}
const overlay={hoveredHex:null,selectedHex:null,selectedVehicleId:null,roadDraft:null,
  roadBlockedReason:null,routePreview:null,orderOriginHex:null,orderMode:'none'};
try {
  await mkdir(OUT,{recursive:true});
  // Bundle source adjacent to renderer so its unchanged relative file URLs
  // resolve to the actual production atlases, not substitute assets.
  await build({stdin:{contents:`
    export { WorldCanvasRenderer } from './canvasRenderer.ts';
    export { transportHitBounds } from './transportArt.ts';
    export { GameSimulation, directionBetween } from '@civtransport/sim';
  `,resolveDir:dir,sourcefile:'stage03-evidence.ts',loader:'ts'},outfile:bundle,bundle:true,format:'esm',platform:'node'});
  const {WorldCanvasRenderer,GameSimulation,directionBetween,transportHitBounds}=await import(pathToFileURL(bundle));
  const s=new GameSimulation(42,undefined,{discovery:'all'});s.state.playerMoney=100000;
  const path=[[0,0],[1,0],[2,-1],[3,-2],[4,-2],[5,-2],[5,-1],[6,-1],[7,-1],[8,-1]].map(([q,r])=>({q,r}));
  const actions=path.slice(1).map((b,i)=>s.connectHexes(path[i],b));
  assert(actions.every(a=>a.ok),JSON.stringify(actions));
  assert(s.buildStation({q:8,r:-1}).ok);
  const v=s.buyVehicle('donkey',{q:3,r:-2}).vehicle;assert(v);
  assert(s.assignOrder(v.id,{origin:{q:3,r:-2},destination:{q:8,r:-1},cargo:'stone',repeat:false}).ok);
  const canvas=makeCanvas(W,H),r=new WorldCanvasRenderer(canvas,s);
  r.resize();await waitForArt(r);
  const mask=makeCanvas(W,H),maskCtx=mask.getContext('2d');
  // Mirror the exact production draw into a transparent canvas at the
  // identical transform. No silhouette estimate or scaled atlas cell.
  const draw=r.transportArt.draw.bind(r.transportArt);
  let last;
  r.transportArt.draw=(ctx,opts)=>{
    if(opts.kind==='donkey'){
      last=structuredClone(opts);
      maskCtx.resetTransform();maskCtx.clearRect(0,0,W,H);
      maskCtx.setTransform(ctx.getTransform());
      assert(draw(maskCtx,{...opts,selected:false}));
    }
    return draw(ctx,opts);
  };
  const position=()=>{
    const a=s.getTile(v.pos),b=v.nextPos?s.getTile(v.nextPos):null;
    return r.tileArt.sample(a,b,b?directionBetween(a,b):v.facingDir,v.edgeProgress,s.state.tiles);
  };
  const render=(camera)=>{
    r.camera=camera;r.render(s.state.elapsedSeconds,0,overlay);
    assert(r.stats.art.transportState==='ready');
    assert.equal(r.stats.art.pixelTransportersByKind.donkey,1);
    assert.deepEqual(r.vehicleScreenPositions.get(v.id),position());
    assert.deepEqual(last.position,position());
    return {position:last.position,direction:last.direction,phase:last.phase,loaded:last.loaded};
  };
  const save=async (name,crop=false)=>{
    // For the traversal sequence use the same fixed central crop of each
    // actual rendered frame. No changes to the depicted game content.
    const result=crop?makeCanvas(540,360):canvas;
    if(crop)result.getContext('2d').drawImage(canvas,(W-540)/2,(H-360)/2,540,360,0,0,540,360);
    await writeFile(resolve(OUT,name+'.jpg'),result.toBuffer('image/jpeg',83));
  };
  // Advance naturally to a loaded donkey on the actual winding mountain arm.
  let steps=0;
  while(!(v.pos.q===4&&v.pos.r===-2&&v.edgeProgress>=.24&&v.cargoAmount>0)&&steps++<2400)s.step(.025);
  assert(steps<2400);
  const p=position(),measurements=[];
  for(const [label,zoom] of [['close',3.2],['normal',1.3],['overview',.62]]){
    const pose=render({x:p.x,y:p.y,zoom}),bounds=bbox(mask);
    assert(bounds.inkPixels>0);
    const {x,y}=r.worldToScreen(p.x,p.y);
    const hit=transportHitBounds('donkey');
    const centerY=y+(hit.bottom-hit.top)*zoom/2;
    const touch=r.pickVehicleAtScreen(x+15,centerY,true);
    assert.equal(touch,v.id);
    assert.equal(r.pickVehicleAtScreen(x,centerY),v.id);
    measurements.push({label,zoom,bounds,anchor:{x,y},pose,touchSelection:touch});
    await save(label);
  }
  // Record a separate full real trip through the grade transition and
  // mountain curvature using the same fixture, without moving the vehicle by hand.
  const s2=new GameSimulation(42,undefined,{discovery:'all'});s2.state.playerMoney=100000;
  for(let i=1;i<path.length;i++)assert(s2.connectHexes(path[i-1],path[i]).ok);
  assert(s2.buildStation({q:8,r:-1}).ok);
  const v2=s2.buyVehicle('donkey',{q:3,r:-2}).vehicle;
  assert(s2.assignOrder(v2.id,{origin:{q:3,r:-2},destination:{q:8,r:-1},cargo:'stone',repeat:false}).ok);
  r.setSim(s2);
  const a=s2.getTile({q:3,r:-2}),b=s2.getTile({q:4,r:-2});
  const centre=r.tileArt.edgeJoin(a,b,0);
  r.camera={...centre,zoom:3.2};
  const trace=[],captures=[],thresholds=[
    {q:3,r:-2,t:.35,name:'grade-before'},
    {q:3,r:-2,t:.50,name:'grade-mid'},
    {q:3,r:-2,t:.65,name:'grade-after'},
    {q:4,r:-2,t:.25,name:'mountain-1'},
    {q:4,r:-2,t:.60,name:'mountain-2'},
  ];
  let maxStep=0,prev=null;
  for(let i=0;i<2400&&v2.tripsCompleted===0;i++){
    s2.step(.025);
    const a=s2.getTile(v2.pos),b=v2.nextPos?s2.getTile(v2.nextPos):null;
    const d=b?directionBetween(a,b):v2.facingDir;
    const p=r.tileArt.samplePose(a,b,d,v2.edgeProgress,s2.state.tiles,v2.facingDir);
    if(prev)maxStep=Math.max(maxStep,Math.hypot(p.position.x-prev.x,p.position.y-prev.y));
    prev=p.position;
    if(i%10===0)trace.push({time:s2.state.elapsedSeconds,pos:v2.pos,next:v2.nextPos,progress:v2.edgeProgress,terrain:a.terrain,elevation:a.elevation,nextElevation:b?.elevation,...p});
    const next=thresholds[captures.length];
    if(next&&v2.pos.q===next.q&&v2.pos.r===next.r&&v2.edgeProgress>=next.t&&v2.cargoAmount>0){
      r.render(s2.state.elapsedSeconds,0,overlay);
      assert.deepEqual(r.vehicleScreenPositions.get(v2.id),p.position);
      assert.deepEqual(last.position,p.position);
      assert.equal(last.direction,p.facing);
      await save(next.name,true);captures.push({name:next.name,progress:v2.edgeProgress,position:p.position,facing:p.facing});
    }
  }
  assert.equal(v2.tripsCompleted,1);assert.equal(captures.length,thresholds.length);
  const report={renderer:'production WorldCanvasRenderer via @napi-rs/canvas (Skia); not browser DOM',viewport:[W,H],dpr:1,seed:42,measurements,
    captures,maxStepWorldPx:maxStep,tripSeconds:s2.state.elapsedSeconds,trips:v2.tripsCompleted,trace};
  await writeFile(resolve(OUT,'canvas-trace.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({...report,trace:`${trace.length} samples`},null,2));
}finally{
  await rm(bundle,{force:true});
}
