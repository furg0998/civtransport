import type { Expedition } from '@civtransport/sim';
import type { Point2D } from './geometry.js';

/** Original two-person pixel-art walking party; blue pennant for scouts,
 * ochre luggage and green pennant for families. No vehicle atlas reuse. */
export function drawExpedition(ctx:CanvasRenderingContext2D,g:Expedition,pos:Point2D,selected:boolean,time:number):void {
  const x=Math.round(pos.x), y=Math.round(pos.y), scale=1.5;
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
  ctx.fillStyle='#283b2c77';ctx.fillRect(-9,-2,19,4);
  if(selected){ctx.strokeStyle='#ffdc72';ctx.lineWidth=1;ctx.strokeRect(-12,-21,25,24);}
  const bob=g.nextPos&&g.status!=='stranded'?Math.floor(time*6)%2:0;
  const colors=g.kind==='adventurer'?['#315d87','#7caacf']:['#725032','#ba8952'];
  for(const [i,dx] of [-6,3].entries()){
    const dy=i?bob:1-bob;
    ctx.fillStyle='#352b26';ctx.fillRect(dx, -13+dy,5,12);
    ctx.fillStyle='#e6b582';ctx.fillRect(dx+1,-13+dy,3,3);
    ctx.fillStyle=colors[i];ctx.fillRect(dx,-10+dy,5,6);
    ctx.fillStyle='#3a3029';ctx.fillRect(dx,-4+dy,2,4);ctx.fillRect(dx+3,-4+dy,2,3);
    ctx.fillStyle='#9b7145';ctx.fillRect(dx-2,-9+dy,2,5);
    ctx.fillStyle='#e6ca9a';ctx.fillRect(dx,-15+dy,5,2);
  }
  ctx.fillStyle='#775334';ctx.fillRect(9,-22,1,18);
  ctx.fillStyle=g.status==='stranded'?'#cb5a49':g.kind==='adventurer'?'#68b8de':'#a5c46e';
  ctx.fillRect(10,-22,6,3);ctx.fillRect(10,-19,4,2);
  if(g.kind==='settler'){ctx.fillStyle='#d4b37f';ctx.fillRect(-3,-6,5,4);ctx.fillStyle='#674c34';ctx.fillRect(-2,-7,3,1);}
  ctx.restore();
}
