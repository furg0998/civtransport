import {describe,it,expect,vi} from 'vitest';
import {drawConflictPerson,conflictHitBounds} from '../src/renderer/conflictArt.js';
import {transportHitBounds,type PixelTransportOptions} from '../src/renderer/transportArt.js';
describe('09g runner-derived autonomous unit art',()=>{
  it('uses the original directional runner atlas for all three markers and progress-driven frames',()=>{
    const ctx={save:vi.fn(),restore:vi.fn(),translate:vi.fn(),fillRect:vi.fn(),beginPath:vi.fn(),moveTo:vi.fn(),lineTo:vi.fn(),fill:vi.fn()} as unknown as CanvasRenderingContext2D;
    const draw=vi.fn((_ctx:CanvasRenderingContext2D,_opts:PixelTransportOptions)=>true);
    for(const role of ['scout','city','rebel'] as const)
      drawConflictPerson(ctx,{pos:{q:0,r:0},nextPos:{q:1,r:-1},entry:0,progress:.25},{x:0,y:0},role,{draw});
    expect(draw.mock.calls.map(x=>[x[1].kind,x[1].direction,x[1].scale,x[1].phase,x[1].loaded]))
      .toEqual([['runner',1,1.25,3,false],['runner',1,1.25,3,true],['runner',1,1.25,3,true]]);
    drawConflictPerson(ctx,{pos:{q:0,r:0},entry:4,progress:0},{x:0,y:0},'city',{draw});
    expect(draw.mock.calls.at(-1)?.[1]).toMatchObject({direction:1,phase:0,moving:false});
    expect(conflictHitBounds().top).toBeGreaterThanOrEqual(transportHitBounds('runner').top*1.25);
  });
});
