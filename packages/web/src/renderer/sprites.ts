import { CARGO_DEFS,
  type ResourceKind,
  type Vehicle,
  type VehicleKind,
} from '@civtransport/sim';
import { bargePixelBounds } from './waterwayAtlas.js';

export interface TransporterSpriteOptions {
  kind: VehicleKind;
  cargoKind: ResourceKind | null;
  facingLeft: boolean;
  isMoving: boolean;
  timeSec: number;
  phaseOffset?: number;
  scale?: number;
  isSelected?: boolean;
  showDust?: boolean;
}

export interface VehicleHitBounds {
  halfW: number;
  top: number;
  bottom: number;
}

const VEHICLE_HIT_BOUNDS: Record<VehicleKind, VehicleHitBounds> = {
  runner: { halfW: 10, top: 22, bottom: 5 },
  donkey: { halfW: 15, top: 24, bottom: 5 },
  horse: { halfW: 17, top: 25, bottom: 5 },
  horse_cart: { halfW: 26, top: 25, bottom: 5 },
  barge: bargePixelBounds,
  sailboat:{...bargePixelBounds,top:32},
  handcart:{halfW:18,top:21,bottom:5},
  ox_cart: { halfW: 28, top: 26, bottom: 5 },
};

export function getVehicleHitBounds(kind: VehicleKind): VehicleHitBounds {
  return VEHICLE_HIT_BOUNDS[kind];
}

const OUTLINE = '#231811';

/**
 * Draws an animated Settlers-style miniature transporter sprite
 * (Human Runner, Pack Donkey, Pack Horse, or Horse & Cart) on the live world map.
 */
export function drawVehicleSprite(
  ctx: CanvasRenderingContext2D,
  vehicle: Vehicle,
  timeSec: number,
  isSelected: boolean,
  pos: { x: number; y: number },
  facingDir = vehicle.facingDir,
): { x: number; y: number } {
  const isMoving = vehicle.state === 'to_origin' || vehicle.state === 'to_destination';
  const facingLeft = facingDir === 2 || facingDir === 3 || facingDir === 4;
  const activeCargo = vehicle.cargoKind && vehicle.cargoAmount > 0 ? vehicle.cargoKind : null;

  ctx.save();
  ctx.translate(pos.x, pos.y);
  drawTransporterSprite(ctx, {
    kind: vehicle.kind,
    cargoKind: activeCargo,
    facingLeft,
    isMoving,
    timeSec,
    phaseOffset: vehicle.id.length * 1.37,
    scale: 1.0,
    isSelected,
    showDust: true,
  });
  ctx.restore();

  return pos;
}

/**
 * Standalone transporter renderer shared by the world map and the close-up Sprite Viewer.
 * Origin (0, 0) is the ground contact point directly beneath the transporter.
 */
export function drawTransporterSprite(
  ctx: CanvasRenderingContext2D,
  opts: TransporterSpriteOptions
): void {
  const {
    kind,
    cargoKind,
    facingLeft,
    isMoving,
    timeSec,
    phaseOffset = 0,
    scale = 1,
    isSelected = false,
    showDust = true,
  } = opts;

  const strideFreq =
    kind === 'runner'
      ? 11.5
      : kind === 'horse'
        ? 10.5
        : kind === 'horse_cart'
          ? 8.5
          : kind === 'ox_cart'
            ? 6.0
            : 8.0;

  const phase = isMoving ? timeSec * strideFreq + phaseOffset : 0;
  const idleBreath = isMoving ? 0 : Math.sin(timeSec * 2.4 + phaseOffset) * 0.35;
  const bob = isMoving
    ? Math.abs(Math.sin(phase)) *
      (kind === 'horse_cart' ? 1.1 : kind === 'ox_cart' ? 0.8 : kind === 'horse' ? 2.1 : 1.7)
    : 0;
  const legSwing = isMoving ? Math.sin(phase) : 0;
  const headNod = isMoving
    ? Math.sin(phase * 2 - 0.5) * 0.8
    : Math.sin(timeSec * 1.8 + phaseOffset) * 0.45;
  const tailSway = Math.sin(timeSec * (isMoving ? 6 : 2.6) + phaseOffset) * 1.4;

  ctx.save();
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Selection halo
  if (isSelected) {
    const rx =
      kind === 'horse_cart' || kind === 'ox_cart'
        ? kind === 'ox_cart'
          ? 27
          : 25
        : kind === 'horse'
          ? 16
          : kind === 'donkey'
            ? 14
            : 11;
    const ry = kind === 'horse_cart' || kind === 'ox_cart' ? 9 : 6.5;
    ctx.strokeStyle = '#ffdf6b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 2, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Soft ground shadow
  ctx.fillStyle = 'rgba(18, 22, 14, 0.38)';
  ctx.beginPath();
  if (kind === 'horse_cart' || kind === 'ox_cart') {
    ctx.ellipse(-11, 2.5, 13, 4.2, 0, 0, Math.PI * 2);
    ctx.ellipse(11, 2.5, 11, 3.8, 0, 0, Math.PI * 2);
  } else {
    const sx = kind === 'horse' ? 12.5 : kind === 'donkey' ? 10.5 : 6.8;
    const sy = kind === 'runner' ? 3.0 : 3.8;
    ctx.ellipse(0, 2.5, sx, sy, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  // Subtle trailing dust puffs while moving
  if (showDust && isMoving) {
    const puffPhase = (phase * 0.35) % 1;
    const dirSign = facingLeft ? 1 : -1;
    const baseDist = kind === 'horse_cart' || kind === 'ox_cart' ? 21 : kind === 'horse' ? 11 : 8;
    const px = dirSign * (baseDist + puffPhase * 7);
    const py = 1.5 - puffPhase * 3.5;
    const alpha = Math.max(0, (1 - puffPhase) * 0.45);
    ctx.fillStyle = `rgba(222, 204, 168, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, py, 2.2 + puffPhase * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  if (facingLeft) ctx.scale(-1, 1);

  switch (kind) {
    case 'handcart':
      ctx.fillStyle='#805936';ctx.fillRect(-13,-6,13,7);
      ctx.fillStyle='#3f3932';ctx.fillRect(-10,0,5,5);
      drawRunner(ctx,legSwing,idleBreath,isMoving,cargoKind);break;
    case 'runner':
      ctx.translate(0, -bob);
      drawRunner(ctx, legSwing, idleBreath, isMoving, cargoKind);
      break;
    case 'donkey':
      ctx.translate(0, -bob);
      drawDonkey(ctx, legSwing, headNod, tailSway, idleBreath, cargoKind);
      break;
    case 'horse':
      ctx.translate(0, -bob);
      drawHorse(ctx, legSwing, headNod, tailSway, idleBreath, cargoKind, false);
      break;
    case 'horse_cart':
      drawHorseCart(ctx, legSwing, phase, bob, headNod, tailSway, idleBreath, cargoKind);
      break;
    case 'ox_cart':
      drawOxCart(ctx, legSwing, phase, bob, headNod, tailSway, idleBreath, cargoKind);
      break;
  }

  ctx.restore();
}

/* ============================================================================
 * 1. HUMAN RUNNER — Nimble medieval courier with cap, tunic, boots & back pack
 * ========================================================================== */
function drawRunner(
  ctx: CanvasRenderingContext2D,
  legSwing: number,
  idleBreath: number,
  isMoving: boolean,
  cargoKind: ResourceKind | null
): void {
  const stride = legSwing * 4.2;
  const armSwing = -legSwing * 3.6;
  const lean = isMoving ? 0.09 : 0;

  ctx.save();
  ctx.rotate(lean);

  // Far leg & boot
  drawRunnerLeg(ctx, -0.5, -5.5, -stride, '#463425', '#342013');

  // Far arm (behind torso)
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(1.2, -11.2);
  ctx.lineTo(1.8 + armSwing * 0.9, -6.5);
  ctx.stroke();
  ctx.strokeStyle = '#255280';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(1.2, -11.2);
  ctx.lineTo(1.8 + armSwing * 0.9, -6.5);
  ctx.stroke();

  // Back pack / cargo bundle behind torso
  drawRunnerCargo(ctx, cargoKind, idleBreath);

  // Near leg & boot
  drawRunnerLeg(ctx, 0.5, -5.5, stride, '#634b36', '#4c2f1b');

  // Cobalt medieval tunic torso
  ctx.save();
  ctx.translate(0, idleBreath * 0.5);
  ctx.fillStyle = '#326da8';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-3.4, -12.6);
  ctx.lineTo(3.4, -12.6);
  ctx.lineTo(4.0, -5.2);
  ctx.lineTo(-3.8, -5.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Tunic front highlight
  ctx.fillStyle = '#5290cc';
  ctx.beginPath();
  ctx.moveTo(0.2, -12.0);
  ctx.lineTo(2.8, -12.0);
  ctx.lineTo(3.2, -6.0);
  ctx.lineTo(0.4, -6.0);
  ctx.closePath();
  ctx.fill();

  // Leather belt & brass buckle
  ctx.fillStyle = '#4e2f19';
  ctx.fillRect(-3.6, -8.0, 7.4, 1.5);
  ctx.fillStyle = '#edc153';
  ctx.fillRect(0.6, -8.1, 1.7, 1.7);

  // Shoulder pack strap
  ctx.strokeStyle = '#5c371d';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-2.0, -12.5);
  ctx.lineTo(1.6, -7.8);
  ctx.stroke();

  // Head
  ctx.fillStyle = '#f2c598';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.arc(0.8, -15.4, 3.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cheek & crisp eye
  ctx.fillStyle = 'rgba(214, 112, 88, 0.35)';
  ctx.beginPath();
  ctx.arc(2.2, -14.7, 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1e1510';
  ctx.beginPath();
  ctx.arc(2.3, -15.7, 0.6, 0, Math.PI * 2);
  ctx.fill();

  // Jaunty terracotta courier cap with gold trim & small feather
  ctx.fillStyle = '#bc4a35';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(-2.8, -16.3);
  ctx.quadraticCurveTo(0.5, -20.5, 4.2, -16.6);
  ctx.lineTo(3.2, -15.8);
  ctx.quadraticCurveTo(0.5, -16.8, -2.6, -15.7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Feather tucked in cap
  ctx.strokeStyle = '#f3d46a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-1.2, -17.6);
  ctx.quadraticCurveTo(-3.2, -19.8, -4.4, -19.2);
  ctx.stroke();

  // Near swinging arm & hand
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-0.4, -11.4);
  ctx.lineTo(-0.4 - armSwing, -6.8);
  ctx.stroke();
  ctx.strokeStyle = '#4784be';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(-0.4, -11.4);
  ctx.lineTo(-0.4 - armSwing, -6.8);
  ctx.stroke();
  ctx.fillStyle = '#f2c598';
  ctx.beginPath();
  ctx.arc(-0.4 - armSwing, -6.5, 1.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

function drawRunnerLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  offsetX: number,
  pantColor: string,
  bootColor: string
): void {
  const footX = hipX + offsetX;
  const footY = 1.2 - Math.abs(offsetX) * 0.18;
  const kneeX = (hipX + footX) * 0.5 + 0.9;
  const kneeY = (hipY + footY) * 0.5;

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(kneeX, kneeY);
  ctx.lineTo(footX, footY);
  ctx.stroke();

  ctx.strokeStyle = pantColor;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(kneeX, kneeY);
  ctx.stroke();

  ctx.strokeStyle = bootColor;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(kneeX, kneeY);
  ctx.lineTo(footX, footY);
  ctx.lineTo(footX + 1.5, footY);
  ctx.stroke();
}

function drawGenericCargo(ctx: CanvasRenderingContext2D, cargo: ResourceKind, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = CARGO_DEFS[cargo].color;
  ctx.fillRect(x,y,w,h);
  ctx.strokeStyle = '#765136';
  ctx.lineWidth = .9;
  ctx.strokeRect(x,y,w,h);
  ctx.fillStyle = '#d9be88';
  ctx.fillRect(x,y,w,1);
}

function drawRunnerCargo(
  ctx: CanvasRenderingContext2D,
  cargoKind: ResourceKind | null,
  idleBreath: number
): void {
  ctx.save();
  ctx.translate(-4.6, -9.8 + idleBreath * 0.5);

  if (!cargoKind) {
    // Empty courier satchel / wooden carrying frame
    ctx.fillStyle = '#8b5930';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.roundRect(-2.4, -2.2, 3.6, 5.2, 1.2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#d8b06a';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-2.0, -0.3);
    ctx.lineTo(0.8, -0.3);
    ctx.stroke();
  } else if (cargoKind === 'food') {
    // Bulging burlap grain sack with wheat stalks
    drawGrainSack(ctx, -1.2, 0.2, 4.0, 5.0);
    drawWheatTuft(ctx, -1.4, -4.6, 0.85);
  } else if (cargoKind === 'wood') {
    // Wooden hod with 3 lashed logs showing pale cut ends
    drawLogBundle(ctx, -1.4, 0, 3, 1.7);
  } else if (cargoKind === 'stone') {
    // Wooden frame with chiseled grey stone blocks
    ctx.fillStyle = '#7c512c';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 0.9;
    ctx.fillRect(-3.6, 1.8, 5.0, 1.8);
    ctx.strokeRect(-3.6, 1.8, 5.0, 1.8);
    drawStoneBlock(ctx, -3.5, -1.4, 3.4, 3.2);
    drawStoneBlock(ctx, -0.5, -1.0, 2.8, 2.8);
    drawStoneBlock(ctx, -2.4, -4.2, 3.3, 3.0);
  } else if (cargoKind === 'mail') {
    // Leather courier satchel stuffed with sealed letters
    drawMailSatchel(ctx, -3.8, -2.4, 5.4, 4.4);
    drawLetters(ctx, -1.2, -2.2, 0.62);
  } else {
    drawGenericCargo(ctx, cargoKind, -3.6, -3, 5, 5);
  }

  ctx.restore();
}

/* ============================================================================
 * 2. PACK DONKEY — Stocky grey donkey, big V-shaped ears, pale muzzle, panniers
 * ========================================================================== */
function drawDonkey(
  ctx: CanvasRenderingContext2D,
  legSwing: number,
  headNod: number,
  tailSway: number,
  idleBreath: number,
  cargoKind: ResourceKind | null
): void {
  const s = legSwing * 3.1;

  // Far legs (darker grey)
  drawAnimalLeg(ctx, -5.2, -5.2, -5.2 + s, 1.8, '#666059', '#2b2622', 2.4);
  drawAnimalLeg(ctx, 4.2, -5.2, 4.2 - s, 1.8, '#666059', '#2b2622', 2.4);

  // Tufted donkey tail
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-8.6, -8.8);
  ctx.quadraticCurveTo(-11.4, -7.2 + tailSway * 0.35, -11.8, -3.6 + tailSway * 0.5);
  ctx.stroke();
  ctx.strokeStyle = '#766f67';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-8.6, -8.8);
  ctx.quadraticCurveTo(-11.4, -7.2 + tailSway * 0.35, -11.8, -3.6 + tailSway * 0.5);
  ctx.stroke();
  // Dark tail tuft
  ctx.fillStyle = '#3b3530';
  ctx.beginPath();
  ctx.ellipse(-11.9, -3.2 + tailSway * 0.5, 1.3, 1.8, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Plump rounded donkey barrel body
  ctx.save();
  ctx.translate(0, idleBreath * 0.4);
  ctx.fillStyle = '#8e877e';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.ellipse(-0.4, -8.2, 8.8, 4.9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Pale cream-grey underbelly
  ctx.fillStyle = '#cfc9be';
  ctx.beginPath();
  ctx.ellipse(-0.4, -5.1, 6.2, 1.9, 0, 0, Math.PI);
  ctx.fill();

  // Warm upper back highlight
  ctx.fillStyle = '#a8a198';
  ctx.beginPath();
  ctx.ellipse(-0.8, -10.4, 6.0, 1.8, -0.05, 0, Math.PI * 2);
  ctx.fill();

  // Subtle dark donkey dorsal/shoulder cross stripe
  ctx.strokeStyle = '#5c554e';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(2.4, -12.4);
  ctx.lineTo(2.8, -7.6);
  ctx.stroke();

  // Near legs (lighter grey)
  drawAnimalLeg(ctx, -6.5, -5.0, -6.5 - s, 2.0, '#857e76', '#2b2622', 2.5);
  drawAnimalLeg(ctx, 5.4, -5.0, 5.4 + s, 2.0, '#857e76', '#2b2622', 2.5);

  // Thick short neck & head
  ctx.save();
  ctx.translate(6.6, -10.2 + headNod * 0.55);

  // Neck
  ctx.fillStyle = '#888178';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-2.4, 1.8);
  ctx.lineTo(-0.4, -4.4);
  ctx.lineTo(3.2, -3.2);
  ctx.lineTo(1.8, 3.0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Bristly upright dark mane tufts
  ctx.strokeStyle = '#3e3832';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-1.8, -1.6);
  ctx.lineTo(-2.8, -2.8);
  ctx.moveTo(-1.1, -3.2);
  ctx.lineTo(-2.2, -4.4);
  ctx.moveTo(-0.3, -4.2);
  ctx.lineTo(-1.1, -5.6);
  ctx.stroke();

  // Signature HUGE V-shaped donkey ears!
  // Far ear
  ctx.fillStyle = '#756e66';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(0.8, -4.4);
  ctx.lineTo(2.9, -11.4);
  ctx.lineTo(4.0, -10.9);
  ctx.lineTo(2.6, -4.0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Near ear (angled slightly back to make a clear V silhouette)
  ctx.fillStyle = '#8e877e';
  ctx.beginPath();
  ctx.moveTo(-0.2, -4.2);
  ctx.lineTo(-2.6, -11.6);
  ctx.lineTo(-0.9, -11.9);
  ctx.lineTo(1.5, -4.3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Warm pink-tan inner ear
  ctx.fillStyle = '#cda292';
  ctx.beginPath();
  ctx.moveTo(-0.2, -5.2);
  ctx.lineTo(-1.7, -10.5);
  ctx.lineTo(-0.9, -10.6);
  ctx.lineTo(0.7, -5.2);
  ctx.closePath();
  ctx.fill();

  // Boxy donkey head
  ctx.fillStyle = '#8a837a';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-0.6, -4.6);
  ctx.lineTo(3.4, -4.8);
  ctx.lineTo(6.4, -1.5);
  ctx.lineTo(5.6, 0.7);
  ctx.lineTo(1.2, 0.4);
  ctx.lineTo(-0.8, -1.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Pale creamy muzzle (classic donkey feature)
  ctx.fillStyle = '#ded7cb';
  ctx.beginPath();
  ctx.ellipse(5.2, -0.5, 1.8, 1.35, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.85;
  ctx.stroke();

  // Nostril & gentle eye with catchlight
  ctx.fillStyle = '#332c28';
  ctx.beginPath();
  ctx.arc(5.8, -0.7, 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1b1612';
  ctx.beginPath();
  ctx.arc(2.5, -3.1, 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(2.75, -3.35, 0.3, 0, Math.PI * 2);
  ctx.fill();

  // Leather halter
  ctx.strokeStyle = '#6b3d1e';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(3.7, -2.5);
  ctx.lineTo(3.0, 0.4);
  ctx.moveTo(3.5, -2.2);
  ctx.lineTo(0.4, -3.4);
  ctx.stroke();

  ctx.restore();

  // Saddle blanket & pannier cargo
  drawDonkeyCargo(ctx, cargoKind);

  ctx.restore();
}

function drawDonkeyCargo(ctx: CanvasRenderingContext2D, cargoKind: ResourceKind | null): void {
  // Terracotta Settlers saddle blanket with gold trim
  ctx.fillStyle = '#b94c33';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.roundRect(-5.4, -13.1, 9.2, 6.2, 1.4);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#ebc055';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(-4.8, -7.8);
  ctx.lineTo(3.2, -7.8);
  ctx.stroke();

  // Wooden pack frame crossbars
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-3.4, -13.4);
  ctx.lineTo(-3.4, -11.4);
  ctx.moveTo(1.6, -13.4);
  ctx.lineTo(1.6, -11.4);
  ctx.stroke();

  if (!cargoKind) {
    // Empty woven leather side-pannier pocket
    ctx.fillStyle = '#8b5a32';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.roundRect(-4.0, -11.4, 6.4, 3.6, 1.0);
    ctx.fill();
    ctx.stroke();
    return;
  }

  if (cargoKind === 'food') {
    // Twin plump burlap grain sacks + wheat stalks
    drawGrainSack(ctx, -2.5, -12.8, 3.8, 4.4);
    drawGrainSack(ctx, 1.2, -12.4, 3.8, 4.4);
    drawWheatTuft(ctx, -0.6, -16.8, 0.9);
  } else if (cargoKind === 'wood') {
    // Stacked bark logs strapped on donkey's pack saddle
    drawLogBundle(ctx, -0.8, -12.6, 4, 1.75);
  } else if (cargoKind === 'stone') {
    // Heavy wooden crate with faceted grey stone blocks
    ctx.fillStyle = '#84562e';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.roundRect(-5.0, -11.8, 8.6, 4.4, 0.8);
    ctx.fill();
    ctx.stroke();
    drawStoneBlock(ctx, -4.6, -15.0, 4.1, 3.5);
    drawStoneBlock(ctx, -0.8, -15.3, 4.0, 3.8);
    drawStoneBlock(ctx, -2.8, -17.6, 3.8, 2.9);
  } else if (cargoKind === 'mail') {
    // Bulging post satchels strapped to the panniers
    drawMailSatchel(ctx, -4.6, -15.6, 4.8, 3.8);
    drawMailSatchel(ctx, -0.4, -15.0, 4.2, 3.4);
    drawLetters(ctx, -1.6, -16.0, 0.72);
  } else {
    drawGenericCargo(ctx, cargoKind, -5, -15, 9, 6);
  }
}

/* ============================================================================
 * 3. PACK HORSE — Tall, noble chestnut horse, arched neck, flowing mane & blaze
 * ========================================================================== */
function drawHorse(
  ctx: CanvasRenderingContext2D,
  legSwing: number,
  headNod: number,
  tailSway: number,
  idleBreath: number,
  cargoKind: ResourceKind | null,
  inHarness: boolean
): void {
  const s = legSwing * 4.4;

  // Far legs (darker chestnut with dark fetlocks)
  drawAnimalLeg(ctx, -6.2, -6.8, -6.2 + s, 2.0, '#723819', '#24140c', 2.4);
  drawAnimalLeg(ctx, 5.4, -6.8, 5.4 - s, 2.0, '#723819', '#24140c', 2.4);

  // Flowing dark espresso tail
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(-9.5, -11.4);
  ctx.quadraticCurveTo(-14.6, -9.8 + tailSway * 0.4, -14.2, -3.5 + tailSway * 0.7);
  ctx.stroke();
  ctx.strokeStyle = '#331c11';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-9.5, -11.4);
  ctx.quadraticCurveTo(-14.6, -9.8 + tailSway * 0.4, -14.2, -3.5 + tailSway * 0.7);
  ctx.stroke();

  ctx.save();
  ctx.translate(0, idleBreath * 0.4);

  // Sleek muscular chestnut body
  ctx.fillStyle = '#a35126';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.ellipse(-0.2, -10.5, 10.2, 4.8, -0.03, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Warm chestnut coat sheen
  ctx.fillStyle = '#c46c37';
  ctx.beginPath();
  ctx.ellipse(-1.2, -12.8, 6.8, 1.9, -0.06, 0, Math.PI * 2);
  ctx.fill();

  // Belly shadow
  ctx.fillStyle = '#7a3918';
  ctx.beginPath();
  ctx.ellipse(-0.2, -7.2, 7.0, 1.5, 0, 0, Math.PI);
  ctx.fill();

  // Near legs (tall, athletic, dark hooves)
  drawAnimalLeg(ctx, -7.6, -6.6, -7.6 - s, 2.2, '#994b22', '#24140c', 2.5);
  drawAnimalLeg(ctx, 6.6, -6.6, 6.6 + s, 2.2, '#994b22', '#24140c', 2.5);

  // Tall arched neck & refined head
  ctx.save();
  ctx.translate(7.4, -12.2 + headNod * 0.65);

  // Arched neck
  ctx.fillStyle = '#9b4c23';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(-2.6, 3.0);
  ctx.quadraticCurveTo(-1.0, -4.5, 1.4, -7.8);
  ctx.lineTo(5.0, -6.2);
  ctx.quadraticCurveTo(3.4, -1.5, 2.6, 3.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Flowing dark mane along neck crest
  ctx.fillStyle = '#2d180e';
  ctx.beginPath();
  ctx.moveTo(1.6, -7.8);
  ctx.quadraticCurveTo(-1.8, -5.5, -2.5, 0.2);
  ctx.lineTo(-0.7, 0.6);
  ctx.quadraticCurveTo(-0.2, -3.5, 2.2, -6.5);
  ctx.closePath();
  ctx.fill();

  // Small alert pointed horse ears (clearly distinct from donkey's giant ears!)
  ctx.fillStyle = '#8b411c';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.moveTo(1.6, -7.6);
  ctx.lineTo(1.1, -10.6);
  ctx.lineTo(3.0, -8.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(3.0, -7.4);
  ctx.lineTo(3.8, -10.2);
  ctx.lineTo(4.6, -7.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Refined elongated horse head
  ctx.fillStyle = '#9e4e24';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(1.6, -7.8);
  ctx.lineTo(5.2, -7.2);
  ctx.lineTo(8.5, -2.8);
  ctx.lineTo(7.4, -1.1);
  ctx.lineTo(3.0, -3.0);
  ctx.lineTo(1.0, -5.0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // White facial blaze
  ctx.strokeStyle = '#f2ece0';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(4.8, -6.7);
  ctx.lineTo(7.7, -2.8);
  ctx.stroke();

  // Crisp eye with highlight
  ctx.fillStyle = '#1b110b';
  ctx.beginPath();
  ctx.arc(4.4, -5.6, 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(4.65, -5.85, 0.3, 0, Math.PI * 2);
  ctx.fill();

  // Leather bridle & brass bit ring
  ctx.strokeStyle = '#472512';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(2.7, -6.8);
  ctx.lineTo(6.4, -2.6);
  ctx.moveTo(5.7, -3.8);
  ctx.lineTo(7.2, -1.8);
  ctx.stroke();
  ctx.fillStyle = '#edc153';
  ctx.beginPath();
  ctx.arc(6.6, -2.3, 0.75, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Leather draft collar when pulling cart, otherwise saddle & cargo
  if (inHarness) {
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.moveTo(5.5, -14.0);
    ctx.lineTo(8.2, -8.8);
    ctx.stroke();
    ctx.strokeStyle = '#5a3219';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(5.5, -14.0);
    ctx.lineTo(8.2, -8.8);
    ctx.stroke();
    // Brass harness ring
    ctx.fillStyle = '#ecc054';
    ctx.beginPath();
    ctx.arc(6.8, -11.4, 1.1, 0, Math.PI * 2);
    ctx.fill();
  } else {
    drawHorseCargo(ctx, cargoKind);
  }

  ctx.restore();
}

function drawHorseCargo(ctx: CanvasRenderingContext2D, cargoKind: ResourceKind | null): void {
  // Royal forest-green saddlecloth with gold trim
  ctx.fillStyle = '#2d6e4e';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.roundRect(-6.2, -15.4, 10.6, 6.2, 1.5);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#ecc054';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(-5.5, -10.1);
  ctx.lineTo(3.7, -10.1);
  ctx.stroke();

  if (!cargoKind) {
    // Shaped brown leather saddle + brass stirrup
    ctx.fillStyle = '#653519';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(-4.2, -15.6);
    ctx.quadraticCurveTo(-1.0, -14.0, 2.2, -15.8);
    ctx.lineTo(2.4, -12.8);
    ctx.lineTo(-4.0, -12.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#3f2210';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-0.8, -13.0);
    ctx.lineTo(-0.8, -8.8);
    ctx.stroke();
    ctx.strokeStyle = '#e5ba52';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(-0.8, -8.2, 1.0, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }

  if (cargoKind === 'food') {
    drawGrainSack(ctx, -3.0, -15.2, 4.1, 4.6);
    drawGrainSack(ctx, 1.2, -14.8, 4.1, 4.6);
    drawWheatTuft(ctx, -0.8, -19.5, 0.95);
  } else if (cargoKind === 'wood') {
    drawLogBundle(ctx, -0.9, -15.0, 4, 1.85);
  } else if (cargoKind === 'stone') {
    ctx.fillStyle = '#7d5029';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.roundRect(-5.6, -14.2, 9.6, 4.4, 0.9);
    ctx.fill();
    ctx.stroke();
    drawStoneBlock(ctx, -5.2, -17.6, 4.4, 3.6);
    drawStoneBlock(ctx, -1.0, -17.8, 4.4, 3.8);
    drawStoneBlock(ctx, -3.1, -20.2, 4.1, 3.0);
  } else if (cargoKind === 'mail') {
    // Courier mail sacks lashed to the saddle
    drawMailSatchel(ctx, -5.6, -17.4, 5.4, 4.4);
    drawMailSatchel(ctx, -0.4, -16.6, 4.6, 3.8);
    drawLetters(ctx, -2.2, -18.4, 0.8);
  } else {
    drawGenericCargo(ctx, cargoKind, -5.6, -18, 10, 6);
  }
}

/* ============================================================================
 * 4. HORSE & CART — Heavy oak wagon, driver, rotating spoked wheels, draft horse
 * ========================================================================== */
function drawHorseCart(
  ctx: CanvasRenderingContext2D,
  legSwing: number,
  phase: number,
  bob: number,
  headNod: number,
  tailSway: number,
  idleBreath: number,
  cargoKind: ResourceKind | null
): void {
  const wheelAngle = phase * 0.65;
  const cartBounce = bob * 0.45;

  // Far wheel peeking behind cart undercarriage
  drawSpokedWheel(ctx, -11.5, -4.6, 5.2, wheelAngle + 0.4, true);

  // Pulling draft horse in front
  ctx.save();
  ctx.translate(11.5, -bob * 0.85);
  ctx.scale(0.88, 0.88);
  drawHorse(ctx, legSwing, headNod, tailSway, idleBreath, null, true);
  ctx.restore();

  // Wooden shaft connecting cart to horse collar
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-2.5, -9.2 - cartBounce);
  ctx.lineTo(17.5, -10.0 - bob * 0.7);
  ctx.stroke();
  ctx.strokeStyle = '#7e522b';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-2.5, -9.2 - cartBounce);
  ctx.lineTo(17.5, -10.0 - bob * 0.7);
  ctx.stroke();

  // Cart body & cargo
  ctx.save();
  ctx.translate(0, -cartBounce);

  // Leather reins from driver's hands to horse bridle bit ring
  ctx.strokeStyle = '#472512';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-2.0, -14.8);
  ctx.quadraticCurveTo(9.0, -12.6, 23.5, -12.7);
  ctx.stroke();

  // Cart back wall (visible inside when empty)
  ctx.fillStyle = '#5c391d';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.roundRect(-23.5, -15.4, 19.8, 8.6, 1.0);
  ctx.fill();
  ctx.stroke();

  // Cargo piled inside the cart bed (drawn behind the front slatted rail)
  drawCartCargo(ctx, cargoKind);

  // Tiny Settlers cart driver seated on the front bench
  drawCartDriver(ctx);

  // Front oak sideboard with planks & vertical stakes
  ctx.fillStyle = '#9b6738';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(-24.0, -13.2, 21.5, 7.6, 1.0);
  ctx.fill();
  ctx.stroke();

  // Horizontal plank seam & lighter top bevel
  ctx.strokeStyle = '#c48f58';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(-23.2, -12.4);
  ctx.lineTo(-3.3, -12.4);
  ctx.stroke();
  ctx.strokeStyle = '#5a381b';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-23.5, -9.4);
  ctx.lineTo(-3.0, -9.4);
  ctx.stroke();

  // Vertical wooden rib stakes & iron corner brackets
  ctx.fillStyle = '#6f4623';
  for (const sx of [-23.4, -17.6, -11.4, -4.4]) {
    ctx.fillRect(sx, -14.2, 1.6, 8.8);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 0.7;
    ctx.strokeRect(sx, -14.2, 1.6, 8.8);
  }
  // Iron corner straps
  ctx.fillStyle = '#3b4047';
  ctx.fillRect(-24.0, -13.2, 2.2, 1.8);
  ctx.fillRect(-4.6, -13.2, 2.2, 1.8);

  // Driver bench
  ctx.fillStyle = '#7e5028';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.9;
  ctx.fillRect(-6.8, -14.6, 4.6, 1.6);
  ctx.strokeRect(-6.8, -14.6, 4.6, 1.6);

  ctx.restore();

  // Large near rotating spoked wheel
  drawSpokedWheel(ctx, -14.0, -3.8, 6.0, wheelAngle, false);
}

function drawCartDriver(ctx: CanvasRenderingContext2D): void {
  // Torso (olive-brown teamster tunic)
  ctx.fillStyle = '#546b3b';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.roundRect(-6.2, -18.8, 4.2, 4.4, 1.0);
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.fillStyle = '#f1c497';
  ctx.beginPath();
  ctx.arc(-4.0, -20.5, 2.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Straw brimmed hat
  ctx.fillStyle = '#e0ba60';
  ctx.beginPath();
  ctx.ellipse(-4.0, -21.8, 3.3, 1.0, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-4.0, -22.1, 1.7, Math.PI, 0);
  ctx.fill();
  ctx.stroke();

  // Arm holding reins
  ctx.strokeStyle = '#546b3b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-3.4, -17.4);
  ctx.lineTo(-1.8, -15.0);
  ctx.stroke();
}

function drawCartCargo(ctx: CanvasRenderingContext2D, cargoKind: ResourceKind | null): void {
  if (!cargoKind) {
    // Empty interior plank ribs
    ctx.strokeStyle = '#7b502a';
    ctx.lineWidth = 0.85;
    for (let x = -21; x <= -8; x += 4.2) {
      ctx.beginPath();
      ctx.moveTo(x, -15.0);
      ctx.lineTo(x, -12.8);
      ctx.stroke();
    }
    return;
  }

  if (cargoKind === 'food') {
    // Mound of plump golden burlap grain sacks + wheat sheaves
    drawGrainSack(ctx, -20.2, -14.8, 4.2, 4.5);
    drawGrainSack(ctx, -15.6, -15.4, 4.4, 4.9);
    drawGrainSack(ctx, -11.2, -14.6, 3.9, 4.3);
    drawGrainSack(ctx, -16.2, -18.5, 4.3, 4.2);
    drawWheatTuft(ctx, -16.0, -22.3, 1.0);
    drawWheatTuft(ctx, -11.8, -18.8, 0.85);
  } else if (cargoKind === 'wood') {
    // Pyramid of 6 timber logs stacked above the cart rails
    drawLogBundle(ctx, -14.8, -16.6, 6, 2.05);
  } else if (cargoKind === 'stone') {
    // Heavy chiseled quarry stone blocks piled high
    drawStoneBlock(ctx, -22.4, -17.6, 5.6, 4.8);
    drawStoneBlock(ctx, -17.0, -18.0, 5.8, 5.2);
    drawStoneBlock(ctx, -11.6, -17.2, 5.0, 4.4);
    drawStoneBlock(ctx, -19.8, -21.4, 5.4, 4.2);
    drawStoneBlock(ctx, -14.6, -21.8, 5.2, 4.4);
  } else if (cargoKind === 'mail') {
    // Stacks of postal satchels and letter bundles heaped in the bed
    drawMailSatchel(ctx, -21.6, -17.0, 5.8, 4.8);
    drawMailSatchel(ctx, -15.4, -17.8, 6.0, 5.2);
    drawMailSatchel(ctx, -9.4, -16.6, 5.0, 4.4);
    drawLetters(ctx, -15.0, -20.4, 0.95);
    drawLetters(ctx, -19.4, -18.6, 0.7);
  } else {
    drawGenericCargo(ctx, cargoKind, -22, -19, 16, 6);
  }
}

function drawSpokedWheel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  angle: number,
  isFar: boolean
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  // Spokes
  ctx.strokeStyle = isFar ? '#462b16' : '#7c4e28';
  ctx.lineWidth = isFar ? 1.1 : 1.35;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * (radius - 0.8), Math.sin(a) * (radius - 0.8));
    ctx.stroke();
  }

  // Wooden felloe
  ctx.strokeStyle = isFar ? '#52331a' : '#8d5b30';
  ctx.lineWidth = isFar ? 1.6 : 2.1;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 0.5, 0, Math.PI * 2);
  ctx.stroke();

  // Iron rim
  ctx.strokeStyle = isFar ? '#262320' : '#32363c';
  ctx.lineWidth = isFar ? 0.9 : 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, radius + 0.3, 0, Math.PI * 2);
  ctx.stroke();

  // Center hub & brass cap
  ctx.fillStyle = isFar ? '#462b16' : '#653c1c';
  ctx.beginPath();
  ctx.arc(0, 0, isFar ? 1.4 : 1.8, 0, Math.PI * 2);
  ctx.fill();
  if (!isFar) {
    ctx.fillStyle = '#e5b84f';
    ctx.beginPath();
    ctx.arc(0, 0, 0.85, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/* ============================================================================
 * 5. OX & CART — Slow heavy ox, horns, broad low wagon built for bulk loads
 * ========================================================================== */
function drawOxCart(
  ctx: CanvasRenderingContext2D,
  legSwing: number,
  phase: number,
  bob: number,
  headNod: number,
  tailSway: number,
  idleBreath: number,
  cargoKind: ResourceKind | null
): void {
  const wheelAngle = phase * 0.5;
  const cartBounce = bob * 0.4;

  // Far wheel peeking behind cart undercarriage
  drawSpokedWheel(ctx, -12.5, -4.6, 5.4, wheelAngle + 0.4, true);

  // Plodding ox in front
  ctx.save();
  ctx.translate(12.0, -bob * 0.8);
  ctx.scale(0.95, 0.95);
  drawOx(ctx, legSwing, headNod, tailSway, idleBreath);
  ctx.restore();

  // Wooden yoke pole connecting cart to ox shoulders
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-2.5, -9.6 - cartBounce);
  ctx.lineTo(18.0, -10.4 - bob * 0.65);
  ctx.stroke();
  ctx.strokeStyle = '#6e4525';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-2.5, -9.6 - cartBounce);
  ctx.lineTo(18.0, -10.4 - bob * 0.65);
  ctx.stroke();

  // Cart body & cargo
  ctx.save();
  ctx.translate(0, -cartBounce);

  // Leather reins to the ox
  ctx.strokeStyle = '#472512';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-2.0, -15.0);
  ctx.quadraticCurveTo(9.0, -13.0, 24.0, -13.2);
  ctx.stroke();

  // Cart back wall — deeper bed than the horse cart
  ctx.fillStyle = '#59381c';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.roundRect(-25.0, -16.2, 21.0, 9.2, 1.0);
  ctx.fill();
  ctx.stroke();

  // Cargo piled inside the cart bed
  drawCartCargo(ctx, cargoKind);

  // Teamster on the front bench
  drawCartDriver(ctx);

  // Front oak sideboard with planks & vertical stakes
  ctx.fillStyle = '#8f5f33';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(-25.5, -14.0, 22.5, 8.0, 1.0);
  ctx.fill();
  ctx.stroke();

  // Horizontal plank seam & lighter top bevel
  ctx.strokeStyle = '#b8854e';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(-24.7, -13.2);
  ctx.lineTo(-3.8, -13.2);
  ctx.stroke();
  ctx.strokeStyle = '#52311a';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-25.0, -10.0);
  ctx.lineTo(-3.5, -10.0);
  ctx.stroke();

  // Vertical wooden rib stakes & iron corner brackets
  ctx.fillStyle = '#694020';
  for (const sx of [-24.9, -18.8, -12.4, -4.9]) {
    ctx.fillRect(sx, -15.0, 1.7, 9.2);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 0.7;
    ctx.strokeRect(sx, -15.0, 1.7, 9.2);
  }
  // Iron corner straps
  ctx.fillStyle = '#3b4047';
  ctx.fillRect(-25.5, -14.0, 2.3, 1.9);
  ctx.fillRect(-5.1, -14.0, 2.3, 1.9);

  // Driver bench
  ctx.fillStyle = '#744a25';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.9;
  ctx.fillRect(-7.2, -15.4, 4.8, 1.6);
  ctx.strokeRect(-7.2, -15.4, 4.8, 1.6);

  ctx.restore();

  // Large near rotating spoked wheel
  drawSpokedWheel(ctx, -14.5, -3.8, 6.3, wheelAngle, false);
}

function drawOx(
  ctx: CanvasRenderingContext2D,
  legSwing: number,
  headNod: number,
  tailSway: number,
  idleBreath: number
): void {
  const s = legSwing * 3.2;

  // Far legs (dark umber)
  drawAnimalLeg(ctx, -6.6, -6.4, -6.6 + s, 2.2, '#4e3018', '#1c120a', 2.9);
  drawAnimalLeg(ctx, 6.0, -6.4, 6.0 - s, 2.2, '#4e3018', '#1c120a', 2.9);

  // Thin tail with dark tuft
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-10.2, -11.0);
  ctx.quadraticCurveTo(-13.6, -8.6 + tailSway * 0.35, -13.8, -2.8 + tailSway * 0.6);
  ctx.stroke();
  ctx.strokeStyle = '#6b4526';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-10.2, -11.0);
  ctx.quadraticCurveTo(-13.6, -8.6 + tailSway * 0.35, -13.8, -2.8 + tailSway * 0.6);
  ctx.stroke();
  ctx.fillStyle = '#2f1d10';
  ctx.beginPath();
  ctx.ellipse(-13.9, -2.2 + tailSway * 0.6, 1.4, 2.0, 0.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(0, idleBreath * 0.4);

  // Massive low-slung barrel body
  ctx.fillStyle = '#6e4626';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(-0.4, -9.8, 11.0, 5.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Shoulder hump
  ctx.fillStyle = '#7c5230';
  ctx.beginPath();
  ctx.ellipse(4.6, -14.0, 4.4, 3.0, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Coat sheen & belly shadow
  ctx.fillStyle = '#8a5c36';
  ctx.beginPath();
  ctx.ellipse(-1.4, -12.2, 7.4, 2.0, -0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#523218';
  ctx.beginPath();
  ctx.ellipse(-0.4, -5.6, 8.0, 1.7, 0, 0, Math.PI);
  ctx.fill();

  // Near legs (heavy, dark hooves)
  drawAnimalLeg(ctx, -8.0, -6.2, -8.0 - s, 2.4, '#603c20', '#1c120a', 3.0);
  drawAnimalLeg(ctx, 7.0, -6.2, 7.0 + s, 2.4, '#603c20', '#1c120a', 3.0);

  // Thick neck, broad head & curved horns
  ctx.save();
  ctx.translate(7.8, -12.4 + headNod * 0.5);

  // Neck
  ctx.fillStyle = '#664022';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(-2.8, 3.6);
  ctx.quadraticCurveTo(-1.4, -2.5, 1.2, -5.4);
  ctx.lineTo(5.0, -4.0);
  ctx.quadraticCurveTo(3.6, 0.5, 3.0, 4.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Curved cream horns (signature ox feature)
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(1.0, -5.6);
  ctx.quadraticCurveTo(-0.6, -8.8, -2.6, -9.0);
  ctx.moveTo(4.0, -5.4);
  ctx.quadraticCurveTo(5.6, -8.6, 7.6, -8.8);
  ctx.stroke();
  ctx.strokeStyle = '#e6d3a8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(1.0, -5.6);
  ctx.quadraticCurveTo(-0.6, -8.8, -2.6, -9.0);
  ctx.moveTo(4.0, -5.4);
  ctx.quadraticCurveTo(5.6, -8.6, 7.6, -8.8);
  ctx.stroke();

  // Broad square muzzle head
  ctx.fillStyle = '#6e4626';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0.6, -5.8);
  ctx.lineTo(4.8, -5.2);
  ctx.lineTo(8.0, -1.6);
  ctx.lineTo(7.2, 0.8);
  ctx.lineTo(2.8, 0.6);
  ctx.lineTo(0.4, -2.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Pale muzzle & nostril
  ctx.fillStyle = '#c8b090';
  ctx.beginPath();
  ctx.ellipse(6.6, -0.3, 1.9, 1.5, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#33241a';
  ctx.beginPath();
  ctx.arc(7.2, -0.5, 0.5, 0, Math.PI * 2);
  ctx.fill();

  // Gentle eye with catchlight
  ctx.fillStyle = '#1b110b';
  ctx.beginPath();
  ctx.arc(3.6, -3.6, 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(3.85, -3.85, 0.32, 0, Math.PI * 2);
  ctx.fill();

  // Small ear under the horn
  ctx.fillStyle = '#5a3a20';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.ellipse(0.2, -4.4, 1.4, 0.9, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();

  // Wooden yoke across the shoulders
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(6.4, -15.6);
  ctx.lineTo(10.4, -14.6);
  ctx.stroke();
  ctx.strokeStyle = '#8a6438';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(6.4, -15.6);
  ctx.lineTo(10.4, -14.6);
  ctx.stroke();

  ctx.restore();
}

/* ============================================================================
 * Shared anatomical & cargo drawing primitives
 * ========================================================================== */
function drawAnimalLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  footX: number,
  footY: number,
  coatColor: string,
  hoofColor: string,
  width: number
): void {
  const lift = Math.max(0, Math.abs(footX - hipX) * 0.25);
  const fy = footY - lift;
  const kneeX = (hipX + footX) * 0.5 + 0.4;
  const kneeY = (hipY + fy) * 0.5;

  // Outline
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = width + 1.4;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(kneeX, kneeY);
  ctx.lineTo(footX, fy);
  ctx.stroke();

  // Upper leg
  ctx.strokeStyle = coatColor;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(kneeX, kneeY);
  ctx.lineTo(footX, fy - 1.0);
  ctx.stroke();

  // Hoof
  ctx.fillStyle = hoofColor;
  ctx.beginPath();
  ctx.ellipse(footX + 0.2, fy, width * 0.55, 1.15, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawGrainSack(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number
): void {
  // Bulging burlap sack
  ctx.fillStyle = '#e0ba62';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Warm shaded underside
  ctx.fillStyle = '#bc9039';
  ctx.beginPath();
  ctx.ellipse(cx - rx * 0.15, cy + ry * 0.2, rx * 0.72, ry * 0.45, 0.15, 0, Math.PI);
  ctx.fill();

  // Highlight crease
  ctx.fillStyle = '#f3d88b';
  ctx.beginPath();
  ctx.ellipse(cx + rx * 0.2, cy - ry * 0.22, rx * 0.35, ry * 0.25, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Tied neck & red twine
  ctx.fillStyle = '#d4aa4f';
  ctx.beginPath();
  ctx.moveTo(cx - 1.2, cy - ry * 0.75);
  ctx.lineTo(cx - 1.8, cy - ry * 1.15);
  ctx.lineTo(cx + 1.8, cy - ry * 1.15);
  ctx.lineTo(cx + 1.2, cy - ry * 0.75);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#a83624';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(cx - 1.5, cy - ry * 0.78);
  ctx.lineTo(cx + 1.5, cy - ry * 0.78);
  ctx.stroke();
}

function drawWheatTuft(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#e7b83c';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, 1.5);
  ctx.lineTo(-2.2, -2.5);
  ctx.moveTo(0, 1.5);
  ctx.lineTo(0.2, -3.4);
  ctx.moveTo(0, 1.5);
  ctx.lineTo(2.4, -2.2);
  ctx.stroke();

  ctx.fillStyle = '#f8dc72';
  for (const [gx, gy] of [
    [-2.4, -2.8],
    [0.2, -3.6],
    [2.6, -2.4],
  ]) {
    ctx.beginPath();
    ctx.ellipse(gx, gy, 1.2, 0.7, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawLogBundle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  count: 3 | 4 | 6,
  logRadius: number
): void {
  const len = logRadius * 4.0;
  const r = logRadius;

  // Arrange logs in a crisp pyramid so circular cut ends are immediately readable
  const offsets: Array<[number, number]> =
    count === 3
      ? [
          [-r * 0.9, r * 0.6],
          [r * 0.9, r * 0.6],
          [0, -r * 0.95],
        ]
      : count === 4
        ? [
            [-r * 1.4, r * 0.6],
            [0, r * 0.6],
            [r * 1.4, r * 0.6],
            [0, -r * 0.95],
          ]
        : [
            [-r * 1.85, r * 0.9],
            [0, r * 0.9],
            [r * 1.85, r * 0.9],
            [-r * 0.92, -r * 0.65],
            [r * 0.92, -r * 0.65],
            [0, -r * 2.15],
          ];

  for (const [ox, oy] of offsets) {
    const x = cx + ox;
    const y = cy + oy;
    // Bark barrel
    ctx.fillStyle = '#7e4d29';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.roundRect(x - len * 0.55, y - r, len, r * 2, r);
    ctx.fill();
    ctx.stroke();

    // Pale circular end-grain face on the right end
    ctx.fillStyle = '#dfb984';
    ctx.beginPath();
    ctx.arc(x + len * 0.45 - r, y, r * 0.88, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tiny heartwood dot
    ctx.fillStyle = '#9b6b3a';
    ctx.beginPath();
    ctx.arc(x + len * 0.45 - r, y, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hemp rope lashing band
  ctx.strokeStyle = '#d9be7f';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(cx - len * 0.12, cy - r * (count === 6 ? 3.1 : 1.9));
  ctx.lineTo(cx - len * 0.12, cy + r * (count === 6 ? 1.9 : 1.6));
  ctx.stroke();
}

function drawMailSatchel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  // Leather postal satchel
  ctx.fillStyle = '#8a5a2f';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 1.2);
  ctx.fill();
  ctx.stroke();

  // Envelope-style flap
  ctx.strokeStyle = '#6e4420';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x + 0.4, y + h * 0.35);
  ctx.lineTo(x + w * 0.5, y + h * 0.78);
  ctx.lineTo(x + w - 0.4, y + h * 0.35);
  ctx.stroke();

  // Brass clasp
  ctx.fillStyle = '#e5b84f';
  ctx.beginPath();
  ctx.arc(x + w * 0.5, y + h * 0.55, 0.7, 0, Math.PI * 2);
  ctx.fill();
}

function drawLetters(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  for (const [lx, ly, rot] of [
    [0, 0, -0.15],
    [3.0, -1.2, 0.2],
  ] as const) {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    // Cream letter
    ctx.fillStyle = '#f2e8d0';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.rect(-1.8, -1.2, 3.6, 2.4);
    ctx.fill();
    ctx.stroke();
    // Envelope fold
    ctx.strokeStyle = '#b09c76';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(-1.8, -1.2);
    ctx.lineTo(0, 0.4);
    ctx.lineTo(1.8, -1.2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawStoneBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  // Base chiseled stone face
  ctx.fillStyle = '#99a3ad';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 0.7);
  ctx.fill();
  ctx.stroke();

  // Bright top/left bevel highlight
  ctx.fillStyle = '#d4dce3';
  ctx.fillRect(x + 0.6, y + 0.5, w - 1.2, Math.max(1.0, h * 0.34));

  // Darker bottom shadow edge
  ctx.fillStyle = '#68737d';
  ctx.fillRect(x + 0.6, y + h - Math.max(0.9, h * 0.26), w - 1.2, Math.max(0.9, h * 0.24));
}
