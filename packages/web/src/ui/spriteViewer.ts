import {
  CARGO_DEFS,
  VEHICLE_DEFS,
  type ResourceKind,
  type VehicleKind,
} from '@civtransport/sim';
import { drawTransporterSprite } from '../renderer/sprites.js';

const VEHICLE_ORDER: VehicleKind[] = ['runner', 'donkey', 'horse', 'horse_cart', 'ox_cart'];

interface CargoRowDef {
  kind: ResourceKind | null;
  label: string;
  detail: string;
  swatch: string;
}

const CARGO_ROWS: CargoRowDef[] = [
  { kind: null, label: 'Empty', detail: 'Unloaded harness / pack', swatch: '#8b8378' },
  { kind: 'food', label: 'Food', detail: 'Grain sacks & wheat', swatch: CARGO_DEFS.food.color },
  { kind: 'wood', label: 'Wood', detail: 'Lashed timber logs', swatch: CARGO_DEFS.wood.color },
  { kind: 'stone', label: 'Stone', detail: 'Chiseled quarry blocks', swatch: CARGO_DEFS.stone.color },
  { kind: 'mail', label: 'Mail', detail: 'Postal satchels & letters', swatch: CARGO_DEFS.mail.color },
];

type DirectionMode = 'right' | 'left' | 'both';

export class SpriteViewerController {
  private root: HTMLElement;
  private onBack?: () => void;
  private zoom = 3;
  private direction: DirectionMode = 'right';
  private moving = true;
  private canvases = new Map<string, HTMLCanvasElement>();

  constructor(root: HTMLElement, onBack?: () => void) {
    this.root = root;
    this.onBack = onBack;
    this.renderShell();
  }

  private renderShell(): void {
    const columnsHtml = VEHICLE_ORDER.map((vKind) => {
      const def = VEHICLE_DEFS[vKind];
      const rowsHtml = CARGO_ROWS.map((row) => {
        const key = `${vKind}:${row.kind ?? 'empty'}`;
        return `
          <div class="sv-cell">
            <div class="sv-cell-head">
              <span class="sv-cargo-dot" style="background:${row.swatch}"></span>
              <span class="sv-cargo-label">${row.label}</span>
              <span class="sv-cargo-detail">${row.detail}</span>
            </div>
            <canvas class="sv-canvas" data-sprite-key="${key}"></canvas>
          </div>
        `;
      }).join('');

      return `
        <section class="sv-col">
          <header class="sv-col-head">
            <div class="sv-col-title">${def.label}</div>
            <div class="sv-col-stats">
              <span>Cap ${def.capacity}</span>
              <span>Spd ${def.speedHexPerSec}</span>
              <span>$${def.cost}</span>
            </div>
            <div class="sv-col-summary">${def.summary}</div>
          </header>
          <div class="sv-rows">${rowsHtml}</div>
        </section>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="sv-page">
        <header class="sv-topbar">
          <div class="sv-brand">
            <h1>Transporter Sprite Viewer</h1>
            <p>Settlers-style silhouettes, gait &amp; wheel animations, and cargo loads</p>
          </div>
          <div class="sv-controls">
            <div class="sv-ctrl-group" role="group" aria-label="Zoom">
              <span class="sv-ctrl-label">Zoom</span>
              <button class="hud-btn" data-zoom="2">2x</button>
              <button class="hud-btn active" data-zoom="3">3x</button>
              <button class="hud-btn" data-zoom="4">4x</button>
            </div>
            <div class="sv-ctrl-group" role="group" aria-label="Direction">
              <span class="sv-ctrl-label">Facing</span>
              <button class="hud-btn active" data-dir="right">Right →</button>
              <button class="hud-btn" data-dir="left">← Left</button>
              <button class="hud-btn" data-dir="both">Both ↔</button>
            </div>
            <div class="sv-ctrl-group" role="group" aria-label="Animation">
              <button class="hud-btn active" data-motion="toggle">Walking</button>
            </div>
            <button class="hud-btn primary" data-action="back">← Back to Map</button>
          </div>
        </header>
        <main class="sv-grid">${columnsHtml}</main>
      </div>
    `;

    this.canvases.clear();
    this.root.querySelectorAll<HTMLCanvasElement>('[data-sprite-key]').forEach((c) => {
      const key = c.dataset.spriteKey;
      if (key) this.canvases.set(key, c);
    });

    this.bindEvents();
    this.syncControls();
  }

  private bindEvents(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-zoom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.zoom = Number(btn.dataset.zoom) || 3;
        this.syncControls();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.direction = (btn.dataset.dir as DirectionMode) || 'right';
        this.syncControls();
      });
    });

    this.root.querySelector('[data-motion="toggle"]')?.addEventListener('click', () => {
      this.moving = !this.moving;
      this.syncControls();
    });

    this.root.querySelector('[data-action="back"]')?.addEventListener('click', () => {
      if (this.onBack) {
        this.onBack();
        return;
      }
      const url = new URL(window.location.href);
      url.searchParams.delete('sprites');
      window.location.href = url.toString();
    });
  }

  private syncControls(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-zoom]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.zoom) === this.zoom);
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.dir === this.direction);
    });
    const motionBtn = this.root.querySelector<HTMLButtonElement>('[data-motion="toggle"]');
    if (motionBtn) {
      motionBtn.textContent = this.moving ? 'Walking' : 'Idle';
      motionBtn.classList.toggle('active', this.moving);
    }
  }

  public tick(timeSec: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    for (let vIdx = 0; vIdx < VEHICLE_ORDER.length; vIdx++) {
      const vKind = VEHICLE_ORDER[vIdx];
      for (let rIdx = 0; rIdx < CARGO_ROWS.length; rIdx++) {
        const row = CARGO_ROWS[rIdx];
        const key = `${vKind}:${row.kind ?? 'empty'}`;
        const canvas = this.canvases.get(key);
        if (!canvas) continue;

        const rect = canvas.getBoundingClientRect();
        if (rect.width < 10 || rect.height < 10) continue;

        const targetW = Math.floor(rect.width * dpr);
        const targetH = Math.floor(rect.height * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.drawCell(ctx, rect.width, rect.height, vKind, row.kind, timeSec, vIdx * 1.1 + rIdx * 0.7);
        ctx.restore();
      }
    }
  }

  private drawCell(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    kind: VehicleKind,
    cargoKind: ResourceKind | null,
    timeSec: number,
    phaseOffset: number
  ): void {
    // Warm meadow grass backdrop
    const grassGrad = ctx.createLinearGradient(0, 0, 0, h);
    grassGrad.addColorStop(0, '#6c9a55');
    grassGrad.addColorStop(0.58, '#5f8b4a');
    grassGrad.addColorStop(1, '#527b3f');
    ctx.fillStyle = grassGrad;
    ctx.fillRect(0, 0, w, h);

    // Packed Settlers-style dirt road strip across the lower portion
    const groundY = h * 0.77;
    const roadTop = groundY - 12;
    const roadH = 26;

    ctx.fillStyle = '#a9895b';
    ctx.fillRect(0, roadTop, w, roadH);
    ctx.fillStyle = '#c1a272';
    ctx.fillRect(0, roadTop + 3, w, roadH - 8);

    // Subtle road border tufts
    ctx.fillStyle = '#7e633e';
    ctx.fillRect(0, roadTop, w, 1.5);
    ctx.fillRect(0, roadTop + roadH - 1.5, w, 1.5);

    // Gently scrolling road pebbles when walking
    const scrollPx = this.moving
      ? (timeSec * (this.direction === 'left' ? -1 : 1) * 24 * (this.zoom / 3)) % 36
      : 0;
    ctx.fillStyle = 'rgba(116, 88, 54, 0.35)';
    for (let x = -36; x < w + 36; x += 36) {
      const px = x - scrollPx;
      ctx.beginPath();
      ctx.ellipse(px + 10, groundY + 3, 3.2, 1.2, 0, 0, Math.PI * 2);
      ctx.ellipse(px + 25, groundY - 3, 2.2, 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fit scale nicely inside the cell (carts are wider, so cap gently in 'both' mode)
    const maxScaleForWidth =
      kind === 'horse_cart' || kind === 'ox_cart'
        ? this.direction === 'both'
          ? Math.min(this.zoom, (w * 0.44) / 52)
          : Math.min(this.zoom, (w * 0.86) / 52)
        : this.direction === 'both'
          ? Math.min(this.zoom, (w * 0.42) / 30)
          : this.zoom;

    const effectiveScale = Math.max(1.4, Math.min(maxScaleForWidth, (h * 0.68) / 24));

    if (this.direction === 'both') {
      ctx.save();
      ctx.translate(w * 0.28, groundY);
      drawTransporterSprite(ctx, {
        kind,
        cargoKind,
        facingLeft: false,
        isMoving: this.moving,
        timeSec,
        phaseOffset,
        scale: effectiveScale,
        showDust: true,
      });
      ctx.restore();

      ctx.save();
      ctx.translate(w * 0.72, groundY);
      drawTransporterSprite(ctx, {
        kind,
        cargoKind,
        facingLeft: true,
        isMoving: this.moving,
        timeSec,
        phaseOffset: phaseOffset + 1.5,
        scale: effectiveScale,
        showDust: true,
      });
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(w * 0.5, groundY);
      drawTransporterSprite(ctx, {
        kind,
        cargoKind,
        facingLeft: this.direction === 'left',
        isMoving: this.moving,
        timeSec,
        phaseOffset,
        scale: effectiveScale,
        showDust: true,
      });
      ctx.restore();
    }
  }
}
