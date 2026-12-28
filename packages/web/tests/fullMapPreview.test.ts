import {describe,expect,it,vi} from 'vitest';
import {CARGO_KINDS,GameSimulation,hexKey,MAP_SIZES,mapTileCount} from '@civtransport/sim';
import {hexToWorld,hexCorners} from '../src/renderer/geometry.js';
import {describePreviewTile,drawMapPreview,fitMapPreview,pickPreviewTile,previewMarker,previewTerrain} from '../src/ui/fullMapPreview.js';

function canvasContext():CanvasRenderingContext2D {
  // Structural Canvas2D double. It verifies geometry/render invocation, not
  // browser appearance or GPU performance.
  return {fillRect:vi.fn(),save:vi.fn(),restore:vi.fn(),translate:vi.fn(),scale:vi.fn(),beginPath:vi.fn(),
    moveTo:vi.fn(),lineTo:vi.fn(),closePath:vi.fn(),fill:vi.fn(),stroke:vi.fn(),arc:vi.fn()} as unknown as CanvasRenderingContext2D;
}

describe('read-only full-map inspector',()=>{
  it('fits every generated hex in a desktop and portrait viewport, including Huge',()=>{
    for(const {radius} of MAP_SIZES){
      const sim=new GameSimulation(42,radius,{geography:'regional-v2'});
      for(const viewport of [{x:1100,y:640},{x:310,y:400}]){
        const cam=fitMapPreview(radius,viewport);
        expect(cam.zoom).toBeGreaterThan(0);
        const projected=[...sim.state.tiles.values()].flatMap(t=>{const p=hexToWorld(t.q,t.r,0);return hexCorners(p.x,p.y);});
        expect(projected.every(p=>Math.abs(p.x*cam.zoom)<=viewport.x/2&&Math.abs(p.y*cam.zoom)<=viewport.y/2)).toBe(true);
        expect(drawMapPreview(canvasContext(),sim.state.tiles,radius,cam,viewport)).toBe(mapTileCount(radius));
      }
    }
  },20000);

  it('shows and picks a hidden tile without observing it or changing the simulation snapshot',()=>{
    const sim=new GameSimulation(77,30,{geography:'regional-v2',coastal:true});
    const before=sim.snapshot(),hidden=[...sim.state.tiles.values()].find(t=>!sim.isDiscovered(t)&&t.water?.kind==='lake')!;
    expect(hidden).toBeDefined();expect(sim.getKnownTile(hidden)).toBeUndefined();
    const viewport={x:1024,y:680},camera=fitMapPreview(sim.state.radius,viewport);
    const p=hexToWorld(hidden.q,hidden.r,0),point={x:p.x*camera.zoom+viewport.x/2,y:p.y*camera.zoom+viewport.y/2};
    const picked=pickPreviewTile(sim.state.tiles,sim.state.radius,camera,viewport,point);
    expect(picked).toBe(hidden);
    expect(previewTerrain(picked!)).toBe('lake');
    expect(describePreviewTile(picked!)).toContain('freshwater');
    expect(describePreviewTile(picked!)).toContain(`Hex (${hidden.q}, ${hidden.r})`);
    drawMapPreview(canvasContext(),sim.state.tiles,sim.state.radius,camera,viewport,hidden);
    expect(sim.isDiscovered(hidden)).toBe(false);expect(sim.getKnownTile(hidden)).toBeUndefined();
    expect(sim.snapshot()).toEqual(before);
  });

  it('uses viewport-local drawing when zoomed instead of drawing all Huge tiles',()=>{
    const sim=new GameSimulation(42,90,{geography:'regional-v2'}),viewport={x:800,y:600};
    const fit=fitMapPreview(90,viewport),ctx=canvasContext();
    expect(drawMapPreview(ctx,sim.state.tiles,90,fit,viewport)).toBe(24571);
    const zoom={x:0,y:0,zoom:1};
    expect(drawMapPreview(ctx,sim.state.tiles,90,zoom,viewport)).toBeLessThan(1000);
    expect(pickPreviewTile(sim.state.tiles,90,zoom,viewport,{x:400,y:300})).toBe(sim.getTile({q:0,r:0}));
    expect(pickPreviewTile(sim.state.tiles,90,{x:99999,y:99999,zoom:1},viewport,{x:400,y:300})).toBeUndefined();
  });

  it('uses actual water, dry shores and cargo catalogue markers on all three generators',()=>{
    for(const geography of ['waterways','regional-v1','regional-v2'] as const){
      const sim=new GameSimulation(42,30,{geography,coastal:true});
      const tile=(kind:string)=>[...sim.state.tiles.values()].find(t=>t.water?.kind===kind)!;
      expect(previewTerrain(tile('river'))).toBe('river');expect(previewTerrain(tile('sea'))).toBe('sea');
      expect(previewTerrain(tile('lake'))).toBe('lake');expect(previewTerrain(tile('shore'))).toBe(tile('shore').terrain);
      const hall=sim.getTile({q:0,r:0})!;expect(previewMarker(hall)).toBe('settlement');
      const farm=sim.getTile({q:-3,r:1})!;expect(previewMarker(farm)).toBe('food');
      expect(describePreviewTile(farm)).toContain('Food +12/mo');
      for(const t of sim.state.tiles.values())expect(Object.keys(t.stockpile)).toEqual(CARGO_KINDS);
      expect(hexKey(hall)).toBe('0,0');
    }
  });
});
