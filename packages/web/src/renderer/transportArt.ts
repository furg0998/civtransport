import { isWaterVehicle, type Vehicle, type VehicleKind } from '@civtransport/sim';
import catalog from '../../../../artwork/00b/transport_manifest.json';
import type { Point2D } from './geometry.js';
import type { VehicleHitBounds } from './sprites.js';
import { bargeFrame, sailboatFrame, bargePixelBounds, wakeFrame, getWaterwayAtlas } from './waterwayAtlas.js';

type Rect = [number,number,number,number];
interface DirectionFrames { empty: Rect[]; loaded: Rect[] }
interface TransportDefinition { label:string; cyclesPerHex:number; bounds:Rect; directions:DirectionFrames[] }
interface TransportCatalog {
  version:number; atlas:string; cell:[number,number]; anchor:[number,number];
  directions:string[]; phaseCount:number; kinds:Record<VehicleKind,TransportDefinition>;
}
const data=catalog as unknown as TransportCatalog;
const url=new URL('../../../../artwork/00b/atlases/transport.png',import.meta.url).href;
const mod=(x:number,n:number)=>((x%n)+n)%n;
/** Map-world size multiplier; applies to both axes about the road-contact anchor. */
export const TRANSPORT_WORLD_SCALE=1.5;
export type TransportAssetState='loading'|'ready'|'legacy'|'error';

export function transportFrameRect(kind:VehicleKind,direction:number,loaded:boolean,phase:number):Rect {
  if(isWaterVehicle(kind))return kind==='sailboat'?sailboatFrame(direction,loaded):bargeFrame(direction,loaded);
  const directionFrames=data.kinds[kind].directions[mod(Math.trunc(direction),6)];
  return (loaded?directionFrames.loaded:directionFrames.empty)[mod(Math.trunc(phase),data.phaseCount)];
}

/** Driven by actual travelled progress, not wall-clock time: pause, queues,
 * loading and unloading do not walk in place. Integer cycles per edge keep
 * the gait phase continuous over adjacent route segments. */
export function transportMovementPhase(v:Pick<Vehicle,'kind'|'state'|'nextPos'|'routeIndex'|'edgeProgress'>):number {
  if(!v.nextPos||(v.state!=='to_origin'&&v.state!=='to_destination'))return 0;
  const progress=Math.max(0,Math.min(1,v.edgeProgress));
  return mod(Math.floor((v.routeIndex+progress)*(isWaterVehicle(v.kind)?1:data.kinds[v.kind].cyclesPerHex)*data.phaseCount),data.phaseCount);
}
export function transportPreviewPhase(kind:VehicleKind,timeSec:number,moving:boolean):number {
  if(!moving)return 0;
  const rates:Record<VehicleKind,number>={runner:7,donkey:8,horse:10,horse_cart:8,ox_cart:6,barge:4,handcart:6,sailboat:4};
  return mod(Math.floor(timeSec*rates[kind]),data.phaseCount);
}

/** Conservative union over frame/direction/load silhouettes, in scaled world pixels. */
export function transportHitBounds(kind:VehicleKind):VehicleHitBounds {
  if(kind==='sailboat')return {...bargePixelBounds,top:32};
  if(kind==='barge')return bargePixelBounds;
  const [left,top,right,bottom]=data.kinds[kind].bounds;
  return {halfW:Math.max(-left,right)*TRANSPORT_WORLD_SCALE,top:Math.max(0,-top)*TRANSPORT_WORLD_SCALE,bottom:Math.max(0,bottom)*TRANSPORT_WORLD_SCALE};
}

/** Destination cell, at the same anchor for every animation frame and zoom. */
export function transportDestinationRect(position:Point2D,magnification=1):Rect {
  const scale=TRANSPORT_WORLD_SCALE*magnification;
  const [ax,ay]=data.anchor,[w,h]=data.cell;
  return [position.x-ax*scale,position.y-ay*scale,w*scale,h*scale];
}

export interface PixelTransportOptions {
  kind:VehicleKind; position:Point2D; direction:number; loaded:boolean; phase:number;
  selected?:boolean; scale?:number; moving?:boolean;
}

export class TransportAtlas {
  private image: HTMLImageElement | null=null;
  public state:TransportAssetState='loading';
  constructor(enabled:boolean){
    if(!enabled){this.state='legacy';return;}
    const image=new Image();
    image.onload=()=>{this.image=image;this.state='ready';};
    image.onerror=()=>{this.state='error';console.warn('Transport atlas unavailable; using legacy transporter art');};
    image.src=url;
  }
  public get ready():boolean{return this.state==='ready'&&this.image!==null;}
  public draw(ctx:CanvasRenderingContext2D,opts:PixelTransportOptions):boolean {
    const {kind,position:p,direction,loaded,phase,selected=false,scale=1}=opts;
    if(isWaterVehicle(kind)){
      const atlas=getWaterwayAtlas();
      if(atlas.ready){
        if(selected){ctx.save();ctx.strokeStyle='#ffdf6b';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(p.x,p.y,18*scale,12*scale,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
        if(opts.moving)atlas.draw(ctx,wakeFrame(direction,phase),p,scale);
        return atlas.draw(ctx,kind==='sailboat'?sailboatFrame(direction,loaded):bargeFrame(direction,loaded),p,scale);
      }
      ctx.save();ctx.translate(Math.round(p.x),Math.round(p.y));ctx.scale(scale,scale);ctx.rotate(-direction*Math.PI/3);
      if(selected){ctx.strokeStyle='#ffdf6b';ctx.beginPath();ctx.ellipse(0,0,18,9,0,0,Math.PI*2);ctx.stroke();}
      if(opts.moving){ctx.fillStyle='#b2e1df';ctx.fillRect(-18-phase,-4,6,1);ctx.fillRect(-18-phase,3,6,1);}
      ctx.fillStyle='#352d25';ctx.fillRect(-12,-5,23,10);ctx.fillRect(-15,-3,29,6);
      ctx.fillStyle='#9c673b';ctx.fillRect(-11,-4,21,8);ctx.fillRect(-13,-2,26,4);
      ctx.fillStyle='#d2a46a';ctx.fillRect(-10,-2,19,4);
      if(loaded){ctx.fillStyle='#685032';ctx.fillRect(-8,-4,6,6);ctx.fillRect(1,-4,6,6);ctx.fillStyle='#bc9566';ctx.fillRect(-7,-3,4,2);ctx.fillRect(2,-3,4,2);}
      ctx.fillStyle='#48382b';ctx.fillRect(8,-7,1,7);ctx.fillStyle='#efcf8a';ctx.fillRect(9,-7,4,3);
      if(kind==='sailboat'){ctx.fillStyle='#e9dcb6';ctx.beginPath();ctx.moveTo(2,-24);ctx.lineTo(15,-7);ctx.lineTo(2,-7);ctx.fill();ctx.fillStyle='#513b29';ctx.fillRect(0,-25,2,24);}
      ctx.restore();return true;
    }
    if(!this.ready)return false;
    const [sx,sy,w,h]=transportFrameRect(kind,direction,loaded,phase);
    const [dx,dy,dw,dh]=transportDestinationRect(p,scale);
    if(selected){
      const bounds=transportHitBounds(kind);
      ctx.save();ctx.strokeStyle='#ffdf6b';ctx.lineWidth=1;
      ctx.beginPath();ctx.ellipse(p.x,p.y,(bounds.halfW+2)*scale,Math.max(3,bounds.bottom+2)*scale,0,0,Math.PI*2);
      ctx.stroke();ctx.restore();
    }
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(this.image!,sx,sy,w,h,dx,dy,dw,dh);
    return true;
  }
}
let shared:TransportAtlas|undefined;
/** The world and Sprite Viewer share exactly the same decoded atlas. */
export function getTransportAtlas(enabled:boolean):TransportAtlas {
  return enabled?(shared??=new TransportAtlas(true)):new TransportAtlas(false);
}
