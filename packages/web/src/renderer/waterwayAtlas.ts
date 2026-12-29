import { type ResourceKind } from '@civtransport/sim';
import manifest from '../../../../artwork/07/waterway_manifest.json';
import type { Point2D } from './geometry.js';

type Rect=[number,number,number,number];
type Catalog={cell:[number,number];anchor:[number,number];wharves:Rect[];ports:Rect[];sailboats:{empty:Rect[];loaded:Rect[]};barges:{empty:Rect[];loaded:Rect[];wake:Rect[][];bounds:Rect};cargo:Record<ResourceKind,Rect>};
// Deliberately exhaustive: a new cargo must have an authored atlas entry.
const cargoFrames: Record<ResourceKind, number[]> = manifest.cargo;
const data=manifest as unknown as Catalog;
const url=new URL('../../../../artwork/07/waterways.png',import.meta.url).href;
const mod=(x:number,n:number)=>((Math.trunc(x)%n)+n)%n;
export const bargePixelBounds={halfW:Math.max(-data.barges.bounds[0],data.barges.bounds[2]),top:-data.barges.bounds[1],bottom:data.barges.bounds[3]};
export const wharfFrame=(dir:number,sea=false):Rect=>(sea?data.ports:data.wharves)[mod(dir,6)];
export const sailboatFrame=(dir:number,loaded:boolean):Rect=>data.sailboats[loaded?'loaded':'empty'][mod(dir,6)];
export const bargeFrame=(dir:number,loaded:boolean):Rect=>data.barges[loaded?'loaded':'empty'][mod(dir,6)];
export const wakeFrame=(dir:number,phase:number):Rect=>data.barges.wake[mod(dir,6)][mod(phase,4)];
export const wharfCargoFrame=(kind:ResourceKind):Rect=>cargoFrames[kind] as Rect;

/** Native-pixel sprites use the map's oblique projection at authoring time.
 * No canvas rotation of roofs, posts, cargo or crew; all remain upright. */
export class WaterwayAtlas {
  private image:HTMLImageElement|null=null;
  constructor(){
    if(typeof Image==='undefined')return;
    const img=new Image();
    img.onload=()=>{this.image=img;};
    img.onerror=()=>{console.warn('Waterway atlas unavailable; using legacy waterway art');};
    img.src=url;
  }
  get ready():boolean{return this.image!==null;}
  draw(ctx:CanvasRenderingContext2D,rect:Rect,p:Point2D,scale=1):boolean {
    if(!this.image)return false;
    const [sx,sy,w,h]=rect,[ax,ay]=data.anchor;
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(this.image,sx,sy,w,h,Math.round(p.x)-ax*scale,Math.round(p.y)-ay*scale,w*scale,h*scale);
    return true;
  }
}
let shared:WaterwayAtlas|undefined;
export function getWaterwayAtlas():WaterwayAtlas{return shared??=new WaterwayAtlas();}
