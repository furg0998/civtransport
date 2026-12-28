import {describe,it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {CARGO_KINDS,emptyCargoStock,GameSimulation} from '@civtransport/sim';
import {bargeFrame,bargePixelBounds,getWaterwayAtlas,wakeFrame,wharfCargoFrame,wharfFrame} from '../src/renderer/waterwayAtlas.js';
import {drawWharf} from '../src/renderer/waterArt.js';
import {TransportAtlas,transportHitBounds} from '../src/renderer/transportArt.js';
import {getVehicleHitBounds} from '../src/renderer/sprites.js';
import {hexToWorld} from '../src/renderer/geometry.js';

describe('native waterway pixel art',()=>{
  it('covers every direction, cargo material, state and wake phase, and uses conservative picking bounds',()=>{
    const rects=[];
    for(let d=0;d<6;d++){
      rects.push(wharfFrame(d),bargeFrame(d,false),bargeFrame(d,true));
      for(let f=0;f<4;f++)rects.push(wakeFrame(d,f));
    }
    for(const c of CARGO_KINDS)rects.push(wharfCargoFrame(c));
    expect(new Set(rects.map(r=>r.join(','))).size).toBe(42+CARGO_KINDS.length);
    const png=readFileSync(new URL('../../../artwork/07/waterways.png',import.meta.url));
    const width=png.readUInt32BE(16),height=png.readUInt32BE(20);
    for(const [x,y,w,h] of rects){expect(x).toBeGreaterThanOrEqual(0);expect(y).toBeGreaterThanOrEqual(0);expect(x+w).toBeLessThanOrEqual(width);expect(y+h).toBeLessThanOrEqual(height);}
    expect(wharfFrame(-1)).toEqual(wharfFrame(5));
    expect(wakeFrame(6,4)).toEqual(wakeFrame(0,0));
    expect(transportHitBounds('barge')).toEqual(bargePixelBounds);
    expect(getVehicleHitBounds('barge')).toEqual(bargePixelBounds);
  });
  it('draws upright native pixels at the same tile anchor, including all live stock and motion-only wake',()=>{
    // Synchronous test image loader; no browser or substitute rendering claims.
    vi.stubGlobal('Image',class{onload?:()=>void;set src(_url:string){this.onload?.();}});
    try{
      expect(getWaterwayAtlas().ready).toBe(true);
      const calls:number[][]=[];
      const ctx={imageSmoothingEnabled:true,drawImage(_image:unknown,...args:number[]){calls.push(args);}} as unknown as CanvasRenderingContext2D;
      const sim=new GameSimulation(42,undefined,{discovery:'all'}),tile=[...sim.state.tiles.values()].find(t=>sim.previewWharf(t).ok)!;
      sim.buildWharf(tile);
      const p=hexToWorld(tile.q,tile.r,tile.elevation);
      for(let dir=0;dir<6;dir++){
        tile.dockEdge=dir;tile.stockpile=emptyCargoStock();calls.length=0;
        drawWharf(ctx,tile);
        expect(calls).toEqual([[...wharfFrame(dir),Math.round(p.x)-32,Math.round(p.y)-34,64,56]]);
        tile.stockpile=emptyCargoStock({food:30,wood:30,stone:30,mail:30});calls.length=0;
        drawWharf(ctx,tile);
        expect(calls).toHaveLength(13);
        for(const kind of ['food','wood','stone','mail'] as const){
          expect(calls.slice(1).filter(c=>c.slice(0,4).join(',')===wharfCargoFrame(kind).join(','))).toHaveLength(3);
        }
        expect(calls.every(c=>c.every(Number.isFinite))).toBe(true);
        const destination=[Math.round(p.x)-32,Math.round(p.y)-34,64,56];
        const atlas=new TransportAtlas(false);
        calls.length=0;
        expect(atlas.draw(ctx,{kind:'barge',position:p,direction:dir,loaded:true,phase:2,moving:false})).toBe(true);
        expect(calls).toEqual([[...bargeFrame(dir,true),...destination]]);
        calls.length=0;
        atlas.draw(ctx,{kind:'barge',position:p,direction:dir,loaded:false,phase:0,moving:true});
        expect(calls).toEqual([[...wakeFrame(dir,0),...destination],[...bargeFrame(dir,false),...destination]]);
        expect(ctx.imageSmoothingEnabled).toBe(false);
      }
    }finally{vi.unstubAllGlobals();}
  });
});
