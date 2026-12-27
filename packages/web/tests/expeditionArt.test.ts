import { describe, expect, it, vi } from 'vitest';
import type { Expedition } from '@civtransport/sim';
import { drawExpedition, expeditionHitBounds, expeditionParty } from '../src/renderer/expeditionArt.js';
import { transportHitBounds, type PixelTransportOptions } from '../src/renderer/transportArt.js';
const party=(kind:Expedition['kind']):Expedition=>({
  kind,id:'exp-1',homeId:'city-1',people:kind==='adventurer'?5:10,
  pos:{q:0,r:0},nextPos:{q:1,r:0},progress:.25,entry:3,status:'outbound',
  target:{q:5,r:0},path:[],endurance:20,endured:2,edgeCost:1,retryAt:0,resume:'outbound',
});
describe('runner-derived travelling parties',()=>{
  it('uses the actual runner atlas for two explorers or three loaded settlers, enlarged uniformly',()=>{
    const ctx={save:vi.fn(),restore:vi.fn(),fillRect:vi.fn()} as unknown as CanvasRenderingContext2D;
    for(const kind of ['adventurer','settler'] as const){
      const g=party(kind),draw=vi.fn((_ctx:CanvasRenderingContext2D,_opts:PixelTransportOptions)=>true);
      drawExpedition(ctx,g,{x:100,y:100},false,{draw});
      const members=draw.mock.calls.map(call=>call[1]);
      expect(members).toHaveLength(kind==='adventurer'?2:3);
      expect(members.every(m=>m.kind==='runner'&&m.scale===1.25&&m.direction===0)).toBe(true);
      expect(members.filter(m=>m.loaded)).toHaveLength(kind==='adventurer'?1:3);
      expect(new Set(members.map(m=>m.phase)).size).toBe(members.length);
    }
  });
  it('is direction-aware with progress-driven walking and stable stranded/idle frames',()=>{
    const g=party('adventurer');g.nextPos={q:0,r:-1};
    const a=expeditionParty(g,{x:0,y:0});
    expect(a.every(m=>m.direction===2&&m.moving)).toBe(true);
    g.progress=.45;expect(expeditionParty(g,{x:0,y:0}).map(m=>m.phase)).not.toEqual(a.map(m=>m.phase));
    g.status='stranded';expect(expeditionParty(g,{x:0,y:0}).every(m=>m.phase===0&&!m.moving)).toBe(true);
    g.nextPos=undefined;g.entry=4;expect(expeditionParty(g,{x:0,y:0}).every(m=>m.direction===1&&m.phase===0)).toBe(true);
  });
  it('keeps every runner silhouette inside the actual party picking bounds',()=>{
    const p={x:100,y:100},base=transportHitBounds('runner');
    for(const kind of ['adventurer','settler'] as const){
      const bounds=expeditionHitBounds(kind);
      for(const m of expeditionParty(party(kind),p)){
        expect(Math.abs(m.position.x-p.x)+base.halfW*m.scale!).toBeLessThanOrEqual(bounds.halfW);
        expect(p.y-m.position.y+base.top*m.scale!).toBeLessThanOrEqual(bounds.top);
        expect(m.position.y-p.y+base.bottom*m.scale!).toBeLessThanOrEqual(bounds.bottom);
      }
    }
  });
});
