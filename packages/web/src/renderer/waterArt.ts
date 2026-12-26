import { listEdges, type HexTile } from '@civtransport/sim';
import { hexCorners, hexEdgeMidpoint, hexToWorld } from './geometry.js';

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

/** Original compact wooden dock, with planks facing the actual water edge. */
export function drawWharf(ctx:CanvasRenderingContext2D,tile:HexTile) {
  if(tile.building!=='wharf'||tile.dockEdge===undefined)return;
  const p=hexToWorld(tile.q,tile.r,tile.elevation);
  const e=hexEdgeMidpoint(p.x,p.y,tile.dockEdge);
  const dx=e.x-p.x,dy=e.y-p.y,n=Math.hypot(dx,dy);
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.atan2(dy,dx));
  ctx.fillStyle='#513b29';ctx.fillRect(5,-6,n+5,12);ctx.fillStyle='#c99353';ctx.fillRect(7,-4,n+1,8);
  ctx.fillStyle='#83552e';for(let i=8;i<n+6;i+=4)ctx.fillRect(i,-4,1,8);
  ctx.fillStyle='#432d20';ctx.fillRect(n+3,-6,3,3);ctx.fillRect(n+3,3,3,3);
  ctx.restore();
}
