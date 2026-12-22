import {
  CARGO_DEFS,
  CIV_TECHS,
  directionBetween,
  GameSimulation,
  isRoadSurfaceAllowedOnTerrain,
  PLAYER_TECHS,
  ROAD_DEFS,
  SIM_CONFIG,
  TERRAIN_DEFS,
  VEHICLE_DEFS,
  type BuildableRoadSurface,
  type HexCoord,
  type PlayerTechId,
  type ResourceKind,
  type Vehicle,
  type VehicleKind,
} from '@civtransport/sim';
import { hexToWorld } from '../renderer/geometry.js';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  WorldCanvasRenderer,
  type RenderOverlayState,
} from '../renderer/canvasRenderer.js';
import { SpriteViewerController } from './spriteViewer.js';

type InteractionMode = 'inspect' | 'build_road' | 'pick_origin' | 'pick_destination';

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export class AppController {
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private sim: GameSimulation;
  private renderer: WorldCanvasRenderer;

  private hudEl: HTMLElement;
  private menuEl: HTMLElement;
  private bannerEl: HTMLElement;
  private fleetEl: HTMLElement;
  private techEl: HTMLElement;
  private toastEl: HTMLElement;
  private spriteViewerHostEl: HTMLElement;
  private spriteViewer: SpriteViewerController | null = null;

  private speed = 1;
  private paused = false;
  private mode: InteractionMode = 'inspect';
  private hoveredHex: HexCoord | null = null;
  private selectedHex: HexCoord | null = null;
  private selectedVehicleId: string | null = null;
  private menuSubtab: 'main' | 'buy_vehicle' = 'main';
  private showTechDrawer = false;

  private roadAnchorHex: HexCoord | null = null;
  private selectedRoadSurface: BuildableRoadSurface = 'dirt';
  private orderOriginHex: HexCoord | null = null;
  private orderCargo: ResourceKind = 'food';
  private orderRepeat = true;

  private isDragging = false;
  private dragMoved = false;
  private dragStart = { x: 0, y: 0 };
  private camStart = { x: 0, y: 0 };
  private keysPressed = new Set<string>();
  private toastTimer = 0;
  private uiRefreshAccum = 0;

  constructor(root: HTMLElement, sim: GameSimulation) {
    this.root = root;
    this.sim = sim;

    this.root.innerHTML = `
      <canvas id="game-canvas"></canvas>
      <div class="hud-top" id="hud-top"></div>
      <div id="tile-menu-host"></div>
      <div id="mode-banner-host"></div>
      <div class="fleet-strip" id="fleet-strip"></div>
      <div id="tech-drawer-host"></div>
      <div id="toast-host"></div>
      <div id="sprite-viewer-host"></div>
    `;

    this.canvas = this.root.querySelector('#game-canvas') as HTMLCanvasElement;
    this.hudEl = this.root.querySelector('#hud-top') as HTMLElement;
    this.menuEl = this.root.querySelector('#tile-menu-host') as HTMLElement;
    this.bannerEl = this.root.querySelector('#mode-banner-host') as HTMLElement;
    this.fleetEl = this.root.querySelector('#fleet-strip') as HTMLElement;
    this.techEl = this.root.querySelector('#tech-drawer-host') as HTMLElement;
    this.toastEl = this.root.querySelector('#toast-host') as HTMLElement;
    this.spriteViewerHostEl = this.root.querySelector('#sprite-viewer-host') as HTMLElement;

    this.renderer = new WorldCanvasRenderer(this.canvas, this.sim);
    this.renderer.resize();
    this.bindEvents();
    this.refreshUI();
  }

  public tick(timeSec: number, dtSec: number): void {
    if (this.spriteViewer) {
      this.spriteViewer.tick(timeSec);
      return;
    }

    // Camera keyboard pan
    const panSpeed = (340 / this.renderer.camera.zoom) * dtSec;
    if (this.keysPressed.has('w') || this.keysPressed.has('arrowup')) this.renderer.camera.y -= panSpeed;
    if (this.keysPressed.has('s') || this.keysPressed.has('arrowdown')) this.renderer.camera.y += panSpeed;
    if (this.keysPressed.has('a') || this.keysPressed.has('arrowleft')) this.renderer.camera.x -= panSpeed;
    if (this.keysPressed.has('d') || this.keysPressed.has('arrowright')) this.renderer.camera.x += panSpeed;

    if (!this.paused) {
      this.sim.step(dtSec * this.speed);
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dtSec;
      if (this.toastTimer <= 0) this.toastEl.innerHTML = '';
    }

    const overlay = this.buildOverlayState();
    this.renderer.render(timeSec, dtSec, overlay);

    this.uiRefreshAccum += dtSec;
    if (this.uiRefreshAccum >= 0.25) {
      this.uiRefreshAccum = 0;
      const activeEl = document.activeElement;
      this.renderHud();
      if (!this.fleetEl.contains(activeEl)) {
        this.renderFleet();
      }
      if ((this.selectedHex || this.selectedVehicleId) && !this.menuEl.contains(activeEl)) {
        this.renderContextMenu();
      }
      if (this.showTechDrawer && !this.paused && !this.techEl.contains(activeEl)) {
        this.renderTechDrawer();
      }
    }
  }

  private buildOverlayState(): RenderOverlayState {
    let roadCostPreview: number | null = null;
    let roadBlockedReason: string | null = null;
    let roadSurfaceLabel: string | null = null;
    if (
      this.mode === 'build_road' &&
      this.roadAnchorHex &&
      this.hoveredHex &&
      directionBetween(this.roadAnchorHex, this.hoveredHex) !== -1
    ) {
      const check = this.sim.canBuildRoadSegment(
        this.roadAnchorHex,
        this.hoveredHex,
        this.selectedRoadSurface
      );
      if (check.ok) {
        roadCostPreview = check.cost ?? null;
        roadSurfaceLabel = ROAD_DEFS[this.selectedRoadSurface].label;
      } else {
        roadBlockedReason = check.reason ?? 'Blocked';
      }
    }

    let routePreview: HexCoord[] | null = null;
    if (
      this.mode === 'pick_destination' &&
      this.orderOriginHex &&
      this.hoveredHex &&
      this.selectedVehicleId
    ) {
      const v = this.sim.state.vehicles.find((x) => x.id === this.selectedVehicleId);
      if (v) {
        routePreview = this.sim.previewRoute(this.orderOriginHex, this.hoveredHex, v.kind);
      }
    }

    return {
      hoveredHex: this.hoveredHex,
      selectedHex: this.selectedHex,
      selectedVehicleId: this.selectedVehicleId,
      roadAnchorHex: this.mode === 'build_road' ? this.roadAnchorHex : null,
      roadCostPreview,
      roadBlockedReason,
      roadSurfaceLabel,
      routePreview,
      orderOriginHex: this.orderOriginHex,
      orderMode:
        this.mode === 'pick_origin'
          ? 'pick_origin'
          : this.mode === 'pick_destination'
            ? 'pick_destination'
            : 'none',
    };
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.renderer.resize());

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (this.spriteViewer) {
        if (k === 'escape') {
          this.closeSpriteViewer();
        }
        return;
      }
      this.keysPressed.add(k);
      if (k === 'escape') {
        this.cancelMode();
      } else if (k === ' ') {
        const target = e.target as HTMLElement | null;
        const isInteractive =
          !!target &&
          (target.isContentEditable ||
            ['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'A'].includes(target.tagName));
        if (!isInteractive) {
          e.preventDefault();
          this.paused = !this.paused;
          this.renderHud();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keysPressed.delete(e.key.toLowerCase());
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.cancelMode();
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0 || e.button === 1 || e.button === 2) {
        this.isDragging = true;
        this.dragMoved = false;
        this.dragStart = { x: e.clientX, y: e.clientY };
        this.camStart = { x: this.renderer.camera.x, y: this.renderer.camera.y };
      }
    });

    window.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      if (this.isDragging) {
        const dx = e.clientX - this.dragStart.x;
        const dy = e.clientY - this.dragStart.y;
        if (Math.hypot(dx, dy) > 5) {
          this.dragMoved = true;
          this.canvas.classList.add('dragging');
          this.renderer.camera.x = this.camStart.x - dx / this.renderer.camera.zoom;
          this.renderer.camera.y = this.camStart.y - dy / this.renderer.camera.zoom;
        }
        return;
      }

      if (e.target === this.canvas) {
        this.hoveredHex = this.renderer.pickHexAtScreen(sx, sy);
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      this.canvas.classList.remove('dragging');
      if (this.dragMoved || e.button !== 0 || e.target !== this.canvas) return;

      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      this.handleCanvasClick(sx, sy);
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const before = this.renderer.screenToWorld(sx, sy);
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        this.renderer.camera.zoom = Math.max(
          MIN_ZOOM,
          Math.min(MAX_ZOOM, this.renderer.camera.zoom * factor)
        );
        const after = this.renderer.screenToWorld(sx, sy);
        this.renderer.camera.x += before.x - after.x;
        this.renderer.camera.y += before.y - after.y;
      },
      { passive: false }
    );
  }

  private handleCanvasClick(sx: number, sy: number): void {
    const clickedHex = this.renderer.pickHexAtScreen(sx, sy);

    if (this.mode === 'build_road') {
      if (!clickedHex) return;
      if (!this.roadAnchorHex) {
        this.roadAnchorHex = clickedHex;
        this.refreshUI();
        return;
      }
      if (directionBetween(this.roadAnchorHex, clickedHex) !== -1) {
        const res = this.sim.connectHexes(
          this.roadAnchorHex,
          clickedHex,
          false,
          this.selectedRoadSurface
        );
        if (res.ok) {
          this.roadAnchorHex = clickedHex;
          this.selectedHex = clickedHex;
          if ((res.cost ?? 0) > 0) {
            this.showToast(`Built ${ROAD_DEFS[this.selectedRoadSurface].label} (-$${res.cost})`);
          }
        } else {
          this.showToast(res.reason ?? 'Cannot build road');
        }
      } else {
        // Re-anchor road builder on the clicked tile
        this.roadAnchorHex = clickedHex;
      }
      this.refreshUI();
      return;
    }

    if (this.mode === 'pick_origin') {
      if (!clickedHex) return;
      const tile = this.sim.getTile(clickedHex);
      if (!tile) return;
      this.orderOriginHex = clickedHex;
      // Auto-select cargo based on origin building
      if (tile.building === 'farm') this.orderCargo = 'food';
      else if (tile.building === 'lumber_camp') this.orderCargo = 'wood';
      else if (tile.building === 'quarry') this.orderCargo = 'stone';
      this.mode = 'pick_destination';
      this.refreshUI();
      return;
    }

    if (this.mode === 'pick_destination') {
      if (!clickedHex || !this.orderOriginHex || !this.selectedVehicleId) return;
      const res = this.sim.assignOrder(this.selectedVehicleId, {
        origin: this.orderOriginHex,
        destination: clickedHex,
        cargo: this.orderCargo,
        repeat: this.orderRepeat,
      });
      if (res.ok) {
        this.showToast(
          `Route assigned: ${CARGO_DEFS[this.orderCargo].label} delivery started!`
        );
        this.mode = 'inspect';
        this.orderOriginHex = null;
      } else {
        this.showToast(res.reason ?? 'Route blocked — connect both tiles with roads');
      }
      this.refreshUI();
      return;
    }

    // Default inspect mode: check if clicking a transporter sprite first
    const clickedVehicle = this.renderer.pickVehicleAtScreen(sx, sy);
    if (clickedVehicle) {
      this.selectedVehicleId = clickedVehicle;
      this.selectedHex = null;
      this.menuSubtab = 'main';
      this.refreshUI();
      return;
    }

    this.selectedVehicleId = null;
    this.selectedHex = clickedHex;
    this.menuSubtab = 'main';
    this.refreshUI();
  }

  private cancelMode(): void {
    this.mode = 'inspect';
    this.roadAnchorHex = null;
    this.orderOriginHex = null;
    this.selectedHex = null;
    this.selectedVehicleId = null;
    this.canvas.classList.remove('crosshair');
    this.refreshUI();
  }

  private setMapControlsInert(inert: boolean): void {
    for (const el of [this.hudEl, this.menuEl, this.bannerEl, this.fleetEl, this.techEl]) {
      el.inert = inert;
    }
  }

  private openSpriteViewer(): void {
    if (this.spriteViewer) return;
    this.keysPressed.clear();
    this.setMapControlsInert(true);
    this.spriteViewerHostEl.classList.add('open');
    this.spriteViewer = new SpriteViewerController(this.spriteViewerHostEl, () => {
      this.closeSpriteViewer();
    });
    this.spriteViewerHostEl.querySelector<HTMLButtonElement>('[data-action="back"]')?.focus();
  }

  private closeSpriteViewer(): void {
    this.spriteViewer = null;
    this.spriteViewerHostEl.classList.remove('open');
    this.spriteViewerHostEl.innerHTML = '';
    this.setMapControlsInert(false);
    this.renderer.resize();
    this.hudEl.querySelector<HTMLButtonElement>('[data-action="sprites"]')?.focus();
  }

  private showToast(msg: string): void {
    this.toastTimer = 2.6;
    this.toastEl.innerHTML = `<div class="toast">${msg}</div>`;
  }

  private refreshUI(): void {
    this.canvas.classList.toggle('crosshair', this.mode !== 'inspect');
    this.renderHud();
    this.renderContextMenu();
    this.renderModeBanner();
    this.renderFleet();
    this.renderTechDrawer();
  }

  private renderHud(): void {
    if (!this.hudEl.hasChildNodes()) {
      this.hudEl.innerHTML = `
        <div class="hud-group">
          <div class="hud-stat">
            <span class="hud-label">Funds</span>
            <span class="hud-value gold" data-hud="funds"></span>
          </div>
          <div class="hud-stat">
            <span class="hud-label">Date</span>
            <span class="hud-value" data-hud="date"></span>
          </div>
          <div class="hud-stat">
            <span class="hud-label">Cities / Pop</span>
            <span class="hud-value" data-hud="cities"></span>
          </div>
          <div class="hud-stat">
            <span class="hud-label">Prosperity</span>
            <span class="hud-value" data-hud="prosperity"></span>
          </div>
        </div>

        <div class="hud-group">
          <button class="hud-btn" data-action="pause">Pause</button>
          <button class="hud-btn" data-speed="1">1x</button>
          <button class="hud-btn" data-speed="3">3x</button>
          <button class="hud-btn" data-speed="10">10x</button>
          <button class="hud-btn" data-action="tech"></button>
          <button class="hud-btn" data-action="sprites" title="Inspect all 4 transporter sprites up close">
            Sprites
          </button>
          <button class="hud-btn primary" data-action="quickstart" title="Build starter roads to Farm, Forest & Quarry and deploy 3 donkeys">
            Auto-Start Demo
          </button>
        </div>
      `;

      this.hudEl.querySelector('[data-action="pause"]')?.addEventListener('click', () => {
        this.paused = !this.paused;
        this.renderHud();
      });
      this.hudEl.querySelectorAll('[data-speed]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.paused = false;
          this.speed = Number((btn as HTMLElement).dataset.speed);
          this.renderHud();
        });
      });
      this.hudEl.querySelector('[data-action="tech"]')?.addEventListener('click', () => {
        this.showTechDrawer = !this.showTechDrawer;
        this.renderHud();
        this.renderTechDrawer();
      });
      this.hudEl.querySelector('[data-action="sprites"]')?.addEventListener('click', () => {
        this.openSpriteViewer();
      });
      this.hudEl.querySelector('[data-action="quickstart"]')?.addEventListener('click', () => {
        this.runQuickStartDemo();
      });
    }

    const s = this.sim.state;
    const totalPop = Math.round(s.cities.reduce((sum, c) => sum + c.population, 0));
    const dateStr = `Y${s.year} ${MONTH_NAMES[s.monthOfYear - 1]}`;

    const setText = (selector: string, text: string): void => {
      const el = this.hudEl.querySelector(selector);
      if (el && el.textContent !== text) el.textContent = text;
    };

    setText('[data-hud="funds"]', `$${Math.round(s.playerMoney)}`);
    setText('[data-hud="date"]', dateStr);
    setText('[data-hud="cities"]', `${s.cities.length} / ${totalPop}`);
    setText('[data-hud="prosperity"]', `${this.sim.getProsperityScore()}`);

    const pauseBtn = this.hudEl.querySelector('[data-action="pause"]');
    if (pauseBtn) {
      pauseBtn.classList.toggle('active', this.paused);
      const label = this.paused ? 'Paused' : 'Pause';
      if (pauseBtn.textContent !== label) pauseBtn.textContent = label;
    }

    this.hudEl.querySelectorAll<HTMLElement>('[data-speed]').forEach((btn) => {
      btn.classList.toggle('active', !this.paused && this.speed === Number(btn.dataset.speed));
    });

    const techBtn = this.hudEl.querySelector('[data-action="tech"]');
    if (techBtn) {
      techBtn.classList.toggle('active', this.showTechDrawer);
      const label = `Tech (${s.civTechsUnlocked.length + s.playerTechsUnlocked.length})`;
      if (techBtn.textContent !== label) techBtn.textContent = label;
    }
  }

  private runQuickStartDemo(): void {
    const roadPaths: HexCoord[][] = [
      [{ q: 0, r: 0 }, { q: -1, r: 0 }, { q: -2, r: 1 }, { q: -3, r: 1 }],
      [{ q: 0, r: 0 }, { q: 0, r: -1 }, { q: 0, r: -2 }, { q: -1, r: -2 }, { q: -1, r: -3 }],
      [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 2, r: -1 }, { q: 3, r: -2 }],
    ];
    const routes: { origin: HexCoord; cargo: ResourceKind; kind: VehicleKind }[] = [
      { origin: { q: -3, r: 1 }, cargo: 'food', kind: 'donkey' },
      { origin: { q: -1, r: -3 }, cargo: 'wood', kind: 'donkey' },
      { origin: { q: 3, r: -2 }, cargo: 'stone', kind: 'runner' },
    ];

    // Compute exact sequential road cost (accounting for tiles becoming roaded along the chain)
    let estimatedRoadCost = 0;
    const simulatedRoaded = new Set<string>();
    const simulatedEdges = new Set<string>();
    const tileRoadCost = (c: HexCoord): number => {
      const t = this.sim.getTile(c);
      if (!t) return 0;
      let cost = TERRAIN_DEFS[t.terrain].roadCost;
      if (t.terrain === 'river' && this.sim.hasPlayerTech('timber_bridges')) {
        cost = Math.round(cost * 0.6);
      }
      return cost;
    };
    const isRoaded = (c: HexCoord): boolean => {
      const k = `${c.q},${c.r}`;
      return simulatedRoaded.has(k) || (this.sim.getTile(c)?.roadMask ?? 0) !== 0;
    };

    for (const coords of roadPaths) {
      for (let i = 0; i < coords.length - 1; i++) {
        const a = coords[i];
        const b = coords[i + 1];
        const ka = `${a.q},${a.r}`;
        const kb = `${b.q},${b.r}`;
        const edgeKey = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
        if (simulatedEdges.has(edgeKey)) continue;
        simulatedEdges.add(edgeKey);
        if (this.sim.getRoadSegmentCost(a, b) === 0) continue;

        let segCost = 0;
        if (!isRoaded(a)) segCost += Math.round(tileRoadCost(a) * 0.5);
        segCost += isRoaded(b) ? Math.round(tileRoadCost(b) * 0.45) : tileRoadCost(b);
        estimatedRoadCost += Math.max(8, segCost);
        simulatedRoaded.add(ka);
        simulatedRoaded.add(kb);
      }
    }
    const totalVehicleCost = routes.reduce((sum, r) => sum + VEHICLE_DEFS[r.kind].cost, 0);
    if (this.sim.state.playerMoney < estimatedRoadCost + totalVehicleCost) {
      this.showToast(
        `Need $${estimatedRoadCost + totalVehicleCost} for Auto-Start Demo (have $${Math.round(this.sim.state.playerMoney)})`
      );
      return;
    }

    for (const coords of roadPaths) {
      for (let i = 0; i < coords.length - 1; i++) {
        this.sim.connectHexes(coords[i], coords[i + 1]);
      }
    }

    let deployed = 0;
    for (const r of routes) {
      const bought = this.sim.buyVehicle(r.kind, { q: 0, r: 0 });
      if (bought.ok && bought.vehicle) {
        this.sim.assignOrder(bought.vehicle.id, {
          origin: r.origin,
          destination: { q: 0, r: 0 },
          cargo: r.cargo,
          repeat: true,
        });
        deployed += 1;
      }
    }
    this.speed = 3;
    this.paused = false;
    this.showToast(
      `Connected Farm, Forest & Quarry with ${deployed} starter transporter${deployed === 1 ? '' : 's'}!`
    );
    this.refreshUI();
  }

  private renderContextMenu(): void {
    if (this.mode !== 'inspect') {
      this.menuEl.innerHTML = '';
      return;
    }

    if (this.selectedVehicleId) {
      const v = this.sim.state.vehicles.find((x) => x.id === this.selectedVehicleId);
      if (!v) {
        this.menuEl.innerHTML = '';
        return;
      }
      this.renderVehicleMenu(v);
      return;
    }

    if (!this.selectedHex) {
      this.menuEl.innerHTML = '';
      return;
    }

    const tile = this.sim.getTile(this.selectedHex);
    if (!tile) {
      this.menuEl.innerHTML = '';
      return;
    }

    const worldPos = hexToWorld(tile.q, tile.r, tile.elevation);
    const screenPos = this.renderer.worldToScreen(worldPos.x, worldPos.y);
    const left = Math.min(window.innerWidth - 280, Math.max(12, screenPos.x + 56));
    const top = Math.min(window.innerHeight - 320, Math.max(66, screenPos.y - 60));

    const terrainDef = TERRAIN_DEFS[tile.terrain];
    const city = this.sim.getCityAt(this.selectedHex);
    const hasRoadOrBuilding = tile.roadMask > 0 || tile.building !== 'none';

    let statsHtml = '';
    if (city) {
      const proj = city.activeProject;
      const projText = proj
        ? `${proj.kind.replace('_', ' ')} (${Math.round((proj.progressMonths / proj.totalMonths) * 100)}%)`
        : 'Planning next build';
      statsHtml = `
        <div class="tile-stats">
          <div class="stat-row"><span>Population</span><strong>${Math.round(city.population)} / ${city.housingCapacity}</strong></div>
          <div class="stat-row"><span>Food Balance</span><strong>${city.foodLastSurplus >= 0 ? '+' : ''}${city.foodLastSurplus.toFixed(1)}/mo</strong></div>
          <div class="stat-row"><span>Food Resilience</span><strong>${city.foodResilienceMonths.toFixed(1)} / ${city.foodResilienceCap} mo</strong></div>
          <div class="stat-row"><span>City Wealth</span><strong>${Math.round(city.wealth)}</strong></div>
          <div class="stat-row"><span>Project</span><strong>${projText}</strong></div>
        </div>
      `;
    } else if (tile.building === 'farm' || tile.building === 'lumber_camp' || tile.building === 'quarry') {
      const kind: ResourceKind =
        tile.building === 'farm' ? 'food' : tile.building === 'lumber_camp' ? 'wood' : 'stone';
      statsHtml = `
        <div class="tile-stats">
          <div class="stat-row"><span>Produces</span><strong>${CARGO_DEFS[kind].label} (${tile.productionRate[kind]}/mo)</strong></div>
          <div class="stat-row"><span>Stockpile</span><strong>${Math.floor(tile.stockpile[kind])} / ${SIM_CONFIG.MAX_TILE_STOCKPILE}</strong></div>
        </div>
      `;
    } else {
      const surfaceLabel =
        tile.roadSurface === 'none'
          ? 'None'
          : `${ROAD_DEFS[tile.roadSurface].label} (${ROAD_DEFS[tile.roadSurface].speedMultiplier}x)`;
      const allowedLabels = terrainDef.allowedRoadSurfaces
        .map((s) => ROAD_DEFS[s].label)
        .join(', ');
      statsHtml = `
        <div class="tile-stats">
          <div class="stat-row"><span>Terrain</span><strong>${terrainDef.label}</strong></div>
          <div class="stat-row"><span>Road</span><strong>${surfaceLabel}</strong></div>
          <div class="stat-row"><span>Allowed Roads</span><strong>${allowedLabels}</strong></div>
        </div>
      `;
    }

    const canUpgradeDirt =
      tile.roadMask > 0 &&
      tile.roadSurface === 'trail' &&
      isRoadSurfaceAllowedOnTerrain(tile.terrain, 'dirt');

    const canUpgradeCobble =
      tile.roadMask > 0 &&
      (tile.roadSurface === 'trail' || tile.roadSurface === 'dirt') &&
      this.sim.hasPlayerTech('cobblestone_roads');

    const canBuildStation =
      tile.building === 'none' && tile.terrain !== 'river' && tile.terrain !== 'mountain';

    let bodyHtml = '';
    if (this.menuSubtab === 'buy_vehicle') {
      const cards = (Object.keys(VEHICLE_DEFS) as VehicleKind[])
        .map((k) => {
          const d = VEHICLE_DEFS[k];
          const cap = this.sim.getVehicleCapacity(k);
          const disabled = this.sim.state.playerMoney < d.cost ? 'disabled' : '';
          return `
            <button class="submenu-card" data-buy-vehicle="${k}" ${disabled}>
              <span class="name">${d.label}</span>
              <span class="meta">$${d.cost} • Cap ${cap} • Spd ${d.speedHexPerSec}</span>
            </button>
          `;
        })
        .join('');
      bodyHtml = `
        <div class="submenu-grid">${cards}</div>
        <button class="action-btn" style="margin-top:6px" data-ctx="back">← Back</button>
      `;
    } else {
      bodyHtml = `
        <div class="context-actions">
          <button class="action-btn" data-ctx="build_road">
            <span>Build Road from here</span>
            <span class="action-cost">Click adjacent</span>
          </button>
          ${
            canBuildStation
              ? `<button class="action-btn" data-ctx="build_station" ${this.sim.state.playerMoney < SIM_CONFIG.STATION_BUILD_COST ? 'disabled' : ''}>
                  <span>Build Station</span>
                  <span class="action-cost">$${SIM_CONFIG.STATION_BUILD_COST}</span>
                </button>`
              : ''
          }
          ${
            canUpgradeDirt
              ? `<button class="action-btn" data-ctx="upgrade_dirt" ${this.sim.state.playerMoney < SIM_CONFIG.DIRT_UPGRADE_COST ? 'disabled' : ''}>
                  <span>Upgrade to Dirt Road</span>
                  <span class="action-cost">$${SIM_CONFIG.DIRT_UPGRADE_COST}</span>
                </button>`
              : ''
          }
          ${
            canUpgradeCobble
              ? `<button class="action-btn" data-ctx="upgrade_cobble" ${this.sim.state.playerMoney < SIM_CONFIG.COBBLE_UPGRADE_COST ? 'disabled' : ''}>
                  <span>Upgrade to Wide Road</span>
                  <span class="action-cost">$${SIM_CONFIG.COBBLE_UPGRADE_COST}</span>
                </button>`
              : ''
          }
          ${
            hasRoadOrBuilding
              ? `<button class="action-btn" data-ctx="open_buy_vehicle">
                  <span>Place Transporter</span>
                  <span class="action-cost">4 types →</span>
                </button>`
              : `<div class="tile-menu-sub" style="padding:2px 4px">Connect a road here to place transporters.</div>`
          }
        </div>
      `;
    }

    const title = city
      ? `${city.name} (${tile.building.replace('_', ' ')})`
      : tile.building !== 'none'
        ? tile.building.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())
        : terrainDef.label;

    this.menuEl.innerHTML = `
      <div class="tile-menu" style="left:${left}px; top:${top}px">
        <div class="tile-menu-header">
          <div>
            <div class="tile-menu-title">${title}</div>
            <div class="tile-menu-sub">Hex (${tile.q}, ${tile.r})</div>
          </div>
          <button class="close-btn" data-ctx="close">✕</button>
        </div>
        ${statsHtml}
        ${bodyHtml}
      </div>
    `;

    this.menuEl.querySelector('[data-ctx="close"]')?.addEventListener('click', () => {
      this.selectedHex = null;
      this.menuEl.innerHTML = '';
    });
    this.menuEl.querySelector('[data-ctx="build_road"]')?.addEventListener('click', () => {
      this.mode = 'build_road';
      this.roadAnchorHex = { ...this.selectedHex! };
      this.refreshUI();
    });
    this.menuEl.querySelector('[data-ctx="build_station"]')?.addEventListener('click', () => {
      const res = this.sim.buildStation(this.selectedHex!);
      this.showToast(res.ok ? 'Transport station built!' : res.reason ?? 'Cannot build');
      this.refreshUI();
    });
    this.menuEl.querySelector('[data-ctx="upgrade_dirt"]')?.addEventListener('click', () => {
      const res = this.sim.upgradeRoad(this.selectedHex!, 'dirt');
      this.showToast(res.ok ? 'Upgraded to Dirt Road!' : res.reason ?? 'Cannot upgrade');
      this.refreshUI();
    });
    this.menuEl.querySelector('[data-ctx="upgrade_cobble"]')?.addEventListener('click', () => {
      const res = this.sim.upgradeRoad(this.selectedHex!, 'cobble');
      this.showToast(res.ok ? 'Upgraded to Wide Road!' : res.reason ?? 'Cannot upgrade');
      this.refreshUI();
    });
    this.menuEl.querySelector('[data-ctx="open_buy_vehicle"]')?.addEventListener('click', () => {
      this.menuSubtab = 'buy_vehicle';
      this.renderContextMenu();
    });
    this.menuEl.querySelector('[data-ctx="back"]')?.addEventListener('click', () => {
      this.menuSubtab = 'main';
      this.renderContextMenu();
    });
    this.menuEl.querySelectorAll('[data-buy-vehicle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = (btn as HTMLElement).dataset.buyVehicle as VehicleKind;
        const res = this.sim.buyVehicle(kind, this.selectedHex!);
        if (res.ok && res.vehicle) {
          this.selectedVehicleId = res.vehicle.id;
          this.selectedHex = null;
          this.mode = 'pick_origin';
          this.showToast(`Bought ${res.vehicle.name} — pick origin tile to load cargo`);
          this.refreshUI();
        } else {
          this.showToast(res.reason ?? 'Could not purchase');
        }
      });
    });
  }

  private renderVehicleMenu(v: Vehicle): void {
    const tile = this.sim.getTile(v.pos);
    const wp = tile ? hexToWorld(tile.q, tile.r, tile.elevation) : { x: 0, y: 0 };
    const sp = this.renderer.worldToScreen(wp.x, wp.y);
    const left = Math.min(window.innerWidth - 280, Math.max(12, sp.x + 36));
    const top = Math.min(window.innerHeight - 260, Math.max(66, sp.y - 60));

    const orderText = v.order
      ? `${CARGO_DEFS[v.order.cargo].label}: (${v.order.origin.q},${v.order.origin.r}) → (${v.order.destination.q},${v.order.destination.r})`
      : 'No route assigned';

    this.menuEl.innerHTML = `
      <div class="tile-menu" style="left:${left}px; top:${top}px">
        <div class="tile-menu-header">
          <div>
            <div class="tile-menu-title">${v.name}</div>
            <div class="tile-menu-sub">State: ${v.state.replace('_', ' ')}</div>
          </div>
          <button class="close-btn" data-vctx="close">✕</button>
        </div>
        <div class="tile-stats">
          <div class="stat-row"><span>Order</span><strong>${orderText}</strong></div>
          <div class="stat-row"><span>Cargo</span><strong>${v.cargoAmount > 0 && v.cargoKind ? `${v.cargoAmount} ${v.cargoKind}` : 'Empty'}</strong></div>
          <div class="stat-row"><span>Trips / Earned</span><strong>${v.tripsCompleted} / $${v.totalEarned}</strong></div>
        </div>
        <div class="context-actions">
          <button class="action-btn" data-vctx="assign">
            <span>Assign Delivery Route</span>
            <span class="action-cost">Pick Origin → Dest</span>
          </button>
        </div>
      </div>
    `;

    this.menuEl.querySelector('[data-vctx="close"]')?.addEventListener('click', () => {
      this.selectedVehicleId = null;
      this.menuEl.innerHTML = '';
    });
    this.menuEl.querySelector('[data-vctx="assign"]')?.addEventListener('click', () => {
      this.mode = 'pick_origin';
      this.orderOriginHex = null;
      this.orderRepeat = true;
      this.refreshUI();
    });
  }

  private renderModeBanner(): void {
    if (this.mode === 'inspect') {
      this.bannerEl.innerHTML = '';
      return;
    }

    if (this.mode === 'build_road') {
      const hasCobble = this.sim.hasPlayerTech('cobblestone_roads');
      const roadBtns = (['trail', 'dirt', 'cobble'] as BuildableRoadSurface[])
        .map((surf) => {
          const def = ROAD_DEFS[surf];
          const locked = surf === 'cobble' && !hasCobble;
          return `<button class="hud-btn ${this.selectedRoadSurface === surf ? 'active' : ''}" data-road-surface="${surf}" ${locked ? 'disabled title="Research Cobblestone Roads to unlock"' : `title="${def.summary}"`}>${def.label} (${def.speedMultiplier}x)</button>`;
        })
        .join('');
      this.bannerEl.innerHTML = `
        <div class="mode-banner">
          <span>Road Mode: ${roadBtns} — click adjacent hexes</span>
          <button class="hud-btn" data-banner="done">Done (Esc)</button>
        </div>
      `;
    } else if (this.mode === 'pick_origin') {
      this.bannerEl.innerHTML = `
        <div class="mode-banner">
          <span>Step 1/2: Click the Origin tile to load cargo (Farm, Forest, Quarry, or Station)</span>
          <button class="hud-btn" data-banner="done">Cancel</button>
        </div>
      `;
    } else if (this.mode === 'pick_destination') {
      const cargoBtns = (['food', 'wood', 'stone'] as ResourceKind[])
        .map(
          (c) =>
            `<button class="hud-btn ${this.orderCargo === c ? 'active' : ''}" data-cargo="${c}">${CARGO_DEFS[c].label}</button>`
        )
        .join('');
      const repeatLabel = this.orderRepeat ? 'Repeat: On' : 'Repeat: One-time';
      this.bannerEl.innerHTML = `
        <div class="mode-banner">
          <span>Step 2/2: Pick Cargo ${cargoBtns} <button class="hud-btn ${this.orderRepeat ? 'active' : ''}" data-repeat="toggle">${repeatLabel}</button> then click Destination tile</span>
          <button class="hud-btn" data-banner="done">Cancel</button>
        </div>
      `;
    }

    this.bannerEl.querySelector('[data-banner="done"]')?.addEventListener('click', () => {
      this.cancelMode();
    });
    this.bannerEl.querySelector('[data-repeat="toggle"]')?.addEventListener('click', () => {
      this.orderRepeat = !this.orderRepeat;
      this.renderModeBanner();
    });
    this.bannerEl.querySelectorAll('[data-cargo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.orderCargo = (btn as HTMLElement).dataset.cargo as ResourceKind;
        this.renderModeBanner();
      });
    });
    this.bannerEl.querySelectorAll('[data-road-surface]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedRoadSurface = (btn as HTMLElement).dataset
          .roadSurface as BuildableRoadSurface;
        this.renderModeBanner();
      });
    });
  }

  private renderFleet(): void {
    const vehicles = this.sim.state.vehicles;
    if (vehicles.length === 0) {
      this.fleetEl.innerHTML = '';
      return;
    }
    this.fleetEl.innerHTML = vehicles
      .map((v) => {
        const sel = v.id === this.selectedVehicleId ? 'selected' : '';
        const cargoLabel = v.order ? CARGO_DEFS[v.order.cargo].label : 'Idle';
        return `
          <div class="fleet-chip ${sel}" data-vid="${v.id}">
            <span><strong>${v.name}</strong></span>
            <span class="cargo-pill">${cargoLabel} • $${v.totalEarned}</span>
          </div>
        `;
      })
      .join('');

    this.fleetEl.querySelectorAll('[data-vid]').forEach((el) => {
      el.addEventListener('click', () => {
        this.selectedVehicleId = (el as HTMLElement).dataset.vid!;
        this.selectedHex = null;
        this.mode = 'inspect';
        this.refreshUI();
      });
    });
  }

  private renderTechDrawer(): void {
    if (!this.showTechDrawer) {
      this.techEl.innerHTML = '';
      return;
    }

    const prevScrollTop = this.techEl.querySelector('.tech-drawer')?.scrollTop ?? 0;

    const s = this.sim.state;
    const activeCiv = CIV_TECHS.find((t) => t.id === s.civActiveResearch);
    const activeCivPct = activeCiv
      ? Math.min(100, Math.round((s.civResearchPoints / activeCiv.cost) * 100))
      : 100;

    const playerCards = PLAYER_TECHS.map((t) => {
      const unlocked = s.playerTechsUnlocked.includes(t.id as PlayerTechId);
      const prereqsMet = t.prerequisites.every((p) =>
        s.playerTechsUnlocked.includes(p as PlayerTechId)
      );
      const canBuy = !unlocked && prereqsMet && s.playerMoney >= t.cost;
      return `
        <div class="tech-card ${unlocked ? 'unlocked' : ''}">
          <div class="tech-card-head">
            <span>${t.name}</span>
            ${
              unlocked
                ? `<span style="color:var(--accent-green);font-size:11px">Unlocked</span>`
                : `<button class="hud-btn" data-ptech="${t.id}" ${canBuy ? '' : 'disabled'}>$${t.cost}</button>`
            }
          </div>
          <div class="tech-card-desc">${t.description}</div>
        </div>
      `;
    }).join('');

    const civCards = CIV_TECHS.map((t) => {
      const unlocked = s.civTechsUnlocked.includes(t.id as any);
      const isCurrent = s.civActiveResearch === t.id;
      return `
        <div class="tech-card ${unlocked ? 'unlocked' : ''}">
          <div class="tech-card-head">
            <span>${t.name}</span>
            <span style="font-size:11px;color:${unlocked ? 'var(--accent-green)' : isCurrent ? 'var(--accent-gold)' : 'var(--text-muted)'}">
              ${unlocked ? 'Discovered' : isCurrent ? `${activeCivPct}%` : `${t.cost} pts`}
            </span>
          </div>
          <div class="tech-card-desc">${t.description}</div>
          ${isCurrent ? `<div class="progress-bar"><div class="progress-fill" style="width:${activeCivPct}%"></div></div>` : ''}
        </div>
      `;
    }).join('');

    this.techEl.innerHTML = `
      <div class="tech-drawer">
        <div class="tile-menu-header">
          <div class="tile-menu-title">Technology Trees</div>
          <button class="close-btn" data-tech-close>✕</button>
        </div>
        <div class="tech-section-title">Player Transport Tech (Company Investment)</div>
        ${playerCards}
        <div class="tech-section-title" style="display:flex;justify-content:space-between;align-items:center">
          <span>Civilisation Tech (AI Researched)</span>
          ${
            activeCiv
              ? `<button class="hud-btn" data-sponsor ${s.playerMoney < SIM_CONFIG.SPONSOR_CIV_TECH_COST ? 'disabled' : ''}>Sponsor ($${SIM_CONFIG.SPONSOR_CIV_TECH_COST})</button>`
              : ''
          }
        </div>
        ${civCards}
      </div>
    `;

    const drawerEl = this.techEl.querySelector('.tech-drawer');
    if (drawerEl && prevScrollTop > 0) {
      drawerEl.scrollTop = prevScrollTop;
    }

    this.techEl.querySelector('[data-tech-close]')?.addEventListener('click', () => {
      this.showTechDrawer = false;
      this.renderHud();
      this.renderTechDrawer();
    });
    this.techEl.querySelectorAll('[data-ptech]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.ptech as PlayerTechId;
        const res = this.sim.researchPlayerTech(id);
        this.showToast(res.ok ? `Researched ${id.replace('_', ' ')}!` : res.reason ?? 'Failed');
        this.refreshUI();
      });
    });
    this.techEl.querySelector('[data-sponsor]')?.addEventListener('click', () => {
      const res = this.sim.sponsorCivTech();
      this.showToast(res.ok ? 'Sponsored civilisation research!' : res.reason ?? 'Failed');
      this.refreshUI();
    });
  }
}
