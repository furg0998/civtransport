/** Real production renderer on the exact tested seed-42 road fixture.
 * Requires @napi-rs/canvas (CANVAS_MODULE may point to an isolated install).
 * No browser DOM or hardware benchmark implied. */
import assert from 'node:assert/strict';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const {createCanvas,Image}=createRequire(import.meta.url)(process.env.CANVAS_MODULE || '@napi-rs/canvas');
const out=resolve(process.env.CIV_STAGE06_ROADS_OUT || 'docs/evidence/stage-06/roads');
const dir=resolve('packages/web/src/renderer'),bundle=resolve(dir,'.stage06-renderer-evidence.mjs');
const makeCanvas=(w,h)=>{const c=createCanvas(w,h);c.getBoundingClientRect=()=>({width:c.width,height:c.height,left:0,top:0});return c;};
globalThis.window={devicePixelRatio:1,location:{search:''}};
globalThis.document={createElement:tag=>{assert.equal(tag,'canvas');return makeCanvas(1,1);}};
globalThis.Image=class FileImage extends Image{set src(value){super.src=readFileSync(fileURLToPath(value));}};
const overlay={hoveredHex:null,selectedHex:null,selectedVehicleId:null,roadDraft:null,roadBlockedReason:null,routePreview:null,orderOriginHex:null,orderMode:'none'};
try {
  await mkdir(out,{recursive:true});
  await build({stdin:{contents:`
    export { WorldCanvasRenderer } from './canvasRenderer.ts';
    export { hexToWorld } from './geometry.ts';
    export { evidenceFixture, ROAD_CASES } from '../../../sim/tests/evidenceFixture.ts';
  `,resolveDir:dir,sourcefile:'stage06-evidence.ts',loader:'ts'},outfile:bundle,bundle:true,format:'esm',platform:'node'});
  const {WorldCanvasRenderer,hexToWorld,evidenceFixture,ROAD_CASES}=await import(pathToFileURL(bundle));
  const sim=evidenceFixture(),canvas=makeCanvas(900,600),renderer=new WorldCanvasRenderer(canvas,sim);
  renderer.resize();
  for(let i=0;i<100&&!(renderer.tileArt.ready&&renderer.transportArt.ready&&renderer.buildingArt.ready);i++)await new Promise(r=>setTimeout(r,30));
  assert(renderer.tileArt.ready&&renderer.transportArt.ready&&renderer.buildingArt.ready,'Production atlases must load');
  const cases=[];
  for(const c of ROAD_CASES){
    const tile=sim.getTile(c),plan=renderer.tileArt.plan(tile,sim.state.tiles);
    const paths=renderer.tileArt.roadPaths(tile,sim.state.tiles);
    assert(plan.template,'Expected native tile '+c.name);
    assert.equal(paths.length,c.dirs.length===2?1:c.dirs.length);
    renderer.camera={...hexToWorld(c.q,c.r,tile.elevation),zoom:4};
    renderer.render(0,0,overlay);
    assert.equal(renderer.stats.art.assetState,'ready');
    assert.equal(renderer.stats.art.legacyTiles,0);
    await writeFile(resolve(out,c.name+'.jpg'),canvas.toBuffer('image/jpeg',85));
    cases.push({...c,elevation:tile.elevation,pathCount:paths.length,zoom:4,image:c.name+'.jpg'});
  }
  renderer.camera={x:0,y:0,zoom:.62};renderer.render(0,0,overlay);
  await writeFile(resolve(out,'terrain-overview.jpg'),canvas.toBuffer('image/jpeg',85));
  const trace={seed:42,backend:'production WorldCanvasRenderer via Node Canvas2D; not browser DOM',viewport:[900,600],dpr:1,cases,overviewZoom:.62};
  await writeFile(resolve(out,'road-trace.json'),JSON.stringify(trace,null,2)+'\n');
  console.log(JSON.stringify(trace,null,2));
}finally{await rm(bundle,{force:true});}
