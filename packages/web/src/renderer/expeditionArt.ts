import { directionBetween, oppositeDir, type Expedition } from '@civtransport/sim';
import type { Point2D } from './geometry.js';
import { transportHitBounds, type PixelTransportOptions, type TransportAtlas } from './transportArt.js';
import type { VehicleHitBounds } from './sprites.js';

/** Represent five explorers with two people, ten settlers with three.
 * Reuse the actual Piskel runner frames, including the original loaded satchel.
 * Individual figures are a little larger than the normal courier, not giants. */
const FORMS={
  adventurer:{scale:1.25,offsets:[[-7,2],[7,-2]],flagX:12,flagY:-14,color:'#6ec1de'},
  settler:{scale:1.25,offsets:[[-10,1],[1,-6],[11,4]],flagX:16,flagY:-16,color:'#a8c76f'}
} as const;
type ExpeditionPose=Pick<Expedition,'kind'|'pos'|'nextPos'|'entry'|'progress'|'status'|'playerOwned'>;

export function expeditionParty(g:ExpeditionPose,pos:Point2D):PixelTransportOptions[] {
  const form=FORMS[g.kind];
  const direction=g.nextPos?directionBetween(g.pos,g.nextPos):g.entry>=0?oppositeDir(g.entry):0;
  const moving=!!g.nextPos&&g.status!=='stranded';
  // Walking cadence follows accepted edge progress, not wall time. Three
  // complete cycles per edge keep the gait continuous at tile boundaries.
  const phase=Math.floor(Math.max(0,Math.min(1,g.progress))*3*4)%4;
  return form.offsets.map<PixelTransportOptions>(([dx,dy],i)=>({
    kind:'runner',position:{x:Math.round(pos.x+dx),y:Math.round(pos.y+dy)},direction,
    loaded:g.kind==='settler'||i===1,phase:moving?(phase+i)%4:0,scale:form.scale,moving
  })).sort((a,b)=>a.position.y-b.position.y);
}

/** Match the party's actual world footprint, including its pennant. */
export function expeditionHitBounds(kind:Expedition['kind']):VehicleHitBounds {
  const form=FORMS[kind],base=transportHitBounds('runner');
  return {
    halfW:Math.max(...form.offsets.map(([dx])=>Math.abs(dx)+base.halfW*form.scale),form.flagX+6),
    top:Math.max(...form.offsets.map(([,dy])=>-dy+base.top*form.scale),-form.flagY),
    bottom:Math.max(...form.offsets.map(([,dy])=>dy+base.bottom*form.scale)),
  };
}

function fallbackRunner(ctx:CanvasRenderingContext2D,member:PixelTransportOptions):void {
  // Asset-failure fallback only, using the original runner silhouette/palette.
  const p=member.position,scale=1.5*(member.scale??1);
  ctx.save();ctx.translate(p.x,p.y);ctx.scale(scale,scale);
  ctx.fillStyle='#a33028';ctx.fillRect(-2,-6,3,1);
  ctx.fillStyle='#c8a58d';ctx.fillRect(-2,-5,3,1);
  ctx.fillStyle='#545bb1';ctx.fillRect(-2,-4,4,2);
  ctx.fillStyle='#694c22';ctx.fillRect(-2,-2,1,2);ctx.fillRect(1,-2,1,2);
  if(member.loaded){ctx.fillStyle='#b88a4f';ctx.fillRect(-3,-4,1,3);}
  ctx.restore();
}

export function drawExpedition(ctx:CanvasRenderingContext2D,g:ExpeditionPose,pos:Point2D,selected:boolean,atlas:Pick<TransportAtlas,'draw'>):void {
  const form=FORMS[g.kind],members=expeditionParty(g,pos);
  ctx.save();
  if(selected){
    const b=expeditionHitBounds(g.kind);
    ctx.strokeStyle='#ffdf6b';ctx.lineWidth=1;
    ctx.beginPath();ctx.ellipse(pos.x,pos.y,b.halfW+2,Math.max(4,b.bottom+3),0,0,Math.PI*2);ctx.stroke();
  }
  for(const member of members)if(!atlas.draw(ctx,member))fallbackRunner(ctx,member);
  const x=Math.round(pos.x+form.flagX),y=Math.round(pos.y+form.flagY);
  ctx.fillStyle='#604832';ctx.fillRect(x,y,1,12);
  ctx.fillStyle=g.status==='stranded'?'#cb5a49':g.playerOwned?'#f1bd43':form.color;
  ctx.fillRect(x+1,y,5,3);ctx.fillRect(x+1,y+3,3,1);
  ctx.restore();
}
