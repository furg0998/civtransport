import {hexKey,type HexCoord,type HexTile} from '@civtransport/sim';
import {hexCorners,hexToWorld,HEX_RADIUS,HEX_Y_SCALE,SQRT3} from '../renderer/geometry.js';
import type {SavedGame} from './gameSave.js';

export const THUMBNAIL_WIDTH=256,THUMBNAIL_HEIGHT=160,MAX_THUMBNAIL_BYTES=96*1024;
const colors={plains:'#b9c98a',forest:'#38724c',hills:'#b89b64',mountain:'#8a8588',marsh:'#6b9e91',river:'#3496d0',lake:'#2369ac',sea:'#174b83'};
type Terrain=keyof typeof colors;
export interface ThumbnailTile extends HexCoord {terrain:Terrain;city:boolean}
/** Never hand hidden world data to the drawing function. Only discovered
 * terrain and known city centres appear; no unobserved edges or markers. */
export function thumbnailProjection(game:SavedGame):ThumbnailTile[]{
  const s=game.simulation.state,known=(p:HexCoord)=>game.simulation.options.discovery==='all'||s.discovered[hexKey(p)]===true;
  const cities=new Set(s.cities.filter(c=>known(c.center)).map(c=>hexKey(c.center)));
  return s.tiles.filter(known).map(t=>{
    const water=t.water?.kind,terrain:Terrain=water==='river'||water==='lake'||water==='sea'?water:t.terrain;
    return {q:t.q,r:t.r,terrain,city:cities.has(hexKey(t))};
  }).sort((a,b)=>a.q-b.q||a.r-b.r);
}
export function renderSaveThumbnail(game:SavedGame):Blob|undefined {
  try{
    if(typeof document==='undefined')return;
    const canvas=document.createElement('canvas');canvas.width=THUMBNAIL_WIDTH;canvas.height=THUMBNAIL_HEIGHT;
    const ctx=canvas.getContext('2d');if(!ctx)return;
    const r=game.simulation.state.radius;
    const zoom=Math.min((THUMBNAIL_WIDTH-14)/(2*(r+.5)*HEX_RADIUS*SQRT3),(THUMBNAIL_HEIGHT-14)/(2*(r*1.5+1)*HEX_RADIUS*HEX_Y_SCALE));
    ctx.fillStyle='#0e1c24';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.translate(canvas.width/2,canvas.height/2);ctx.scale(zoom,zoom);
    const tiles=thumbnailProjection(game);
    for(const terrain of Object.keys(colors) as Terrain[]){
      ctx.beginPath();
      for(const t of tiles)if(t.terrain===terrain){
        const p=hexToWorld(t.q,t.r,0),corners=hexCorners(p.x,p.y);
        ctx.moveTo(corners[0].x,corners[0].y);for(const c of corners.slice(1))ctx.lineTo(c.x,c.y);ctx.closePath();
      }
      ctx.fillStyle=colors[terrain];ctx.fill();ctx.strokeStyle=colors[terrain];ctx.lineWidth=.3/zoom;ctx.stroke();
    }
    ctx.fillStyle='#ffe0a0';for(const t of tiles)if(t.city){const p=hexToWorld(t.q,t.r,0);ctx.beginPath();ctx.arc(p.x,p.y,Math.max(1.5/zoom,5),0,Math.PI*2);ctx.fill();}
    // Synchronous tiny canvas encode can be used within legacy migration's
    // transaction without awaiting a task and letting IDB auto-commit.
    const encoded=canvas.toDataURL('image/png').split(',')[1];if(!encoded||encoded.length>MAX_THUMBNAIL_BYTES*4/3+4)return;
    const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));if(bytes.length>MAX_THUMBNAIL_BYTES)return;
    return new Blob([bytes],{type:'image/png'});
  }catch{return undefined;} // a thumbnail must never prevent committing a world
}
export function boundedThumbnail(blob:Blob|undefined):Blob|undefined {
  return blob?.type==='image/png'&&blob.size<=MAX_THUMBNAIL_BYTES?blob:undefined;
}
