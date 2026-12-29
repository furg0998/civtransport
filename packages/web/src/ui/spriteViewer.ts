import {isWaterVehicle} from '@civtransport/sim';
import { DIRECTION_NAMES, VEHICLE_DEFS, type VehicleKind } from '@civtransport/sim';
import { drawTransporterSprite } from '../renderer/sprites.js';
import { getTransportAtlas, transportHitBounds, transportPreviewPhase, type TransportAtlas } from '../renderer/transportArt.js';

const VEHICLE_ORDER: VehicleKind[] = ['runner', 'donkey', 'horse', 'horse_cart', 'ox_cart', 'handcart', 'barge','sailboat'];
type DirectionMode = number | 'both';

/** Preview the same native atlas decoded by the map, at a common magnification. */
export class SpriteViewerController {
  private zoom=8;
  private direction:DirectionMode=0;
  private moving=true;
  private fixedFrame=0;
  private canvases=new Map<string, HTMLCanvasElement>();
  private atlas:TransportAtlas;
  private lastState='';

  constructor(private root:HTMLElement,private onBack?:()=>void){
    const params=new URLSearchParams(window.location.search);
    this.atlas=getTransportAtlas(params.get('art')!=='legacy'&&params.get('transport')!=='legacy');
    this.renderShell();
  }

  private renderShell():void {
    const columns=VEHICLE_ORDER.map(kind=>{
      const def=VEHICLE_DEFS[kind];
      const rows=[false,true].map(loaded=>`
        <div class="sv-cell">
          <div class="sv-cell-head">
            <span class="sv-cargo-dot" style="background:${loaded?'#cfaa70':'#8b8378'}"></span>
            <span class="sv-cargo-label">${loaded?'Loaded':'Empty'}</span>
          </div>
          <canvas class="sv-canvas" data-sprite-key="${kind}:${Number(loaded)}"></canvas>
        </div>`).join('');
      return `<section class="sv-col">
        <header class="sv-col-head">
          <div class="sv-col-title">${def.label}</div>
          <div class="sv-col-stats"><span>Cap ${def.capacity}</span><span>Spd ${def.speedHexPerSec}</span><span>$${def.cost}</span></div>
          <div class="sv-col-summary">${def.summary}</div>
        </header><div class="sv-rows">${rows}</div>
      </section>`;
    }).join('');
    this.root.innerHTML=`<div class="sv-page">
      <header class="sv-topbar">
        <div class="sv-brand"><h1>Transporter Sprite Viewer</h1><p data-art-status>Loading native transporter sprites…</p></div>
        <div class="sv-controls">
          <div class="sv-ctrl-group" role="group" aria-label="Zoom">
            <span class="sv-ctrl-label">Zoom</span>
            ${[1,4,8,12].map(z=>`<button class="hud-btn" data-zoom="${z}">${z}×</button>`).join('')}
          </div>
          <div class="sv-ctrl-group" role="group" aria-label="Direction">
            <span class="sv-ctrl-label">Facing</span>
            ${DIRECTION_NAMES.map((d,i)=>`<button class="hud-btn" data-dir="${i}">${d}</button>`).join('')}
            <button class="hud-btn" data-dir="both">E/W</button>
          </div>
          <div class="sv-ctrl-group" role="group" aria-label="Animation">
            <button class="hud-btn" data-motion="toggle">Walking</button>
            ${[0,1,2,3].map(f=>`<button class="hud-btn" data-phase="${f}">${f+1}</button>`).join('')}
          </div>
          <button class="hud-btn primary" data-action="back">← Back to Map</button>
        </div>
      </header>
      <main class="sv-grid sv-native-grid">${columns}</main>
    </div>`;
    this.canvases.clear();
    this.root.querySelectorAll<HTMLCanvasElement>('[data-sprite-key]').forEach(c=>{
      if(c.dataset.spriteKey)this.canvases.set(c.dataset.spriteKey,c);
    });
    this.bindEvents();this.syncControls();
  }

  private bindEvents():void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-zoom]').forEach(btn=>btn.addEventListener('click',()=>{
      this.zoom=Number(btn.dataset.zoom)||8;this.syncControls();
    }));
    this.root.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach(btn=>btn.addEventListener('click',()=>{
      this.direction=btn.dataset.dir==='both'?'both':Number(btn.dataset.dir);this.syncControls();
    }));
    this.root.querySelectorAll<HTMLButtonElement>('[data-phase]').forEach(btn=>btn.addEventListener('click',()=>{
      this.fixedFrame=Number(btn.dataset.phase);this.moving=false;this.syncControls();
    }));
    this.root.querySelector('[data-motion="toggle"]')?.addEventListener('click',()=>{
      this.moving=!this.moving;this.syncControls();
    });
    this.root.querySelector('[data-action="back"]')?.addEventListener('click',()=>{
      if(this.onBack){this.onBack();return;}
      const url=new URL(window.location.href);url.searchParams.delete('sprites');window.location.href=url.toString();
    });
  }

  private syncControls():void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-zoom]').forEach(btn=>btn.classList.toggle('active',Number(btn.dataset.zoom)===this.zoom));
    this.root.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach(btn=>btn.classList.toggle('active',btn.dataset.dir===String(this.direction)));
    this.root.querySelectorAll<HTMLButtonElement>('[data-phase]').forEach(btn=>btn.classList.toggle('active',!this.moving&&Number(btn.dataset.phase)===this.fixedFrame));
    const motion=this.root.querySelector<HTMLButtonElement>('[data-motion="toggle"]');
    if(motion){motion.textContent=this.moving?'Walking':'Play';motion.classList.toggle('active',this.moving);}
  }

  public tick(timeSec:number):void {
    if(this.atlas.state!==this.lastState){
      this.lastState=this.atlas.state;
      const status=this.root.querySelector('[data-art-status]');
      if(status)status.textContent=this.atlas.ready?'Native pixel art · six directions · four animation phases':
        this.atlas.state==='loading'?'Loading native transporter sprites…':'Legacy vector fallback · left/right facing';
    }
    const dpr=Math.min(window.devicePixelRatio||1,2);
    for(const kind of VEHICLE_ORDER)for(const loaded of [false,true]){
      const canvas=this.canvases.get(`${kind}:${Number(loaded)}`);
      if(!canvas)continue;
      const rect=canvas.getBoundingClientRect();
      if(rect.width<10||rect.height<10)continue;
      const w=Math.floor(rect.width*dpr),h=Math.floor(rect.height*dpr);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      const ctx=canvas.getContext('2d');if(!ctx)continue;
      ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);
      this.drawCell(ctx,rect.width,rect.height,kind,loaded,timeSec);ctx.restore();
    }
  }

  private drawCell(ctx:CanvasRenderingContext2D,w:number,h:number,kind:VehicleKind,loaded:boolean,timeSec:number):void {
    // Fit the largest visible silhouette (not transparent atlas padding) at
    // one common magnification, including the 1.5x production world scale.
    const dirs=this.direction==='both'?[0,3]:[this.direction];
    const y=Math.round(h*.69);
    const bounds=isWaterVehicle(kind)?[transportHitBounds(kind)]:VEHICLE_ORDER.filter(k=>!isWaterVehicle(k)).map(transportHitBounds);
    const halfW=Math.max(...bounds.map(b=>b.halfW));
    const top=Math.max(...bounds.map(b=>b.top));
    const bottom=Math.max(...bounds.map(b=>b.bottom));
    const scale=Math.max(1,Math.min(this.zoom,Math.floor((w/dirs.length/2-4)/halfW),Math.floor((y-4)/top),Math.floor((h-y-4)/bottom)));
    const roadHeight=Math.max(14,scale*3);
    ctx.fillStyle=isWaterVehicle(kind)?'#397e9e':'#80974e';ctx.fillRect(0,0,w,h);
    if(!isWaterVehicle(kind)){
      ctx.fillStyle='#a78758';ctx.fillRect(0,y-roadHeight/2,w,roadHeight);
      ctx.fillStyle='#b99b66';ctx.fillRect(0,y-roadHeight/2+2,w,roadHeight-4);
    }
    const phase=this.moving?transportPreviewPhase(kind,timeSec,true):this.fixedFrame;
    for(let i=0;i<dirs.length;i++){
      const x=Math.round(w*(i+.5)/dirs.length),dir=dirs[i];
      if(!this.atlas.draw(ctx,{kind,position:{x,y},direction:dir,loaded,phase,scale,moving:this.moving})){
        ctx.save();ctx.translate(x,y);
        drawTransporterSprite(ctx,{kind,cargoKind:loaded?'wood':null,facingLeft:[2,3,4].includes(dir),
          isMoving:this.moving,timeSec,scale:Math.min(2,scale/4),showDust:true});ctx.restore();
      }
    }
  }
}
