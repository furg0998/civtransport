import { CARGO_DEFS, BULK_CARGO_KINDS, listEdges, SIM_CONFIG, WHARF_CARGOS, type HexTile, type ResourceKind } from '@civtransport/sim';
import { hexCorners, hexEdgeMidpoint, hexToWorld, HEX_Y_SCALE } from './geometry.js';
import { getWaterwayAtlas, wharfFrame, wharfCargoFrame } from './waterwayAtlas.js';

/** Small palette, stepped highlights and exact canonical ports. Static layer is cached with terrain. */
export function drawWaterGeometry(ctx:CanvasRenderingContext2D,tile:HexTile) {
  const w=tile.water;if(!w)return;
  const p=hexToWorld(tile.q,tile.r,tile.elevation), base=hexToWorld(tile.q,tile.r,0);
  const colors=w.freshwater?['#507d83','#397e9e','#58abc0']:['#3c6a83','#326e96','#68b2c8'];
  ctx.save();
  const poly=(points:{x:number;y:number}[],color:string)=>{
    ctx.fillStyle=color;ctx.beginPath();points.forEach((a,i)=>i?ctx.lineTo(a.x,a.y):ctx.moveTo(a.x,a.y));ctx.closePath();ctx.fill();
  };
  if(w.kind==='river'){
    for(const d of listEdges(w.mask)){
      const e=hexEdgeMidpoint(base.x,base.y,d);
      ctx.lineCap='butt';ctx.strokeStyle=colors[0];ctx.lineWidth=17;ctx.beginPath();ctx.moveTo(base.x,base.y);ctx.lineTo(e.x,e.y);ctx.stroke();
      ctx.strokeStyle=colors[1];ctx.lineWidth=11;ctx.stroke();
    }
    ctx.fillStyle=colors[1];ctx.beginPath();ctx.arc(base.x,base.y,5.5,0,2*Math.PI);ctx.fill();
  }else if(w.kind==='shore'){
    const corners=hexCorners(p.x,p.y);
    for(const d of listEdges(w.mask)){
      const a=corners[(6-d)%6],b=corners[(7-d)%6]; // edge indices in canonical clockwise geometry
      const mid=hexEdgeMidpoint(p.x,p.y,d);
      const c={x:p.x+(mid.x-p.x)*.57,y:p.y+(mid.y-p.y)*.57};
      poly([a,b,c],colors[0]);
      const inner={x:p.x+(mid.x-p.x)*.76,y:p.y+(mid.y-p.y)*.76};
      poly([a,b,inner],colors[1]);
    }
  }else {
    poly(hexCorners(base.x,base.y),colors[1]);
    ctx.fillStyle=colors[2];ctx.fillRect(Math.round(base.x-10),Math.round(base.y-4),8,1);
    ctx.fillRect(Math.round(base.x+3),Math.round(base.y+7),11,1);
  }
  ctx.restore();
}

/** Quantized ripple frames move toward the outlet along every incoming/outgoing arm. */
export function drawWaterRipples(ctx:CanvasRenderingContext2D,tile:HexTile,time:number) {
  if(tile.water?.kind!=='river')return;
  const p=hexToWorld(tile.q,tile.r,0);
  ctx.fillStyle='#80c9d2';
  for(const d of listEdges(tile.water.mask)){
    const edge=hexEdgeMidpoint(p.x,p.y,d),out=d===tile.water.downstream;
    const frame=(Math.floor(time*9)+tile.decorSeed%4)%12;
    const f=out?frame/12:1-frame/12;
    const x=Math.round(p.x+(edge.x-p.x)*f),y=Math.round(p.y+(edge.y-p.y)*f);
    ctx.fillRect(x-2,y,5,1);ctx.fillRect(x-1,y+1,3,1);
  }
}

/** Bounded original cargo art: one stack per occupied type, then more
 * stacks proportional to fullness/mix. 12 slots at 120 units, no empty piles.
 * Every nonzero cargo kind is visible even for a very small quantity. */
export function wharfCargoPiles(stock:Readonly<Record<ResourceKind,number>>):ResourceKind[]{
  return stockCargoPiles(stock,SIM_CONFIG.WHARF_STORAGE);
}
export function stockCargoPiles(stock:Readonly<Record<ResourceKind,number>>,capacity:number):ResourceKind[]{
  const entries=WHARF_CARGOS.filter(c=>stock[c]>0);
  if(!entries.length)return [];
  const total=entries.reduce((n,c)=>n+stock[c],0);
  const slots=Math.max(entries.length,Math.min(12,Math.ceil(12*total/capacity)));
  const extra=slots-entries.length;
  const shares=entries.map(c=>{const exact=extra*stock[c]/total;return {cargo:c,count:1+Math.floor(exact),rem:exact-Math.floor(exact)};});
  let remaining=slots-shares.reduce((n,s)=>n+s.count,0);
  for(const share of [...shares].sort((a,b)=>b.rem-a.rem||WHARF_CARGOS.indexOf(a.cargo)-WHARF_CARGOS.indexOf(b.cargo))){if(remaining<=0)break;share.count++;remaining--;}
  return shares.flatMap(s=>Array.from({length:s.count},()=>s.cargo));
}
export function drawCargoPile(ctx:CanvasRenderingContext2D,cargo:ResourceKind,x:number,y:number){
  const rect=(color:string,dx:number,dy:number,w:number,h:number)=>{ctx.fillStyle=color;ctx.fillRect(x+dx,y+dy,w,h);};
  const color = CARGO_DEFS[cargo].color;
  // Palette and shape communicate the cargo type, not only its colour.
  rect('#493e37',-3,0,7,2);
  if(cargo==='wood'){
    rect('#765136',-3,-3,7,4);rect('#b47c44',-3,-3,7,1);rect('#e0ac65',2,-3,2,3);rect('#9c6338',2,-2,1,1);
    rect('#70462d',-2,-5,5,2);rect('#c28b50',2,-5,1,2);
  }else if(cargo==='stone'){
    rect('#6f7778',-3,-3,7,4);rect('#b1b7b2',-3,-4,6,2);rect('#d2d3c7',-2,-4,4,1);rect('#909a98',1,-2,3,2);rect('#545e62',0,-1,1,2);
  }else if(cargo==='food'){
    rect('#8f632e',-3,-2,7,3);rect('#dda653',-3,-4,3,4);rect('#eec47e',1,-3,3,4);rect('#fae29f',-2,-4,1,1);rect('#8d5e32',1,-3,2,1);
  }else if(cargo==='mail'){
    rect('#8c6b52',-3,-2,7,3);rect('#deccaa',-3,-4,7,4);rect('#f2e4c9',-2,-4,5,1);rect('#a14d49',0,-3,1,3);rect('#765744',-2,0,5,1);
  }else if(cargo==='planks'){
    for(let y=-6;y<=-2;y+=2){rect('#936339',-4,y,8,2);rect('#d9a46a',-4,y,8,1);}
  }else if(cargo==='stone_blocks'){
    rect('#828989',-4,-3,4,4);rect('#c2c5b8',-4,-3,4,1);rect('#8d9da4',1,-3,4,4);rect('#c9d0cb',1,-3,4,1);rect('#9da39d',-2,-6,5,3);
  }else if(cargo==='copper_ore'){
    rect('#754b38',-4,-3,8,4);rect('#c9854c',-3,-5,3,4);rect('#e7ad79',1,-4,3,3);rect('#69aa91',0,-1,2,1);
  }else if(cargo==='tools'){
    rect('#93603b',-3,-5,2,6);rect('#bdc8c9',-5,-6,6,2);rect('#7d949c',0,-3,5,2);
  }else if(cargo==='luxury'){
    rect('#704668',-4,-4,9,5);rect('#edb879',-4,-4,9,1);rect('#d87aa4',-3,-3,2,3);rect('#7fcece',0,-3,2,3);rect('#e6c66f',3,-3,1,3);
  }else{
    // Generic crate fallback while the cargo-specific atlas is loading.
    rect('#765136',-3,-4,7,5);rect(color,-2,-3,5,3);rect('#d9be88',-3,-4,7,1);
  }
}

/** Native projected dock and dynamic cargo; retain procedural fallback while loading. */
export function drawWharf(ctx:CanvasRenderingContext2D,tile:HexTile) {
  if(tile.building!=='wharf'||tile.dockEdge===undefined)return;
  const p=hexToWorld(tile.q,tile.r,tile.elevation);
  const e=hexEdgeMidpoint(p.x,p.y,tile.dockEdge);
  const dx=e.x-p.x,dy=e.y-p.y,n=Math.hypot(dx,dy);
  const atlas=getWaterwayAtlas();
  if(!atlas.draw(ctx,wharfFrame(tile.dockEdge,tile.dockType==='sea'),p)){
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.atan2(dy,dx));
    // Storage yard sits on the landward side of the timber deck.
    ctx.fillStyle='#806b50';ctx.fillRect(-22,-13,24,26);
    ctx.fillStyle='#a9946a';ctx.fillRect(-21,-12,22,24);
    ctx.fillStyle='#9b845e';for(let i=-20;i<0;i+=6)ctx.fillRect(i,-12,1,24);
    ctx.fillStyle='#513b29';ctx.fillRect(5,-6,n+5,12);ctx.fillStyle='#c99353';ctx.fillRect(7,-4,n+1,8);
    ctx.fillStyle='#83552e';for(let i=8;i<n+6;i+=4)ctx.fillRect(i,-4,1,8);
    ctx.fillStyle='#432d20';ctx.fillRect(n+3,-6,3,3);ctx.fillRect(n+3,3,3,3);
    ctx.restore();
  }
  // The authored sprite uses a foreshortened ground plane, not a rotated screen rect.
  const angle=-tile.dockEdge*Math.PI/3,cs=Math.cos(angle),sn=Math.sin(angle);
  const ux=dx/n,uy=dy/n;
  const positions=stockCargoPiles(tile.stockpile,SIM_CONFIG.WHARF_STORAGE*(tile.wharfUpgraded?2:1)).map((cargo,i)=>{
    // A compact 3 by 4 yard; painter sort keeps the near piles in front.
    const a=-18+(i%3)*8,b=-9+Math.floor(i/3)*6;
    const x=atlas.ready?p.x+a*cs-b*sn:p.x+a*ux-b*uy;
    const y=atlas.ready?p.y+HEX_Y_SCALE*(a*sn+b*cs):p.y+a*uy+b*ux;
    return {cargo,x:Math.round(x),y:Math.round(y)};
  }).sort((a,b)=>a.y-b.y||a.x-b.x);
  for(const pile of positions)if(!atlas.draw(ctx,wharfCargoFrame(pile.cargo),pile))drawCargoPile(ctx,pile.cargo,pile.x,pile.y);
}

/** A station has a separate 80-unit stockpile for each land cargo,
 * not the wharf's shared 120-unit capacity. Render only stored inventory,
 * not cargo in vehicles or adjacent producers. Same native cargo sprites. */
export function stationCargoPiles(stock:Readonly<Record<ResourceKind,number>>,warehouse=false):ResourceKind[]{
  return stockCargoPiles(stock,BULK_CARGO_KINDS.length*SIM_CONFIG.MAX_TILE_STOCKPILE*(warehouse?2:1));
}
export function drawStationStock(ctx:CanvasRenderingContext2D,tile:HexTile,position:{x:number;y:number}){
  if(tile.building!=='station')return;
  const atlas=getWaterwayAtlas();
  for(const [i,cargo] of stationCargoPiles(tile.stockpile,tile.warehouse).entries()){
    const pile={x:Math.round(position.x-12+(i%4)*8),y:Math.round(position.y+5+Math.floor(i/4)*6)};
    if(!atlas.draw(ctx,wharfCargoFrame(cargo),pile))drawCargoPile(ctx,cargo,pile.x,pile.y);
  }
}
