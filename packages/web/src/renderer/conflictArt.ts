import {directionBetween,oppositeDir,type HexCoord} from '@civtransport/sim';
import type {Point2D} from './geometry.js';
import {transportHitBounds,type TransportAtlas} from './transportArt.js';
export const conflictHitBounds=()=>{const b=transportHitBounds('runner');return {halfW:Math.max(18,b.halfW*1.25),top:Math.max(22,b.top*1.25),bottom:b.bottom*1.25};};
type Pose={pos:HexCoord;nextPos?:HexCoord;progress:number;entry:number};
/** Military variants preserve the Piskel runner's actual directional frames.
 * A red triangular pennant identifies the scout independently of hue. */
export function drawConflictPerson(ctx:CanvasRenderingContext2D,g:Pose,p:Point2D,role:'scout'|'city'|'rebel',atlas:Pick<TransportAtlas,'draw'>,selected=false){
  const direction=g.nextPos?directionBetween(g.pos,g.nextPos):g.entry>=0?oppositeDir(g.entry):0;
  if(selected){ctx.save();ctx.strokeStyle='#ffe074';ctx.beginPath();ctx.ellipse(p.x,p.y,18,6,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
  const drawn=atlas.draw(ctx,{kind:'runner',position:p,direction,loaded:role!=='scout',phase:g.nextPos?Math.floor(g.progress*12)%4:0,scale:1.25,moving:!!g.nextPos});
  ctx.save();ctx.translate(Math.round(p.x),Math.round(p.y));
  if(!drawn){ctx.fillStyle='#a33028';ctx.fillRect(-3,-13,6,3);ctx.fillStyle='#c8a58d';ctx.fillRect(-2,-10,4,4);ctx.fillStyle='#545bb1';ctx.fillRect(-3,-6,6,4);ctx.fillStyle='#694c22';ctx.fillRect(-3,-2,2,3);ctx.fillRect(1,-2,2,3);}
  if(role!=='scout'){
    // Original runner silhouette, small equipment overlay at body scale.
    ctx.fillStyle='#373a3d';ctx.fillRect(-4,-15,8,3);
    ctx.fillStyle=role==='city'?'#6c9da3':'#a45d43';ctx.fillRect(-7,-9,5,6);
    ctx.fillStyle='#d5b88b';ctx.fillRect(-6,-8,1,4);
  }
  ctx.fillStyle='#372c25';ctx.fillRect(8,-20,2,14);
  ctx.fillStyle=role==='city'?'#6ec1de':'#d36a4d';
  if(role==='scout'){ctx.beginPath();ctx.moveTo(10,-20);ctx.lineTo(18,-17);ctx.lineTo(10,-14);ctx.fill();}
  else if(role==='city'){ctx.fillRect(10,-20,8,6);ctx.fillStyle='#f2e4b5';ctx.fillRect(13,-20,2,6);}
  else {ctx.fillRect(10,-20,7,3);ctx.fillRect(10,-14,7,3);}
  ctx.restore();
}
