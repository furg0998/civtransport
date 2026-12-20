import {
  CARGO_DEFS,
  directionBetween,
  hexKey,
  type HexTile,
  type Vehicle,
} from '@civtransport/sim';
import { sampleVehicleWorldPos } from './geometry.js';

/**
 * Draws an animated Settlers-style miniature transporter sprite
 * (Runner, Pack Donkey, Pack Horse, or Horse & Cart) with directional facing,
 * 4-frame walk bob, ground shadow, and visible cargo pack.
 */
export function drawVehicleSprite(
  ctx: CanvasRenderingContext2D,
  vehicle: Vehicle,
  tiles: Map<string, HexTile>,
  timeSec: number,
  isSelected: boolean
): { x: number; y: number } {
  const tileA = tiles.get(hexKey(vehicle.pos));
  if (!tileA) return { x: 0, y: 0 };

  const tileB = vehicle.nextPos ? tiles.get(hexKey(vehicle.nextPos)) ?? null : null;
  const dir =
    tileB && vehicle.nextPos
      ? directionBetween(vehicle.pos, vehicle.nextPos)
      : vehicle.facingDir;

  const pos = sampleVehicleWorldPos(tileA, tileB, dir, vehicle.edgeProgress);
  const isMoving = vehicle.state === 'to_origin' || vehicle.state === 'to_destination';
  const facingLeft = vehicle.facingDir === 2 || vehicle.facingDir === 3 || vehicle.facingDir === 4;

  // 4-frame walk cycle phase
  const strideFreq = vehicle.kind === 'horse' ? 11 : vehicle.kind === 'runner' ? 12 : 8.5;
  const phase = isMoving ? timeSec * strideFreq + vehicle.id.length : 0;
  const bob = isMoving ? Math.abs(Math.sin(phase)) * 1.8 : 0;
  const legSwing = isMoving ? Math.sin(phase) * 2.5 : 0;

  ctx.save();
  ctx.translate(pos.x, pos.y);

  // Selection halo
  if (isSelected) {
    ctx.strokeStyle = '#ffdf6b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 2, 13, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Subtle trailing dust puff when moving
  if (isMoving && Math.sin(phase * 0.5) > 0.4) {
    const dustX = facingLeft ? 8 : -8;
    ctx.fillStyle = 'rgba(218, 198, 158, 0.45)';
    ctx.beginPath();
    ctx.arc(dustX, 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft ground shadow
  ctx.fillStyle = 'rgba(20, 24, 16, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, 3, vehicle.kind === 'horse_cart' ? 11 : 6.5, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  if (facingLeft) ctx.scale(-1, 1);
  ctx.translate(0, -bob);

  const cargoColor =
    vehicle.cargoKind && vehicle.cargoAmount > 0
      ? CARGO_DEFS[vehicle.cargoKind].color
      : null;

  switch (vehicle.kind) {
    case 'runner':
      drawRunner(ctx, legSwing, cargoColor);
      break;
    case 'donkey':
      drawDonkey(ctx, legSwing, cargoColor);
      break;
    case 'horse':
      drawHorse(ctx, legSwing, cargoColor);
      break;
    case 'horse_cart':
      drawHorseCart(ctx, legSwing, phase, cargoColor);
      break;
  }

  ctx.restore();
  return pos;
}

function drawRunner(
  ctx: CanvasRenderingContext2D,
  legSwing: number,
  cargoColor: string | null
): void {
  // Legs
  ctx.strokeStyle = '#3b2d22';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -3);
  ctx.lineTo(legSwing, 2);
  ctx.moveTo(0, -3);
  ctx.lineTo(-legSwing, 2);
  ctx.stroke();

  // Tunic torso
  ctx.fillStyle = '#3a6ea5';
  ctx.fillRect(-2.5, -9, 5, 6);

  // Head
  ctx.fillStyle = '#f2caa0';
  ctx.beginPath();
  ctx.arc(0.5, -11, 2.3, 0, Math.PI * 2);
  ctx.fill();

  // Backpack / cargo bundle
  if (cargoColor) {
    ctx.fillStyle = cargoColor;
    ctx.beginPath();
    ctx.arc(-3.5, -7.5, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDonkey(
  ctx: CanvasRenderingContext2D,
  legSwing: number,
  cargoColor: string | null
): void {
  // Animated legs
  ctx.strokeStyle = '#4f4a45';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-3.5, -3);
  ctx.lineTo(-3.5 + legSwing, 2.5);
  ctx.moveTo(-1.5, -3);
  ctx.lineTo(-1.5 - legSwing, 2.5);
  ctx.moveTo(2.5, -3);
  ctx.lineTo(2.5 - legSwing, 2.5);
  ctx.moveTo(4.5, -3);
  ctx.lineTo(4.5 + legSwing, 2.5);
  ctx.stroke();

  // Body (warm grey-brown donkey)
  ctx.fillStyle = '#8b8378';
  ctx.beginPath();
  ctx.ellipse(0, -5.5, 6.2, 3.3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Neck & head
  ctx.fillStyle = '#7e766c';
  ctx.beginPath();
  ctx.ellipse(6.2, -8.5, 3, 2.2, 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Signature long donkey ears!
  ctx.strokeStyle = '#635c54';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(5.2, -10);
  ctx.lineTo(4.2, -14.2);
  ctx.moveTo(6.4, -10);
  ctx.lineTo(6.8, -14);
  ctx.stroke();

  // Tail
  ctx.strokeStyle = '#524b44';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-6, -6);
  ctx.lineTo(-8.5, -3.5);
  ctx.stroke();

  // Saddle blanket / filled cargo pannier
  ctx.fillStyle = cargoColor ?? '#b85c38';
  ctx.fillRect(-3.2, -9.2, 6, 3.8);
  if (cargoColor) {
    ctx.strokeStyle = '#3b2b1d';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-3.2, -9.2, 6, 3.8);
  }
}

function drawHorse(
  ctx: CanvasRenderingContext2D,
  legSwing: number,
  cargoColor: string | null
): void {
  // Legs
  ctx.strokeStyle = '#5c331c';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-4, -3);
  ctx.lineTo(-4 + legSwing * 1.2, 2.5);
  ctx.moveTo(-1.5, -3);
  ctx.lineTo(-1.5 - legSwing * 1.2, 2.5);
  ctx.moveTo(3, -3);
  ctx.lineTo(3 - legSwing * 1.2, 2.5);
  ctx.moveTo(5, -3);
  ctx.lineTo(5 + legSwing * 1.2, 2.5);
  ctx.stroke();

  // Chestnut body
  ctx.fillStyle = '#9c522b';
  ctx.beginPath();
  ctx.ellipse(0.5, -6, 7.2, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Arched neck & head
  ctx.fillStyle = '#874421';
  ctx.beginPath();
  ctx.moveTo(5, -7);
  ctx.lineTo(8.5, -13);
  ctx.lineTo(11, -11);
  ctx.lineTo(7.5, -5.5);
  ctx.closePath();
  ctx.fill();

  // Flowing dark mane & tail
  ctx.strokeStyle = '#2e1a10';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-6.5, -6.5);
  ctx.quadraticCurveTo(-10, -5, -9.5, -1.5);
  ctx.stroke();

  // Cargo pack
  ctx.fillStyle = cargoColor ?? '#d4a348';
  ctx.fillRect(-3, -10, 6.5, 4);
}

function drawHorseCart(
  ctx: CanvasRenderingContext2D,
  legSwing: number,
  phase: number,
  cargoColor: string | null
): void {
  // Cart bed (behind horse)
  ctx.fillStyle = '#8a5d36';
  ctx.fillRect(-13, -10, 11, 6.5);
  ctx.strokeStyle = '#4e331b';
  ctx.lineWidth = 1;
  ctx.strokeRect(-13, -10, 11, 6.5);

  // Cargo piled high in cart!
  if (cargoColor) {
    ctx.fillStyle = cargoColor;
    ctx.beginPath();
    ctx.roundRect(-12, -14.5, 9, 5, 2);
    ctx.fill();
    ctx.strokeStyle = '#382616';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // Rotating wooden wheel
  ctx.save();
  ctx.translate(-7.5, -1.5);
  ctx.rotate(phase * 0.5);
  ctx.strokeStyle = '#52341c';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-3.5, 0);
  ctx.lineTo(3.5, 0);
  ctx.moveTo(0, -3.5);
  ctx.lineTo(0, 3.5);
  ctx.stroke();
  ctx.restore();

  // Shaft connecting cart to horse
  ctx.strokeStyle = '#593b21';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-2, -6);
  ctx.lineTo(5, -6.5);
  ctx.stroke();

  // Pulling horse in front
  ctx.save();
  ctx.translate(6, 0);
  ctx.scale(0.85, 0.85);
  drawHorse(ctx, legSwing, null);
  ctx.restore();
}
