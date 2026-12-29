import { describe,expect,it } from 'vitest';
import manifest from '../../../artwork/00b/transport_manifest.json';
import { type VehicleKind, type Vehicle } from '@civtransport/sim';
import { transportFrameRect,transportHitBounds,transportMovementPhase,transportPreviewPhase,transportDestinationRect,TRANSPORT_WORLD_SCALE } from '../src/renderer/transportArt.js';

const kinds:VehicleKind[]=['runner','donkey','horse','horse_cart','ox_cart','handcart'];
describe('native transporter atlas',()=>{
  it('resolves all 288 distinct frame rectangles at every direction, cargo state and phase',()=>{
    const keys=new Set<string>();
    for(const kind of kinds)for(let d=0;d<6;d++)for(const loaded of [false,true])for(let phase=0;phase<4;phase++){
      const [x,y,w,h]=transportFrameRect(kind,d,loaded,phase);
      expect([w,h]).toEqual([16,16]);expect(x).toBeGreaterThanOrEqual(0);expect(y).toBeGreaterThanOrEqual(0);
      expect(x+w).toBeLessThanOrEqual(128);expect(y+h).toBeLessThanOrEqual(576);
      keys.add([x,y,w,h].join(','));
    }
    expect(keys.size).toBe(288);
    expect(transportFrameRect('donkey',-1,false,-1)).toEqual(transportFrameRect('donkey',5,false,3));
  });
  it('uses vehicle progress rather than time, and a stable idle frame',()=>{
    for(const kind of kinds){
      const v:Pick<Vehicle,'kind'|'state'|'nextPos'|'routeIndex'|'edgeProgress'>={
        kind,state:'to_destination',nextPos:{q:1,r:0},routeIndex:0,edgeProgress:0,
      };
      const seen=new Set<number>();
      for(let i=0;i<=100;i++){
        v.edgeProgress=i/100;
        seen.add(transportMovementPhase(v));
        expect(transportMovementPhase(v)).toBe(transportMovementPhase(v));
      }
      expect(seen.size).toBe(4);
      expect(transportMovementPhase(v)).toBe(0);
      v.routeIndex++;v.edgeProgress=0;expect(transportMovementPhase(v)).toBe(0);
      v.state='loading';v.edgeProgress=.31;expect(transportMovementPhase(v)).toBe(0);
      v.state='blocked';expect(transportMovementPhase(v)).toBe(0);
      v.state='idle';expect(transportMovementPhase(v)).toBe(0);
      v.state='to_origin';v.nextPos=null;expect(transportMovementPhase(v)).toBe(0);
      expect(transportPreviewPhase(kind,20,false)).toBe(0);
    }
  });
  it('previews the original Piskel runner at 7 frames per second',()=>{
    for(let i=0;i<4;i++)expect(transportPreviewPhase('runner',(i+0.5)/7,true)).toBe(i);
    expect(transportPreviewPhase('runner',4/7,true)).toBe(0);
  });
  it('enlarges every frame by 50% on both axes about the same ground anchor',()=>{
    expect(TRANSPORT_WORLD_SCALE).toBe(1.5);
    expect(transportDestinationRect({x:40,y:45})).toEqual([28,28.5,24,24]);
    expect(transportDestinationRect({x:40,y:45},2)).toEqual([16,12,48,48]);
    for(const kind of kinds){
      const [l,t,r,b]=manifest.kinds[kind].bounds;
      expect(transportHitBounds(kind)).toEqual({halfW:Math.max(-l,r)*1.5,top:Math.max(0,-t)*1.5,bottom:Math.max(0,b)*1.5});
    }
  });
  it('keeps the approved donkey and proportions the runner, horse and rigs at the shared world scale',()=>{
    expect(transportHitBounds('runner')).toEqual({halfW:6,top:9,bottom:1.5});
    expect(transportHitBounds('donkey')).toEqual({halfW:6,top:7.5,bottom:1.5});
    expect(transportHitBounds('horse')).toEqual({halfW:7.5,top:10.5,bottom:1.5});
    expect(transportHitBounds('horse_cart')).toEqual({halfW:10.5,top:12,bottom:3});
    expect(transportHitBounds('ox_cart')).toEqual({halfW:10.5,top:12,bottom:3});
  });
});
