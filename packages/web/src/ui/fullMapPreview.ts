import { CARGO_DEFS, DIRECTION_NAMES, TERRAIN_DEFS, hexKey, listEdges, producedCargoKinds,
  type HexCoord, type HexTile, type ResourceKind } from '@civtransport/sim';
import { HEX_RADIUS, HEX_Y_SCALE, SQRT3, hexCentresInBounds, hexCorners, hexToWorld, pointInPolygon } from '../renderer/geometry.js';
import { MapGestures, transformCamera, type Camera, type CameraTransform, type Point } from './mapGestures.js';

/** QA-only cartographic palette. A shore is dry in the centre; only actual
 * river/lake/sea tiles get full-water colours. */
export const PREVIEW_TERRAIN = {
  plains: {label:'Plains',color:'#bdcf87'},
  forest: {label:'Forest',color:'#39764b'},
  hills: {label:'Hills',color:'#b99b64'},
  mountain: {label:'Mountains',color:'#817d87'},
  marsh: {label:'Marsh',color:'#6b9e91'},
  river: {label:'River',color:'#3496d0'},
  lake: {label:'Lake',color:'#2369ac'},
  sea: {label:'Sea',color:'#174b83'},
} as const;
type PreviewTerrain=keyof typeof PREVIEW_TERRAIN;
type Marker='settlement'|ResourceKind;
const SETTLEMENT_COLOR='#ffcf62';
const PAD=12;
const MAX_ZOOM=2;

export function previewTerrain(tile:HexTile):PreviewTerrain {
  const kind=tile.water?.kind;
  return kind==='lake'||kind==='sea'||kind==='river'?kind:tile.terrain;
}

/** The fitting camera is separate from the saved/playing camera. Even the
 * largest supported world fits in a portrait viewport, independent of the
 * ordinary gameplay minimum zoom. */
export function fitMapPreview(radius:number, viewport:Point):Camera {
  const halfWidth=(radius+.5)*HEX_RADIUS*SQRT3;
  const halfHeight=(radius*1.5+1)*HEX_RADIUS*HEX_Y_SCALE;
  return {x:0,y:0,zoom:Math.min(MAX_ZOOM,Math.max(1,viewport.x-2*PAD)/(2*halfWidth),
    Math.max(1,viewport.y-2*PAD)/(2*halfHeight))};
}

function screenToMap(camera:Camera,viewport:Point,point:Point):Point {
  return {x:(point.x-viewport.x/2)/camera.zoom+camera.x,y:(point.y-viewport.y/2)/camera.zoom+camera.y};
}

/** Only local hex tests, never a scan of every undiscovered tile. This
 * inspector deliberately projects ground coordinates (not 2.5D elevation). */
export function pickPreviewTile(tiles:ReadonlyMap<string,HexTile>,radius:number,camera:Camera,viewport:Point,point:Point):HexTile|undefined {
  const w=screenToMap(camera,viewport,point);
  for(const c of hexCentresInBounds(radius,w.x-HEX_RADIUS,w.y-HEX_RADIUS,w.x+HEX_RADIUS,w.y+HEX_RADIUS)){
    const t=tiles.get(hexKey(c));if(!t)continue;
    const p=hexToWorld(t.q,t.r,0);
    if(pointInPolygon(w.x,w.y,hexCorners(p.x,p.y)))return t;
  }
}

export function previewMarker(tile:HexTile):Marker|undefined {
  if(tile.building==='city_hall')return 'settlement';
  return producedCargoKinds(tile)[0];
}
function markerColor(marker:Marker):string {
  return marker==='settlement'?SETTLEMENT_COLOR:CARGO_DEFS[marker].color;
}
function markerLabel(marker:Marker):string {
  return marker==='settlement'?'Settlement':CARGO_DEFS[marker].label+' producer';
}
function polygon(ctx:CanvasRenderingContext2D,t:HexCoord){
  const c=hexToWorld(t.q,t.r,0),p=hexCorners(c.x,c.y);
  ctx.moveTo(p[0].x,p[0].y);
  for(let i=1;i<p.length;i++)ctx.lineTo(p[i].x,p[i].y);
  ctx.closePath();
}

/** Repaints only on preview input/resize, never on the simulation's frame
 * loop. Group terrain into fill paths and iterate viewport-local coordinates
 * when zoomed; no hidden tile data enters the ordinary game renderer. */
export function drawMapPreview(ctx:CanvasRenderingContext2D,tiles:ReadonlyMap<string,HexTile>,radius:number,camera:Camera,viewport:Point,selected?:HexCoord):number {
  const a=screenToMap(camera,viewport,{x:0,y:0}),b=screenToMap(camera,viewport,viewport);
  const groups=new Map<PreviewTerrain,HexTile[]>(),markers:{tile:HexTile;kind:Marker}[]=[];
  let count=0;
  for(const c of hexCentresInBounds(radius,a.x-HEX_RADIUS,a.y-HEX_RADIUS,b.x+HEX_RADIUS,b.y+HEX_RADIUS)){
    const t=tiles.get(hexKey(c));if(!t)continue;
    count++;const k=previewTerrain(t),group=groups.get(k)??[];
    group.push(t);groups.set(k,group);
    const marker=previewMarker(t);if(marker)markers.push({tile:t,kind:marker});
  }
  ctx.fillStyle='#14242c';ctx.fillRect(0,0,viewport.x,viewport.y);
  ctx.save();ctx.translate(viewport.x/2,viewport.y/2);ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);
  for(const [k,group] of groups){
    ctx.beginPath();for(const t of group)polygon(ctx,t);
    ctx.fillStyle=PREVIEW_TERRAIN[k].color;ctx.fill();
    // Fill the fractional-pixel seams at very small fit zooms.
    ctx.strokeStyle=PREVIEW_TERRAIN[k].color;ctx.lineWidth=.35/camera.zoom;ctx.stroke();
  }
  for(const {tile,kind} of markers){
    const p=hexToWorld(tile.q,tile.r,0),r=Math.max(1.4/camera.zoom,kind==='settlement'?7:4.5);
    ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fillStyle=markerColor(kind);ctx.fill();
    ctx.strokeStyle='#24313b';ctx.lineWidth=.8/camera.zoom;ctx.stroke();
  }
  if(selected&&tiles.has(hexKey(selected))){
    ctx.beginPath();polygon(ctx,selected);ctx.strokeStyle='#fff4c2';ctx.lineWidth=2/camera.zoom;ctx.stroke();
  }
  ctx.restore();
  return count;
}

export function describePreviewTile(t:HexTile):string {
  const terrain=TERRAIN_DEFS[t.terrain].label;
  const water=t.water?[
    t.water.kind==='shore'?'Shore':PREVIEW_TERRAIN[previewTerrain(t)].label,
    t.water.freshwater?'freshwater':'salt water',
    t.water.mask?'edges '+listEdges(t.water.mask).map(d=>DIRECTION_NAMES[d]).join(', '):'',
    t.water.downstream!==undefined?'downstream '+DIRECTION_NAMES[t.water.downstream]:'',
  ].filter(Boolean).join(' · '):'';
  const production=producedCargoKinds(t).map(k=>CARGO_DEFS[k].label+' +'+t.productionRate[k]+'/mo').join(', ');
  return [`Hex (${t.q}, ${t.r})`,terrain,water,t.building==='none'?'':t.building.replaceAll('_',' '),production].filter(Boolean).join(' — ');
}

/** Owns only a paused read-only preview. Does not call discovery, pathfinding,
 * simulation stepping, or update the game's camera, money, options or saves. */
export class FullMapPreview {
  private readonly canvas:HTMLCanvasElement;
  private readonly ctx:CanvasRenderingContext2D;
  private readonly status:HTMLElement;
  private readonly gestures=new MapGestures();
  private readonly abort=new AbortController();
  private readonly observer:ResizeObserver;
  private frame=0;
  private viewport:Point={x:0,y:0};
  private camera:Camera={x:0,y:0,zoom:1};
  private selected?:HexCoord;
  private fitted=true;

  constructor(private readonly dialog:HTMLDialogElement,private readonly tiles:ReadonlyMap<string,HexTile>,private readonly radius:number){
    this.canvas=dialog.querySelector('canvas[data-map-preview]')!;
    const ctx=this.canvas.getContext('2d');if(!ctx)throw new Error('Map preview could not get a canvas context.');
    this.ctx=ctx;this.status=dialog.querySelector('[data-preview-detail]')!;
    const legend=dialog.querySelector('[data-preview-legend]')!;
    const addLegend=(label:string,color:string,dot=false)=>{
      const item=document.createElement('span'),swatch=document.createElement('span');
      swatch.className=dot?'preview-swatch dot':'preview-swatch';swatch.style.backgroundColor=color;
      item.append(swatch,document.createTextNode(label));legend.append(item);
    };
    for(const {label,color} of Object.values(PREVIEW_TERRAIN))addLegend(label,color);
    const actual=new Set([...tiles.values()].map(previewMarker).filter((m):m is Marker=>!!m));
    for(const m of actual)addLegend(markerLabel(m),markerColor(m),true);
    const signal=this.abort.signal;
    const point=(e:{clientX:number;clientY:number})=>{const r=this.canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
    const change=(gesture:CameraTransform)=>{
      this.fitted=false;
      this.camera=transformCamera(this.camera,this.viewport,gesture,fitMapPreview(radius,this.viewport).zoom,MAX_ZOOM);
      this.requestDraw();
    };
    const zoom=(scale:number)=>{const center={x:this.viewport.x/2,y:this.viewport.y/2};change({from:center,to:center,scale});};
    const fit=()=>{this.fitted=true;this.camera=fitMapPreview(radius,this.viewport);this.requestDraw();};
    dialog.querySelector('[data-preview-fit]')?.addEventListener('click',fit,{signal});
    dialog.querySelector('[data-preview-in]')?.addEventListener('click',()=>zoom(1.45),{signal});
    dialog.querySelector('[data-preview-out]')?.addEventListener('click',()=>zoom(1/1.45),{signal});
    this.canvas.addEventListener('wheel',e=>{e.preventDefault();const p=point(e);change({from:p,to:p,scale:e.deltaY<0?1.15:1/1.15});},{signal,passive:false});
    this.canvas.addEventListener('pointerdown',e=>{
      if(e.pointerType==='mouse'&&e.button!==0)return;
      this.gestures.start(e.pointerId,point(e),e.pointerType==='mouse'?4:8,true);
      this.canvas.setPointerCapture(e.pointerId);
    },{signal});
    this.canvas.addEventListener('pointermove',e=>{const g=this.gestures.move(e.pointerId,point(e));if(g)change(g);},{signal});
    const end=(e:PointerEvent,cancelled:boolean)=>{
      if(!this.gestures.has(e.pointerId))return;
      const tap=this.gestures.end(e.pointerId,point(e),cancelled);
      if(this.canvas.hasPointerCapture(e.pointerId))this.canvas.releasePointerCapture(e.pointerId);
      if(tap){
        const t=pickPreviewTile(this.tiles,radius,this.camera,this.viewport,tap);
        this.selected=t?{q:t.q,r:t.r}:undefined;
        this.status.textContent=t?describePreviewTile(t):'Select a tile to see terrain and production.';
        this.requestDraw();
      }
    };
    this.canvas.addEventListener('pointerup',e=>end(e,false),{signal});
    this.canvas.addEventListener('pointercancel',e=>end(e,true),{signal});
    this.canvas.addEventListener('lostpointercapture',e=>end(e,true),{signal});
    this.canvas.addEventListener('keydown',e=>{
      const k=e.key;if(k==='Home'){e.preventDefault();fit();return;}
      if(k==='+'||k==='='){e.preventDefault();zoom(1.45);return;}
      if(k==='-'){e.preventDefault();zoom(1/1.45);return;}
      const d:Record<string,Point>={ArrowUp:{x:0,y:80},ArrowDown:{x:0,y:-80},ArrowLeft:{x:80,y:0},ArrowRight:{x:-80,y:0}};
      if(d[k]){e.preventDefault();change({from:{x:0,y:0},to:d[k],scale:1});}
    },{signal});
    this.observer=new ResizeObserver(()=>this.resize());
    this.observer.observe(this.canvas);this.resize();
  }

  private resize(){
    const r=this.canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);
    if(r.width<1||r.height<1)return;
    this.viewport={x:r.width,y:r.height};
    this.canvas.width=Math.max(1,Math.floor(r.width*dpr));this.canvas.height=Math.max(1,Math.floor(r.height*dpr));
    this.ctx.setTransform(dpr,0,0,dpr,0,0);
    const fit=fitMapPreview(this.radius,this.viewport);
    this.camera=this.fitted?fit:{...this.camera,zoom:Math.max(fit.zoom,this.camera.zoom)};
    this.requestDraw();
  }

  private requestDraw(){
    if(this.frame)return;
    this.frame=requestAnimationFrame(()=>{this.frame=0;drawMapPreview(this.ctx,this.tiles,this.radius,this.camera,this.viewport,this.selected);});
  }

  dispose(){
    this.abort.abort();this.observer.disconnect();this.gestures.reset();
    if(this.frame)cancelAnimationFrame(this.frame);
    this.frame=0;
  }
}
