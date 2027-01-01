import {isWaterVehicle} from '@civtransport/sim';
import {
  CARGO_DEFS,
  CARGO_ICONS,
  CARGO_KINDS,
  BULK_CARGO_KINDS,
  producedCargoKinds,
  industryDefinition, processorInputCapacity,
  cargoTransitStatus,
  wharfThroughput,
  monthlyUpkeep,
  canVehicleEnterTile,
  DIRECTION_NAMES,
  mountainTopology,
  canAddRoadEdge,
  CITY_COLORS,
  directionBetween,
  hexNeighbor, hexNeighbors,
  GameSimulation,
  isRoadSurfaceAllowedOnTerrain,
  ROAD_DEFS,
  SIM_CONFIG,
  TERRAIN_DEFS,
  VEHICLE_DEFS,
  type BargeStop,
  type LoadingPolicy,
  type BuildableRoadSurface,
  type HexCoord,
  type PlayerTechId,
  type TechTrack,
  type TechId,
  type ResourceKind,
  type Vehicle,
  type VehicleKind,
} from '@civtransport/sim';
import { technologyTreeHtml, drawTechnologyLinks } from './technologyTree.js';
import { hexToWorld } from '../renderer/geometry.js';
import {
  DEFAULT_ZOOM,
  MAX_ZOOM,
  MIN_ZOOM,
  WorldCanvasRenderer,
  type RenderOverlayState,
} from '../renderer/canvasRenderer.js';
import { SpriteViewerController } from './spriteViewer.js';
import { RoadPlanner } from './roadPlanner.js';
import { cargoWeightLabel, cargoWeightDescription, cargoWeightClass, WEIGHT_CLASSES, weightClassCapacities } from './cargoLabels.js';
import { EconomicsDialog } from './economicsDialog.js';
import { OperationsDialog } from './operationsDialog.js';
import { wharfDetailsHtml } from './wharfDetails.js';
import { stationDetailsHtml } from './stationDetails.js';
import { initialOrderDraft, vehicleDetails } from './vehicleDetails.js';
import type { SavedView } from './gameSave.js';
import { MapGestures, transformCamera, type CameraTransform, type Point } from './mapGestures.js';

type InteractionMode = 'inspect' | 'build_road' | 'pick_origin' | 'pick_destination' | 'barge_order';

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const VEHICLE_ICONS: Record<VehicleKind, string> = {
  runner: '🏃',
  donkey: '🫏',
  horse: '🐴',
  horse_cart: '🛒',
  ox_cart: '🐂',
  barge: '⛵',
  handcart:'🛒',
  sailboat:'⛵',
};

const TERRAIN_ICONS: Record<string, string> = {
  plains: '🌿',
  forest: '🌲',
  hills: '⛰️',
  mountain: '🏔️',
  marsh: '🌾',
  river: '🌊',
};

export class AppController {
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private sim: GameSimulation;
  private renderer: WorldCanvasRenderer;

  private hudEl: HTMLElement;
  private menuEl: HTMLElement;
  private bannerEl: HTMLElement;
  private techEl: HTMLElement;
  private toastEl: HTMLElement;
  private tooltipEl: HTMLElement;
  private spriteViewerHostEl: HTMLElement;
  private mapControlsEl: HTMLElement;
  private economics: EconomicsDialog;
  private operations: OperationsDialog;
  private spriteViewer: SpriteViewerController | null = null;

  private bargeCargo:ResourceKind[]=[...BULK_CARGO_KINDS];
  private bargeStops:BargeStop[]=[];
  private orderFinalCity:HexCoord|undefined;
  private orderLoading:LoadingPolicy={mode:'available',percent:75,timeoutSeconds:24};
  private speed = 1;
  private paused = false;
  private mode: InteractionMode = 'inspect';
  private hoveredHex: HexCoord | null = null;
  private hoveredVehicleId:string|null=null;
  private showTransportBars=false;
  private selectedHex: HexCoord | null = null;
  private selectedVehicleId: string | null = null;
  private sellConfirmId:string|null=null;
  private menuSubtab: 'main' | 'buy_vehicle' = 'main';
  private showTechDrawer = false;
  private techTrack:TechTrack='player';
  private techSelection:Record<TechTrack,TechId>={player:'pack_saddles',civ:'granaries'};
  private techSignature='';
  private techScroll:Record<TechTrack,{left:number;top:number}>={player:{left:0,top:0},civ:{left:0,top:0}};

  private readonly roadPlanner: RoadPlanner;
  private roadBannerSignature = '';
  private orderOriginHex: HexCoord | null = null;
  private orderCargo: ResourceKind = 'food';
  private orderRepeat = true;

  private readonly gestures = new MapGestures();
  private readonly uiPointers = new Set<number>();
  private mapPointerType = 'mouse';
  private moreOpen = false;
  private keysPressed = new Set<string>();
  private toastTimer = 0;
  private uiRefreshAccum = 0;
  private menuSignature = '';
  private tooltipsEnabled = true;
  private readonly windowEvents=new AbortController();

  constructor(root: HTMLElement, sim: GameSimulation, private readonly onGameMenu?:()=>void, savedView?:SavedView) {
    this.root = root;
    this.sim = sim;
    this.roadPlanner = new RoadPlanner(sim);

    this.root.innerHTML = `
      <canvas id="game-canvas"></canvas>
      <div class="hud-top" id="hud-top"></div>
      <div id="map-controls" class="map-controls" role="group" aria-label="Map controls">
        <button class="hud-btn" data-map-action="out" aria-label="Zoom out" title="Zoom out">−</button>
        <button class="hud-btn" data-map-action="in" aria-label="Zoom in" title="Zoom in">+</button>
        <button class="hud-btn map-home" data-map-action="home" aria-label="Return to starting view" title="Return to starting view">Home</button>
      </div>
      <div id="tile-menu-host"></div>
      <div id="mode-banner-host"></div>
      <div id="tech-drawer-host"></div>
      <div id="toast-host"></div>
      <div id="hex-tooltip" class="hex-tooltip"></div>
      <div id="sprite-viewer-host"></div>
    `;

    this.canvas = this.root.querySelector('#game-canvas') as HTMLCanvasElement;
    this.hudEl = this.root.querySelector('#hud-top') as HTMLElement;
    this.mapControlsEl = this.root.querySelector('#map-controls') as HTMLElement;
    this.menuEl = this.root.querySelector('#tile-menu-host') as HTMLElement;
    this.bannerEl = this.root.querySelector('#mode-banner-host') as HTMLElement;
    this.techEl = this.root.querySelector('#tech-drawer-host') as HTMLElement;
    this.toastEl = this.root.querySelector('#toast-host') as HTMLElement;
    this.tooltipEl = this.root.querySelector('#hex-tooltip') as HTMLElement;
    this.spriteViewerHostEl = this.root.querySelector('#sprite-viewer-host') as HTMLElement;

    this.economics = new EconomicsDialog(this.root,this.sim);
    this.operations = new OperationsDialog(this.root,this.sim,id=>this.locateVehicle(id),coord=>this.locateTile(coord));
    this.renderer = new WorldCanvasRenderer(this.canvas, this.sim);
    this.renderer.resize();
    if(savedView){
      this.renderer.acknowledgeExistingEvents();
      this.renderer.camera={...savedView.camera};this.speed=savedView.speed;this.paused=savedView.paused;
      this.tooltipsEnabled=savedView.tooltipsEnabled;this.showTransportBars=savedView.showTransportBars;
    }
    this.bindEvents();
    this.refreshUI();
  }

  /** Session owner stops ticking while its modal is open. */
  public releaseInput():void {
    this.keysPressed.clear();this.uiPointers.clear();this.gestures.reset();this.clearHover();
    this.canvas.classList.remove('dragging');this.setMoreOpen(false);
  }

  public dispose():void {
    this.windowEvents.abort();this.releaseInput();this.operations.close();
    if(this.spriteViewer)this.closeSpriteViewer();
  }

  public get simulationRunning():boolean {return !this.paused&&!this.spriteViewer;}

  public saveView():SavedView {
    return {camera:{...this.renderer.camera},speed:this.speed,paused:this.paused,
      tooltipsEnabled:this.tooltipsEnabled,showTransportBars:this.showTransportBars};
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

    if(this.uiPointers.size===0)this.operations.refresh(dtSec);
    this.uiRefreshAccum += dtSec;
    if (this.uiRefreshAccum >= 0.25) {
      this.uiRefreshAccum = 0;
      const activeEl = document.activeElement;
      this.renderHud();
      if (this.mode === 'build_road' && this.uiPointers.size === 0) this.renderModeBanner();
      if (!this.economics.open && (this.selectedHex || this.selectedVehicleId) && this.uiPointers.size === 0 && !this.menuEl.contains(activeEl)) {
        this.renderContextMenu();
      }
      if (this.showTechDrawer && !this.paused && this.uiPointers.size === 0) {
        this.renderTechDrawer();
      }
    }
  }

  private buildOverlayState(): RenderOverlayState {
    const roadDraft = this.mode === 'build_road' ? {
      path: this.roadPlanner.path,
      quote: this.roadPlanner.quote(),
      candidate: this.roadPlanner.candidate(this.hoveredHex),
      surface: this.roadPlanner.surface,
    } : null;

    let routePreview: HexCoord[] | null = null;
    if (
      this.mode === 'pick_destination' &&
      this.orderOriginHex &&
      this.hoveredHex &&
      this.selectedVehicleId
    ) {
      const v = this.sim.knownVehicles.find((x) => x.id === this.selectedVehicleId);
      if (v) {
        routePreview = this.sim.previewRoute(this.orderOriginHex, this.hoveredHex, v.kind);
      }
    }

    return {
      hoveredHex: this.hoveredHex,
      hoveredVehicleId:this.hoveredVehicleId,
      showTransportBars:this.showTransportBars,
      selectedHex: this.selectedHex,
      selectedVehicleId: this.selectedVehicleId,
      roadDraft,
      roadBlockedReason: roadDraft?.candidate?.reason ?? roadDraft?.quote.reason ?? null,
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
    const signal=this.windowEvents.signal;
    window.addEventListener('resize', () => this.renderer.resize(),{signal});

    window.addEventListener('keydown', (e) => {
      if(this.operations.open||this.economics.open||this.root.querySelector('dialog.game-session-dialog[open]'))return; // native dialog keyboard handling; preserve current map/order mode
      const k = e.key.toLowerCase();
      if (this.spriteViewer) {
        if (k === 'escape') {
          this.closeSpriteViewer();
        }
        return;
      }
      if(this.showTechDrawer&&this.techEl.contains(e.target as Node)){
        if(k==='escape'){this.showTechDrawer=false;this.renderHud();this.renderTechDrawer();}
        return; // keyboard scrolling and selection are handled inside the tree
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
    },{signal});

    window.addEventListener('keyup', (e) => {
      this.keysPressed.delete(e.key.toLowerCase());
    },{signal});

    // Track UI contacts so periodic DOM refreshes cannot replace a button
    // between touch-down and touch-up or disrupt a scrolling panel.
    window.addEventListener('pointerdown', (e) => {
      if (e.target !== this.canvas) this.uiPointers.add(e.pointerId);
    }, {capture:true,signal});
    const clearUiPointer = (e: PointerEvent): void => { this.uiPointers.delete(e.pointerId); };
    window.addEventListener('pointerup', clearUiPointer, {capture:true,signal});
    window.addEventListener('pointercancel', clearUiPointer, {capture:true,signal});
    window.addEventListener('blur', () => {
      this.keysPressed.clear();
      this.uiPointers.clear();
      this.gestures.reset();
      this.canvas.classList.remove('dragging');
      this.clearHover();
    },{signal});

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      // A touch long-press is not the desktop right-click cancel shortcut.
      if (this.mapPointerType === 'mouse') this.cancelMode();
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.spriteViewer || (e.pointerType === 'mouse' && ![0, 1, 2].includes(e.button))) return;
      // Ignore a different pointer device while a gesture is in progress.
      if (this.gestures.active && e.pointerType !== this.mapPointerType) return;
      this.mapPointerType = e.pointerType;
      this.setMoreOpen(false);
      this.gestures.start(e.pointerId, this.canvasPoint(e), e.pointerType === 'mouse' ? 5 : 9, e.button === 0);
      this.canvas.setPointerCapture(e.pointerId);
      if (e.pointerType !== 'mouse' || this.gestures.navigating) this.clearHover();
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.gestures.active) {
        const gesture = this.gestures.move(e.pointerId, this.canvasPoint(e));
        if (gesture) {
          this.applyMapTransform(gesture);
          this.canvas.classList.add('dragging');
          this.clearHover();
        }
        return;
      }
      if (e.pointerType !== 'mouse' || this.spriteViewer) return;
      const point = this.canvasPoint(e);
      this.hoveredHex = this.renderer.pickHexAtScreen(point.x, point.y);
      this.hoveredVehicleId=this.renderer.pickVehicleAtScreen(point.x,point.y);
      this.renderTooltip(e.clientX, e.clientY);
    });

    this.canvas.addEventListener('pointerleave', () => this.clearHover());

    const finishPointer = (e: PointerEvent, cancelled: boolean): void => {
      if (!this.gestures.has(e.pointerId)) return;
      const tap = this.gestures.end(e.pointerId, this.canvasPoint(e), cancelled);
      if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
      if (!this.gestures.active) this.canvas.classList.remove('dragging');
      // Pointer capture retargets release events even over a panel; that must
      // never count as a map tap.
      if (tap && document.elementFromPoint(e.clientX, e.clientY) === this.canvas) {
        this.handleCanvasClick(tap.x, tap.y, e.pointerType !== 'mouse');
      }
    };
    this.canvas.addEventListener('pointerup', (e) => finishPointer(e, false));
    this.canvas.addEventListener('pointercancel', (e) => finishPointer(e, true));
    this.canvas.addEventListener('lostpointercapture', (e) => finishPointer(e, true));

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const point = this.canvasPoint(e);
      this.applyMapTransform({ from: point, to: point, scale: e.deltaY < 0 ? 1.12 : 1 / 1.12 });
    }, { passive: false });

    this.mapControlsEl.querySelectorAll<HTMLButtonElement>('[data-map-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.mapAction === 'home') {
          this.renderer.camera = { x: 0, y: 0, zoom: DEFAULT_ZOOM };
        } else {
          const rect = this.canvas.getBoundingClientRect();
          const centre = { x: rect.width / 2, y: rect.height / 2 };
          this.applyMapTransform({ from: centre, to: centre, scale: btn.dataset.mapAction === 'in' ? 1.35 : 1 / 1.35 });
        }
        this.clearHover();
      });
    });
  }

  private canvasPoint(e: { clientX: number; clientY: number }): Point {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private applyMapTransform(gesture: CameraTransform): void {
    const rect = this.canvas.getBoundingClientRect();
    this.renderer.camera = transformCamera(this.renderer.camera, { x: rect.width, y: rect.height }, gesture, MIN_ZOOM, MAX_ZOOM);
  }

  private clearHover(): void {
    this.hoveredHex = null;
    this.hoveredVehicleId=null;
    this.tooltipEl.style.display = 'none';
  }

  private setMoreOpen(open: boolean): void {
    this.moreOpen = open;
    this.hudEl.classList.toggle('more-open', open);
    this.hudEl.querySelector('[data-action="more"]')?.setAttribute('aria-expanded', String(open));
  }

  private handleCanvasClick(sx: number, sy: number, touch = false): void {
    const clickedHex = this.renderer.pickHexAtScreen(sx, sy);
    if(!clickedHex && this.mode!=='inspect'){this.showToast('Choose a discovered tile');return;}

    if (this.mode === 'build_road') {
      if (!clickedHex) return;
      const res = this.roadPlanner.append(clickedHex);
      if (!res.ok) this.showToast(res.reason ?? 'Cannot plan road');
      this.refreshUI();
      return;
    }

    if(this.mode==='barge_order'){
      if(!clickedHex||!this.sim.dockWater(clickedHex)){this.showToast('Select a freshwater wharf');return;}
      const prev=this.bargeStops.at(-1);
      if(prev&&prev.wharf.q===clickedHex.q&&prev.wharf.r===clickedHex.r){this.showToast('Choose a different next wharf');return;}
      this.bargeStops.push({wharf:{...clickedHex},load:prev?[]:[...BULK_CARGO_KINDS],unload:prev?[...BULK_CARGO_KINDS]:[]});
      this.refreshUI();return;
    }
    if (this.mode === 'pick_origin') {
      if (!clickedHex) return;
      const tile = this.sim.getKnownTile(clickedHex);
      if (!tile) return;
      const vehicle=this.sim.knownVehicles.find(v=>v.id===this.selectedVehicleId);
      if(isWaterVehicle(vehicle?.kind)&&tile.building!=='wharf'){this.showToast('Choose a compatible dock');return;}
      this.orderOriginHex = clickedHex;
      // Auto-select from the source unless already carrying an existing load.
      const selected = this.sim.knownVehicles.find(v => v.id === this.selectedVehicleId);
      if (selected?.cargoKind && selected.cargoAmount > 0) this.orderCargo = selected.cargoKind;
      else this.orderCargo = producedCargoKinds(tile)[0] ?? this.orderCargo;
      this.mode = 'pick_destination';
      this.refreshUI();
      return;
    }

    if (this.mode === 'pick_destination') {
      if (!clickedHex || !this.orderOriginHex || !this.selectedVehicleId) return;
      const selected=this.sim.knownVehicles.find(v=>v.id===this.selectedVehicleId);
      const res = isWaterVehicle(selected?.kind)?this.sim.assignBargeOrder(selected.id,{stops:[
        {wharf:this.orderOriginHex,load:[...this.bargeCargo],unload:[]},{wharf:clickedHex,load:[],unload:[...this.bargeCargo]}],repeat:this.orderRepeat}):this.sim.assignOrder(this.selectedVehicleId, {
        origin: this.orderOriginHex,
        destination: clickedHex,
        cargo: this.orderCargo,
        repeat: this.orderRepeat,
        finalCity:this.orderFinalCity,loading:this.orderLoading,
      });
      if (res.ok) {
        const v = this.sim.knownVehicles.find(v => v.id === this.selectedVehicleId);
        this.showToast(v?.blockedReason
          ? `Order assigned — blocked: ${v.blockedReason}`
          : `Route assigned: ${CARGO_DEFS[this.orderCargo].label} delivery started!`);
        this.mode = 'inspect';
        this.orderOriginHex = null;
      } else {
        this.showToast(res.reason ?? 'Route blocked — connect both tiles with roads');
      }
      this.refreshUI();
      return;
    }

    this.menuEl.querySelector('.tile-menu')?.scrollTo(0, 0);
    // Default inspect mode: check if clicking a transporter sprite first
    const clickedVehicle = this.renderer.pickConflictAtScreen(sx,sy,touch) ?? this.renderer.pickExpeditionAtScreen(sx,sy,touch) ?? this.renderer.pickVehicleAtScreen(sx, sy, touch);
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
    this.roadPlanner.cancel();
    this.orderOriginHex = null;
    this.selectedHex = null;
    this.selectedVehicleId = null;
    this.canvas.classList.remove('crosshair');
    this.refreshUI();
  }

  private setMapControlsInert(inert: boolean): void {
    for (const el of [this.hudEl, this.mapControlsEl, this.menuEl, this.bannerEl, this.techEl]) {
      el.inert = inert;
    }
  }

  private openSpriteViewer(): void {
    if (this.spriteViewer) return;
    this.keysPressed.clear();
    this.gestures.reset();
    this.canvas.classList.remove('dragging');
    this.clearHover();
    this.setMoreOpen(false);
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
    const more = this.hudEl.querySelector<HTMLButtonElement>('[data-action="more"]');
    if (more && more.getClientRects().length > 0) more.focus();
    else this.hudEl.querySelector<HTMLButtonElement>('[data-action="sprites"]')?.focus();
  }

  private showToast(msg: string): void {
    this.toastTimer = 2.6;
    this.toastEl.innerHTML = `<div class="toast">${msg}</div>`;
  }

  private renderTooltip(clientX: number, clientY: number): void {
    if (this.spriteViewer || !this.tooltipsEnabled) {
      this.tooltipEl.style.display = 'none';
      return;
    }

    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;

    let title = '';
    const chips: string[] = [];
    const hints: string[] = [];
    const chip = (icon: string, text: string) =>
      chips.push(`<span class="tt-chip"><i>${icon}</i>${text}</span>`);
    const labelize = (s: string) =>
      s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

    const vid = this.renderer.pickVehicleAtScreen(sx, sy);
    const vehicle = vid ? this.sim.knownVehicles.find((x) => x.id === vid) : null;

    const groupId=this.renderer.pickExpeditionAtScreen(sx,sy);
    const group=this.sim.knownExpeditions.find(g=>g.id===groupId);
    const unit=this.sim.knownConflictPeople.find(g=>g.id===this.renderer.pickConflictAtScreen(sx,sy));
    if(unit){
      title=unit.role==='scout'?'Rebel scout':unit.role==='city'?'City infantry':'Rebel infantry';
      chip('♥',Math.ceil(unit.health)+' HP');chip('⏱️',labelize(unit.status));hints.push('Autonomous · inspect only');
    }else if(group){
      title=group.playerOwned?'Company explorer':group.kind==='adventurer'?'Adventurers':'Settlers';
      chip('👥',String(group.people));chip('🏡',this.sim.knownCities.find(c=>c.id===group.homeId)?.name??'');
      chip('⏱️',labelize(group.status));
      if(group.kind==='adventurer')chip('⚡',group.endurance.toFixed(1)+' endurance');
      hints.push('Independent civilisation group');
    } else if (vehicle) {
      title = `${VEHICLE_ICONS[vehicle.kind]} ${vehicle.name}`;
      chip('⏱️', vehicle.paused?'Paused':labelize(vehicle.state));
      chip(
        vehicle.cargoKind && vehicle.cargoAmount > 0 ? CARGO_ICONS[vehicle.cargoKind] : '📦',
        vehicle.cargoKind && vehicle.cargoAmount > 0 ? `${vehicle.cargoAmount} · ${cargoWeightClass(vehicle.cargoKind).icon} ${cargoWeightClass(vehicle.cargoKind).label}` : 'Empty'
      );
      chip('🔁', `${vehicle.tripsCompleted}`);
      chip('💰', `$${Math.round(vehicle.totalEarned)}`);
      chip('⚡', `${Math.round(vehicle.stamina*100)}%${vehicle.recovering?' ↻':''}`);
      if(vehicle.cargoAmount>0){const t=cargoTransitStatus(vehicle.cargoLots);chip('⏳',t.oldestSeconds===null?'Age unknown':`${Math.floor(t.oldestSeconds)}s · ${Math.round(t.retention!*100)}% value`);}
      if (vehicle.order) {
        hints.push(`${CARGO_ICONS[vehicle.order.cargo]} route — click to manage`);
      } else {
        hints.push('👆 click to assign a delivery');
      }
    } else if (this.hoveredHex) {
      const tile = this.sim.getKnownTile(this.hoveredHex);
      if (!tile) {
        this.tooltipEl.style.display = 'none';
        return;
      }
      const tDef = TERRAIN_DEFS[tile.terrain];
      const city = this.sim.getKnownCityAt(this.hoveredHex);
      const produced = producedCargoKinds(tile);

      if (city) {
        const ci = this.sim.knownCities.indexOf(city);
        const dot = `<span class="tt-dot" style="background:${CITY_COLORS[ci % CITY_COLORS.length]}"></span>`;
        title = `${dot}🏙️ ${city.name}`;
        chip('👥', `${Math.round(city.population)}/${city.housingCapacity}`);
        chip('🌾', `${city.foodLastSurplus >= 0 ? '+' : ''}${city.foodLastSurplus.toFixed(1)}/mo`);
        chip('💰', `${Math.round(city.wealth)}`);
        if (tile.building === 'city_hall') {
          chip('✉️', `${Math.floor(tile.stockpile.mail)} · ${cargoWeightClass('mail').icon} Light`);
        }
        const proj = city.activeProject && this.sim.isDiscovered(city.activeProject.targetCoord) ? city.activeProject : null;
        if (proj) {
          const remaining = (Object.keys(proj.quota) as ResourceKind[])
            .map((k) => `${CARGO_ICONS[k]}${Math.max(0, (proj.quota[k] ?? 0) - (proj.delivered[k] ?? 0))}`)
            .join(' ');
          hints.push(
            `🔨 ${proj.kind.replace('_', ' ')} ${Math.round((proj.progressMonths / proj.totalMonths) * 100)}% — needs ${remaining}`
          );
        }
      } else if(tile.building==='wharf'){
        title='Wharf';const flow=wharfThroughput(this.sim.state,tile)!;
        chip('📦',`${Math.floor(flow.stock)}/${flow.capacity}`);
        const recent=flow.last??flow.current;chip('⇄',`${recent.incoming} in / ${recent.outgoing} out`);
        hints.push('Click for cargo throughput');
      } else if (produced.length) {
        title = `${CARGO_ICONS[produced[0]]} ${labelize(tile.building)}`;
        for (const kind of produced) {
          chip(CARGO_ICONS[kind], `+${tile.productionRate[kind]}/mo · ${cargoWeightClass(kind).icon} ${cargoWeightClass(kind).label} · ${Math.floor(tile.stockpile[kind])}/${SIM_CONFIG.MAX_TILE_STOCKPILE}`);
        }
      } else {
        title = tile.building !== 'none' ? labelize(tile.building) : tDef.label;
        chip(TERRAIN_ICONS[tile.terrain] ?? '🗺️', tDef.label);
      }

      if(tile.building==='station'){
        chip('📦',CARGO_KINDS.filter(c=>tile.stockpile[c]>0).map(c=>CARGO_ICONS[c]+Math.floor(tile.stockpile[c])).join(' · ')||'Empty');
        hints.push('Click for stored cargo');
      }
      if (tile.roadMask > 0 && tile.roadSurface !== 'none') {
        const rDef = ROAD_DEFS[tile.roadSurface];
        chip('🛣️', `${rDef.label} ×${rDef.speedMultiplier}`);
        hints.push(tile.roadOwner === 'public' ? 'Public road' : 'Player road');
        hints.push(
          tile.roadSurface === 'cobble'
            ? '↔️ overtaking allowed'
            : '🚫 single lane — no overtaking'
        );
      } else if (tile.terrain === 'river') {
        hints.push('🌉 needs a Timber Bridge');
      } else if (tile.terrain === 'mountain' || tile.terrain === 'marsh') {
        hints.push('⚠️ carts need a Cobblestone Road here');
      } else if (produced.length) {
        hints.push('⚠️ no road — connect one to haul goods out');
      } else if (!city && tile.building === 'none') {
        hints.push(`🛣️ ${tDef.allowedRoadSurfaces.map((s) => ROAD_DEFS[s].label).join(' · ')}`);
      }

      // Flag foreign territory so the boundary is legible on hover
      if (!city) {
        const owner = this.sim.getKnownTerritoryOwner(this.hoveredHex);
        if (owner) hints.push(`🚩 ${owner.name} territory`);
      }

      if (this.mode === 'build_road') {
        const check = this.roadPlanner.candidate(this.hoveredHex);
        const anchor = this.roadPlanner.anchor;
        if (check && anchor) {
          const quote = this.roadPlanner.quote();
          hints.unshift(check.valid && check.ok
            ? `🛣️ +$${check.cost - quote.cost} · Total $${check.cost}`
            : `⛔ ${check.reason}`);
          const previous = this.roadPlanner.path.at(-2);
          const exit = directionBetween(anchor, this.hoveredHex);
          if (exit >= 0) {
            const entry = previous ? directionBetween(anchor, previous) : -1;
            hints.unshift(`${entry >= 0 ? 'Entry ' + DIRECTION_NAMES[entry] + ' → ' : ''}Exit ${DIRECTION_NAMES[exit]}`);
          }
        }
      }
    }

    if (!title && this.renderer.isFogAtScreen(sx,sy))title='Unexplored territory';
    if (!title) {
      this.tooltipEl.style.display = 'none';
      return;
    }

    const chipsHtml = chips.length ? `<div class="tt-chips">${chips.join('')}</div>` : '';
    const hintsHtml = hints.map((h) => `<div class="tt-hint">${h}</div>`).join('');
    this.tooltipEl.innerHTML = `<div class="tt-title">${title}</div>${chipsHtml}${hintsHtml}`;
    this.tooltipEl.style.display = 'block';
    this.tooltipEl.style.left = `${Math.max(4, Math.min(window.innerWidth - 250, clientX + 16))}px`;
    this.tooltipEl.style.top = `${Math.max(4, Math.min(window.innerHeight - 150, clientY + 18))}px`;
  }

  private refreshUI(): void {
    this.root.dataset.mapMode = this.mode;
    this.canvas.classList.toggle('crosshair', this.mode !== 'inspect');
    this.renderHud();
    this.renderContextMenu();
    this.renderModeBanner();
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
            <span class="hud-label">Known Cities / Pop</span>
            <span class="hud-value" data-hud="cities"></span>
          </div>
          <div class="hud-stat">
            <span class="hud-label">Known Prosperity</span>
            <span class="hud-value" data-hud="prosperity"></span>
          </div>
        </div>

        <div class="hud-group">
          ${this.onGameMenu?'<button class="hud-btn" data-action="game-menu">Game</button>':''}
          <button class="hud-btn" data-action="pause">Pause</button>
          <button class="hud-btn" data-speed="1">1x</button>
          <button class="hud-btn" data-speed="3">3x</button>
          <button class="hud-btn" data-speed="10">10x</button>
          <button class="hud-btn" data-action="tech"></button>
          ${this.sim.mode==='conflict'?'<button class="hud-btn" data-action="defence-alert" hidden>Defence alert</button>':''}
          <button class="hud-btn hud-more" data-action="more" aria-expanded="false" aria-controls="hud-extra">More</button>
          <div class="hud-extra" id="hud-extra">
            <button class="hud-btn" data-action="fleet">Transporters</button>
            <button class="hud-btn" data-action="tasks">Tasks</button>
            <button class="hud-btn" data-action="economics">Economics</button>
            <button class="hud-btn" data-action="transport-bars" title="Green: stamina; blue: recovering; gold/red: cargo value remaining" aria-pressed="false">⚡ ⏳ Bars</button>
            <button class="hud-btn" data-action="sprites" title="Inspect all 5 transporter sprites up close">
              Sprites
            </button>
            <button class="hud-btn" data-action="tooltips" title="Toggle hover tooltips">
              Tips
            </button>
            <button class="hud-btn primary" data-action="quickstart" title="Build starter roads to Farm, Forest & Quarry and deploy 3 donkeys">
              Auto-Start Demo
            </button>
          </div>
        </div>
      `;

      this.hudEl.querySelector('[data-action="game-menu"]')?.addEventListener('click',()=>{this.releaseInput();this.onGameMenu?.();});
      this.hudEl.querySelector('[data-action="more"]')?.addEventListener('click', () => {
        this.setMoreOpen(!this.moreOpen);
      });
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
        this.setMoreOpen(false);
        this.releaseInput();
        this.showTechDrawer = !this.showTechDrawer;
        this.renderHud();
        this.renderTechDrawer();
      });
      this.hudEl.querySelector('[data-action="fleet"]')?.addEventListener('click',()=>{this.releaseInput();this.operations.show('fleet');});
      this.hudEl.querySelector('[data-action="defence-alert"]')?.addEventListener('click',()=>{this.releaseInput();this.operations.show('tasks');});
      this.hudEl.querySelector('[data-action="tasks"]')?.addEventListener('click',()=>{this.releaseInput();this.operations.show('tasks');});
      this.hudEl.querySelector('[data-action="economics"]')?.addEventListener('click',()=>{this.keysPressed.clear();this.economics.show(this.selectedVehicleId);});
      this.hudEl.querySelector('[data-action="transport-bars"]')?.addEventListener('click',()=>{this.showTransportBars=!this.showTransportBars;this.renderHud();});
      this.hudEl.querySelector('[data-action="sprites"]')?.addEventListener('click', () => {
        this.openSpriteViewer();
      });
      this.hudEl.querySelector('[data-action="tooltips"]')?.addEventListener('click', () => {
        this.setMoreOpen(false);
        this.tooltipsEnabled = !this.tooltipsEnabled;
        if (!this.tooltipsEnabled) this.tooltipEl.style.display = 'none';
        this.renderHud();
      });
      this.hudEl.querySelector('[data-action="quickstart"]')?.addEventListener('click', () => {
        this.setMoreOpen(false);
        if (this.mode === 'build_road') this.cancelMode();
        this.runQuickStartDemo();
      });
    }

    const s = this.sim.state;
    const totalPop = Math.round(this.sim.knownCities.reduce((sum, c) => sum + c.population, 0));
    const dateStr = `Y${s.year} ${MONTH_NAMES[s.monthOfYear - 1]}`;

    const setText = (selector: string, text: string): void => {
      const el = this.hudEl.querySelector(selector);
      if (el && el.textContent !== text) el.textContent = text;
    };

    setText('[data-hud="funds"]', `$${Math.round(s.playerMoney)}`);
    setText('[data-hud="date"]', dateStr);
    setText('[data-hud="cities"]', `${this.sim.knownCities.length} / ${totalPop}`);
    setText('[data-hud="prosperity"]', `${this.sim.getProsperityScore(true)}`);
    const alertBtn=this.hudEl.querySelector<HTMLElement>('[data-action="defence-alert"]');
    if(alertBtn){const n=this.sim.knownCities.filter(c=>this.sim.cityWarning(c.id)).length;alertBtn.hidden=n===0;alertBtn.textContent=n+' defence alert'+(n===1?'':'s');}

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

    const barsBtn=this.hudEl.querySelector('[data-action="transport-bars"]');
    barsBtn?.classList.toggle('active',this.showTransportBars);barsBtn?.setAttribute('aria-pressed',String(this.showTransportBars));
    const tipsBtn = this.hudEl.querySelector('[data-action="tooltips"]');
    if (tipsBtn) tipsBtn.classList.toggle('active', this.tooltipsEnabled);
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

    if(roadPaths.some(path=>path.some(c=>!this.sim.isDiscovered(c)))){this.showToast('Starter routes are not discovered');return;}
    // Compute exact sequential road cost (accounting for tiles becoming roaded along the chain)
    let estimatedRoadCost = 0;
    const simulatedRoaded = new Set<string>();
    const simulatedEdges = new Set<string>();
    const tileRoadCost = (c: HexCoord): number => {
      const t = this.sim.getKnownTile(c);
      if (!t) return 0;
      let cost = TERRAIN_DEFS[t.terrain].roadCost;
      if (t.terrain === 'river' && this.sim.hasPlayerTech('timber_bridges')) {
        cost = Math.round(cost * SIM_CONFIG.TIMBER_BRIDGES_COST_MULT);
      }
      return cost;
    };
    const isRoaded = (c: HexCoord): boolean => {
      const k = `${c.q},${c.r}`;
      return simulatedRoaded.has(k) || (this.sim.getKnownTile(c)?.roadMask ?? 0) !== 0;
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
        if (!isRoaded(a)) {
          segCost += Math.round(tileRoadCost(a) * SIM_CONFIG.ROAD_ANCHOR_TILE_FRACTION);
        }
        segCost += isRoaded(b)
          ? Math.round(tileRoadCost(b) * SIM_CONFIG.ROAD_JUNCTION_TILE_FRACTION)
          : tileRoadCost(b);
        estimatedRoadCost += Math.max(SIM_CONFIG.MIN_ROAD_SEGMENT_COST, segCost);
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

  private clearMenu(): void {
    this.menuSignature = '';
    if (this.menuEl.innerHTML !== '') this.menuEl.innerHTML = '';
  }

  private renderContextMenu(): void {
    if (this.mode !== 'inspect') {
      this.sellConfirmId=null;
      this.clearMenu();
      return;
    }

    if (this.selectedVehicleId) {
      const unit=this.sim.knownConflictPeople.find(x=>x.id===this.selectedVehicleId);
      if(unit){
        const title=unit.role==='scout'?'Rebel scout':unit.role==='city'?'City infantry':'Rebel infantry';
        const tile=this.sim.getKnownTile(unit.pos)!;const p=hexToWorld(tile.q,tile.r,tile.elevation),screen=this.renderer.worldToScreen(p.x,p.y);
        const atHall=unit.role==='city'&&tile.building==='city_hall';
        const signature='conflict|'+unit.id+'|'+Math.ceil(unit.health)+'|'+unit.status+'|'+atHall;
        if(this.menuSignature!==signature){
          this.menuSignature=signature;
          this.menuEl.innerHTML='<div class="tile-menu"><div class="tile-menu-header"><div><div class="tile-menu-title">'+title+'</div><div class="tile-menu-sub">Autonomous · inspect only</div></div><button class="close-btn" data-unit-close aria-label="Close unit details">✕</button></div><div class="tile-stats"><div class="stat-row"><span>Health</span><strong>'+Math.ceil(unit.health)+' HP</strong></div><div class="stat-row"><span>Status</span><strong>'+unit.status+'</strong></div></div>'+(atHall?'<button class="action-btn" data-open-town-hall>Open Town Hall</button>':'')+'</div>';
          this.menuEl.querySelector('[data-open-town-hall]')?.addEventListener('click',()=>{
            this.selectedVehicleId=null;this.selectedHex={q:tile.q,r:tile.r};this.menuSubtab='main';this.refreshUI();
          });
          this.menuEl.querySelector('[data-unit-close]')?.addEventListener('click',()=>{this.selectedVehicleId=null;this.refreshUI();});
        }
        const panel=this.menuEl.querySelector<HTMLElement>('.tile-menu')!;
        const top=Math.max(66,Math.min(window.innerHeight-190,screen.y-45));panel.style.left=Math.max(12,Math.min(window.innerWidth-280,screen.x+45))+'px';panel.style.top=top+'px';panel.style.setProperty('--menu-top',top+'px');
        return;
      }
      const g=this.sim.knownExpeditions.find(x=>x.id===this.selectedVehicleId);
      if(g){
        const title=g.playerOwned?'Company explorer':g.kind==='adventurer'?'Adventurers':'Settlers';
        const home=this.sim.knownCities.find(c=>c.id===g.homeId);
        const t=this.sim.getKnownTile(g.pos)!;const p=hexToWorld(t.q,t.r,t.elevation);
        const screen=this.renderer.worldToScreen(p.x,p.y);
        const left=Math.max(12,Math.min(window.innerWidth-280,screen.x+45));
        const top=Math.max(66,Math.min(window.innerHeight-245,screen.y-55));
        const signature='expedition|'+g.id;
        if(this.menuSignature!==signature){
          this.menuSignature=signature;
          this.menuEl.innerHTML=`<div class="tile-menu">
          <div class="tile-menu-header"><div><div class="tile-menu-title">${title}</div><div class="tile-menu-sub">Autonomous civilisation group</div></div><button class="close-btn" data-exp-close aria-label="Close expedition details">✕</button></div>
          <div class="tile-stats"><div class="stat-row"><span>Home</span><strong>${home?.name??''}</strong></div>
          <div class="stat-row"><span>Committed residents</span><strong>${g.people}</strong></div>
          <div class="stat-row"><span>Status</span><strong data-exp-status></strong></div>
          ${g.kind==='adventurer'?`<div class="stat-row"><span>Endurance</span><strong data-exp-endurance></strong></div>`:''}</div></div>`;
          this.menuEl.querySelector('[data-exp-close]')?.addEventListener('click',()=>{this.selectedVehicleId=null;this.refreshUI();});
        }
        const panel=this.menuEl.querySelector<HTMLElement>('.tile-menu');
        if(panel){panel.style.left=left+'px';panel.style.top=top+'px';panel.style.setProperty('--menu-top',top+'px');}
        const status=this.menuEl.querySelector('[data-exp-status]');if(status)status.textContent=g.status==='outbound'?(g.kind==='adventurer'?'Exploring':'Travelling'):g.status==='returning'?'Returning home':'Stranded';
        const endurance=this.menuEl.querySelector('[data-exp-endurance]');if(endurance)endurance.textContent=g.endurance.toFixed(1)+' / '+SIM_CONFIG.ADVENTURER_ENDURANCE;
        return;
      }
      const v = this.sim.knownVehicles.find((x) => x.id === this.selectedVehicleId);
      if (!v) {
        this.clearMenu();
        return;
      }
      this.renderVehicleMenu(v);
      return;
    }

    this.sellConfirmId=null;
    if (!this.selectedHex) {
      this.clearMenu();
      return;
    }

    const tile = this.sim.getKnownTile(this.selectedHex);
    if (!tile) {
      this.clearMenu();
      return;
    }

    const worldPos = hexToWorld(tile.q, tile.r, tile.elevation);
    const screenPos = this.renderer.worldToScreen(worldPos.x, worldPos.y);
    const left = Math.min(window.innerWidth - 280, Math.max(12, screenPos.x + 56));
    const top = Math.max(66,Math.min(window.innerHeight - (this.menuSubtab==='buy_vehicle'?500:tile.building==='wharf'?440:320), Math.max(66, screenPos.y - 60)));

    const terrainDef = TERRAIN_DEFS[tile.terrain];
    const terrainName=tile.water?.kind==='lake'?'Freshwater Lake':tile.water?.kind==='sea'?'Sea':tile.water?.kind==='shore'?terrainDef.label+' Shore':terrainDef.label;
    const city = this.sim.getKnownCityAt(this.selectedHex);
    const hasRoadOrBuilding = tile.roadMask > 0 || tile.building !== 'none';

    let statsHtml = '';
    const camp=this.sim.knownCamps.find(c=>c.pos.q===tile.q&&c.pos.r===tile.r);
    if(camp){statsHtml='<div class="tile-stats"><div class="stat-row"><span>Rebel encampment</span><strong>'+(camp.visible?'Observed':'Last known sighting')+'</strong></div></div>';}
    else if (city) {
      const settlement=tile.building==='city_hall'&&!this.sim.options.legacySettlement?this.sim.settlementStatus():null;
      const defence=this.sim.civicDefence(city.id);
      const repair=this.sim.civicRepairRequests(city.id);
      const proj = city.activeProject && this.sim.isDiscovered(city.activeProject.targetCoord) ? city.activeProject : null;
      const projText = proj
        ? `${proj.kind.replace('_', ' ')} (${Math.round((proj.progressMonths / proj.totalMonths) * 100)}%)`
        : 'Planning next build';
      statsHtml = `
        <div class="tile-stats">
          ${defence?'<div class="stat-row"><span>Defence</span><strong>'+(defence.alert?'Alert':'Standby')+' · '+defence.ready+' ready / '+defence.training+' training</strong></div><div class="stat-row"><span>Wood in store / needed</span><strong>'+defence.wood+' / '+defence.woodNeed+'</strong></div><div class="stat-row"><span>Stone in store / needed</span><strong>'+defence.stone+' / '+defence.stoneNeed+'</strong></div>':''}
          ${repair&&(repair.wood||repair.stone)?'<div class="stat-row"><span>Public repairs needed</span><strong>'+repair.wood+' wood / '+repair.stone+' stone</strong></div>':''}
          <div class="stat-row"><span>Population</span><strong>${Math.round(city.population)} / ${city.housingCapacity}</strong></div>
          ${this.sim.knownExpeditions.filter(g=>g.homeId===city.id).map(g=>`<div class="stat-row"><span>${g.playerOwned?'Company explorer':g.kind==='adventurer'?'Adventurers':'Settlers'}</span><strong>${g.people} · ${g.status}</strong></div>`).join('')}
          <div class="stat-row"><span>Food Balance</span><strong>${city.foodLastSurplus >= 0 ? '+' : ''}${city.foodLastSurplus.toFixed(1)}/mo</strong></div>
          <div class="stat-row"><span>Food Resilience</span><strong>${city.foodResilienceMonths.toFixed(1)} / ${city.foodResilienceCap} mo</strong></div>
          <div class="stat-row"><span>City Wealth</span><strong>${Math.round(city.wealth)}</strong></div>
          <div class="stat-row"><span>Project</span><strong>${projText}</strong></div>
          ${settlement?`<div class="stat-row" title="Successful town foundings in the last 12 game months; planned expeditions reserve capacity"><span>Settled / 12 mo</span><strong>${settlement.recentFoundings}/${settlement.limit} · ${settlement.pending} reserved</strong></div>
          <div class="stat-row" title="Minimum residents and treasury wealth to prepare the next national settler"><span>Next settler needs</span><strong>${settlement.minimumPopulation} pop · ${settlement.minimumWealth} wealth</strong></div>`:''}
          ${tile.building==='city_hall'?`<div class="stat-row"><span>Produces</span><strong title="${cargoWeightDescription('mail')}">${cargoWeightLabel('mail')} · ${cargoWeightClass('mail').label}</strong></div><div class="stat-row"><span>Mail stock</span><strong>${Math.floor(tile.stockpile.mail)}</strong></div>`: ''}
        </div>
      `;
    } else if(tile.building==='wharf'){
      statsHtml=wharfDetailsHtml(this.sim,tile);
    } else if (producedCargoKinds(tile).length) {
      statsHtml = `<div class="tile-stats">${producedCargoKinds(tile).map(kind => `
          <div class="stat-row"><span>Produces</span><strong>${cargoWeightLabel(kind)} · ${cargoWeightClass(kind).label} (${tile.productionRate[kind]}/mo)</strong></div>
          <div class="stat-row"><span>Stockpile</span><strong>${Math.floor(tile.stockpile[kind])} / ${SIM_CONFIG.MAX_TILE_STOCKPILE}</strong></div>
        `).join('')}</div>`;
    } else {
      const surfaceLabel =
        tile.roadSurface === 'none'
          ? 'None'
          : `${ROAD_DEFS[tile.roadSurface].label} (${ROAD_DEFS[tile.roadSurface].speedMultiplier}x)`;
      const allowedLabels = terrainDef.allowedRoadSurfaces
        .map((s) => ROAD_DEFS[s].label)
        .join(', ');
      const topology=mountainTopology(tile);
      const passHtml=topology? `
          <div class="stat-row"><span>Mountain passes</span><strong>Any two dry edges</strong></div>
          <div class="stat-row"><span>Available edges</span><strong>${[0,1,2,3,4,5].filter(d=>this.sim.isDiscovered(hexNeighbor(tile,d))&&canAddRoadEdge(tile,d)&&!(tile.roadMask&(1<<d))).map(d=>DIRECTION_NAMES[d]).join(', ')||'None'}</strong></div>`:'';
      statsHtml = `
        <div class="tile-stats">
          <div class="stat-row"><span>Terrain</span><strong>${terrainName}</strong></div>
          <div class="stat-row"><span>Road</span><strong>${surfaceLabel}</strong></div>
          <div class="stat-row"><span>Allowed Roads</span><strong>${allowedLabels}</strong></div>
          ${passHtml}
        </div>
      `;
    }

    const industry=industryDefinition(tile.building);
    if(industry)statsHtml+=`<div class="tile-stats"><div class="stat-row"><span>Output ${CARGO_DEFS[industry.output].label}</span><strong>${Math.floor(tile.stockpile[industry.output])}/80</strong></div>${Object.entries(industry.inputs).map(([cargo,rate])=>`<div class="stat-row"><span>${CARGO_DEFS[cargo as ResourceKind].label} · ${rate}/batch</span><strong>${tile.industryInputs?.[cargo as ResourceKind]??0} in store · needs ${processorInputCapacity(tile,cargo as ResourceKind)}</strong></div>`).join('')}</div>`;
    if(tile.deposit)statsHtml+=`<div class="stat-row"><span>Surveyed deposit</span><strong>${tile.deposit}</strong></div>`;
    const damage=this.sim.knownDamage.filter(d=>d.pos.q===tile.q&&d.pos.r===tile.r||d.other?.q===tile.q&&d.other?.r===tile.r);
    if(damage.length)statsHtml+=damage.map(d=>'<div class="stat-row"><span>'+ (d.type==='road'?'Road':'Building')+' integrity</span><strong>'+d.integrity+'%'+(d.playerOwned?'':' · city repair')+'</strong></div>').join('');
    if(tile.building==='station')statsHtml+=stationDetailsHtml(tile);
    if(tile.building==='house')statsHtml+=`<div class="stat-row"><span>Housing level</span><strong>${tile.houseLevel===2?'II · permanent':'I'}</strong></div>`;
    if(tile.saplingMonths)statsHtml+=`<div class="stat-row"><span>Saplings mature in</span><strong>${tile.saplingMonths} months</strong></div>`;

    if(tile.roadSurface==='bridge')statsHtml+=`<div class="stat-row"><span>Bridge grade</span><strong>${tile.bridgeGrade??'legacy'}${tile.bridgeGrade==='foot'?' · pack/foot only':' · cart capable'}</strong></div>`;
    if (tile.roadMask > 0) {
      statsHtml += `<div class="stat-row road-ownership"><span>Road owner</span><strong>${tile.roadOwner === 'public' ? 'Public' : 'Player'}</strong></div>`;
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

    const dockEdges=this.sim.wharfDockEdges(tile);const coastalEdges=this.sim.coastalDockEdges(tile);
    const recruitment=this.sim.mode==='conflict'&&tile.building==='city_hall'&&city?this.sim.previewInfantryRecruitment(tile):undefined;
    const enterpriseActions=(['plant','warehouse','sawmill','farm','quarry'] as const).filter(a=>a==='warehouse'?tile.building==='station':tile.building==='none');
    const surveyHomes=this.sim.hasPlayerTech('surveying')&&hexNeighbors(tile).some(n=>!this.sim.isDiscovered(n))?this.sim.knownCities.filter(c=>this.sim.previewPlayerExplorer(c.center,tile).ok):[];
    let bodyHtml = '';
    if (this.menuSubtab === 'buy_vehicle') {
      const cards = (Object.keys(VEHICLE_DEFS) as VehicleKind[]).filter(k=>(!isWaterVehicle(k)||tile.building==='wharf')&&(k!=='handcart'||this.sim.hasPlayerTech('handcarts'))&&(k!=='sailboat'||(this.sim.hasPlayerTech('sailmaking')&&this.sim.hasPlayerTech('coastal_ports'))))
        .map((k) => {
          const d = VEHICLE_DEFS[k];
          const classes = weightClassCapacities(k,this.sim.state.playerTechsUnlocked,this.sim.options.neutralWeights);
          const role = {runner:"Local courier",donkey:"Rough paths",horse:"Fast plains freight",horse_cart:"Bulk · dirt roads+",ox_cart:"Heavy bulk · cobble",barge:"Mixed bulk · river/lake",handcart:"Local human-powered freight",sailboat:"Mixed bulk · coastal sea"}[k];
          const annual = Math.round(monthlyUpkeep(k,this.sim.state.playerTechsUnlocked)*SIM_CONFIG.MONTHS_PER_YEAR);
          const disabled = this.sim.state.playerMoney < d.cost || (isWaterVehicle(k)?!this.sim.dockWater(tile,k):!canVehicleEnterTile(tile,k)) ? 'disabled' : '';
          return `
            <button class="submenu-card" data-buy-vehicle="${k}" ${disabled}>
              <span class="purchase-heading"><span class="name">${VEHICLE_ICONS[k]} ${d.label}</span><strong>$${d.cost}</strong></span>
              <span class="meta">${role} · $${annual}/yr upkeep</span>
              <span class="weight-capacities">${classes.map(c=>`<span title="${c.label}: ${c.units} units" aria-label="${c.label}: ${c.units} units"><span class="weight-icon" aria-hidden="true">${c.icon}</span><strong>${c.units}</strong></span>`).join('')}</span>
            </button>
          `;
        })
        .join('');
      bodyHtml = `
        <div class="weight-legend" aria-label="Capacity by cargo weight class">${WEIGHT_CLASSES.map(c=>`<span><span class="weight-icon" aria-hidden="true">${c.icon}</span> ${c.label}</span>`).join('')}</div>
        <div class="submenu-grid purchase-grid">${cards}</div>
        <button class="action-btn" style="margin-top:6px" data-ctx="back">← Back</button>
      `;
    } else {
      bodyHtml = `
        <div class="context-actions">
          ${tile.building==='none'?coastalEdges.map(d=>`<button class="action-btn" data-port-edge="${d}" ${this.sim.previewCoastalPort(tile,d).ok?'':'disabled'}><span>Build Coastal Port · ${DIRECTION_NAMES[d]}</span><strong>$220</strong></button>`).join(''):''}
          ${tile.building==='wharf'&&this.sim.previewWharfUpgrade(tile).ok?'<button class="action-btn" data-upgrade-wharf>Upgrade Wharf · $100</button>':''}
          ${enterpriseActions.map(a=>{const q=this.sim.previewEnterprise(tile,a);return q.ok?`<button class="action-btn" data-enterprise="${a}"><span>${({plant:'Plant Forest',warehouse:'Upgrade Warehouse',sawmill:'Fund Sawmill',farm:'Fund Farm',quarry:'Fund Quarry'})[a]}</span><strong>$${q.cost}</strong></button>`:'';}).join('')}
          ${surveyHomes.map(c=>`<button class="action-btn" data-survey-home="${c.id}"><span>Survey from ${c.name}</span><strong>$75</strong></button>`).join('')}
          ${tile.bridgeGrade==='foot'?(()=>{const q=this.sim.previewBridgeReinforcement(tile);return `<button class="action-btn" data-ctx="reinforce_bridge" ${q.ok?'':'disabled'} title="${q.reason??'Upgrade cart compatibility'}"><span>Reinforce Bridge</span><span class="action-cost">$${q.cost??55}</span></button>`;})():''}
          ${tile.building==='city_hall'?'<button class="action-btn" data-ctx="national_tech"><span>National Technology</span><span class="action-cost">View tree</span></button>':''}
          ${recruitment?`<button class="action-btn" data-ctx="build_infantry" ${recruitment.ok?'':'disabled'} title="${recruitment.reason??'Fund equipment and training for an autonomous city defender'}"><span>Build Infantry</span><span class="action-cost">$${recruitment.cost??0}</span></button>${!recruitment.ok?`<div class="tile-menu-sub">${recruitment.reason}</div>`:''}`:''}
          ${damage.filter(d=>d.playerOwned).map(d=>'<button class="action-btn" data-repair-id="'+d.id+'"><span>Repair '+d.type+'</span><span class="action-cost">$'+Math.max(1,Math.ceil(d.cost*(100-d.integrity)/100))+'</span></button>').join('')}
          <button class="action-btn" data-ctx="build_road">
            <span>Build Road from here</span>
            <span class="action-cost">Tap or click adjacent</span>
          </button>
          ${tile.building==='none'&&dockEdges.length?dockEdges.map(d=>`<button class="action-btn" data-wharf-edge="${d}" ${this.sim.previewWharf(tile,d).ok?'':'disabled'}><span>Build Wharf · ${DIRECTION_NAMES[d]}</span><span class="action-cost">$${SIM_CONFIG.WHARF_BUILD_COST}</span></button>`).join(''):''}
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
                  <span>Upgrade to Cobblestone Road</span>
                  <span class="action-cost">$${SIM_CONFIG.COBBLE_UPGRADE_COST}</span>
                </button>`
              : ''
          }
          ${
            hasRoadOrBuilding
              ? `<button class="action-btn" data-ctx="open_buy_vehicle">
                  <span>Place Transporter</span>
                  <span class="action-cost">Choose →</span>
                </button>`
              : `<div class="tile-menu-sub" style="padding:2px 4px">Connect a road here to place transporters.</div>`
          }
        </div>
      `;
    }

    if(camp)bodyHtml='';
    const title = camp?'Rebel encampment':city
      ? `${city.name} (${tile.building.replace('_', ' ')})`
      : tile.building !== 'none'
        ? tile.building.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())
        : terrainName;

    // Rebuild only when the rendered content changes; otherwise just keep the
    // panel anchored to the hex. Rebuilding the DOM on every refresh replays
    // the pop-in animation and steals hover/focus — the visible "blink".
    const signature = `tile|${tile.q},${tile.r}|${title}|${statsHtml}|${bodyHtml}`;
    if (signature === this.menuSignature) {
      const el = this.menuEl.querySelector<HTMLElement>('.tile-menu');
      if (el) {
        el.style.left = `${left}px`;
        el.style.top = `${top}px`;
        el.style.setProperty('--menu-top',`${top}px`);
        return;
      }
    }
    this.menuSignature = signature;
    const previousScroll = this.menuEl.querySelector('.tile-menu')?.scrollTop ?? 0;

    this.menuEl.innerHTML = `
      <div class="tile-menu ${this.menuSubtab==='buy_vehicle'?'purchase-menu':''}" style="left:${left}px; top:${top}px; --menu-top:${top}px">
        <div class="tile-menu-header">
          <div>
            <div class="tile-menu-title">${title}</div>
            <div class="tile-menu-sub">Hex (${tile.q}, ${tile.r})</div>
          </div>
          <button class="close-btn" data-ctx="close" aria-label="Close tile details">✕</button>
        </div>
        ${this.menuSubtab==='buy_vehicle'?'':statsHtml}
        ${bodyHtml}
      </div>
    `;

    this.menuEl.querySelector('.tile-menu')?.scrollTo(0, previousScroll);
    this.menuEl.querySelector('[data-ctx="close"]')?.addEventListener('click', () => {
      this.selectedHex = null;
      this.clearMenu();
    });
    this.menuEl.querySelector('[data-ctx="build_road"]')?.addEventListener('click', () => {
      this.mode = 'build_road';
      this.roadPlanner.start(this.selectedHex!);
      this.selectedHex = null;
      this.hoveredHex = null;
      this.refreshUI();
    });
    this.menuEl.querySelectorAll<HTMLElement>('[data-wharf-edge]').forEach(btn=>btn.addEventListener('click',()=>{
      const res=this.sim.buildWharf(this.selectedHex!,Number(btn.dataset.wharfEdge));this.showToast(res.ok?'Wharf built':res.reason??'Cannot build wharf');this.refreshUI();
    }));
    this.menuEl.querySelectorAll<HTMLElement>('[data-repair-id]').forEach(btn=>btn.addEventListener('click',()=>{
      const res=this.sim.repairInfrastructure(btn.dataset.repairId!);this.showToast(res.ok?'Infrastructure repaired':res.reason??'Repair unavailable');this.refreshUI();
    }));
    this.menuEl.querySelectorAll<HTMLButtonElement>('[data-port-edge]').forEach(btn=>btn.addEventListener('click',()=>{const r=this.sim.buildCoastalPort(this.selectedHex!,Number(btn.dataset.portEdge));this.showToast(r.ok?'Coastal port built':r.reason??'Unavailable');this.refreshUI();}));
    this.menuEl.querySelector('[data-upgrade-wharf]')?.addEventListener('click',()=>{const r=this.sim.upgradeWharf(this.selectedHex!);this.showToast(r.ok?'Wharf upgraded':r.reason??'Unavailable');this.refreshUI();});
    this.menuEl.querySelectorAll<HTMLButtonElement>('[data-enterprise]').forEach(btn=>btn.addEventListener('click',()=>{const r=this.sim.fundEnterprise(this.selectedHex!,btn.dataset.enterprise as 'plant'|'warehouse'|'sawmill'|'farm'|'quarry');this.showToast(r.ok?'Investment made':r.reason??'Unavailable');this.refreshUI();}));
    this.menuEl.querySelectorAll<HTMLButtonElement>('[data-survey-home]').forEach(btn=>btn.addEventListener('click',()=>{const city=this.sim.knownCities.find(c=>c.id===btn.dataset.surveyHome);if(!city)return;const r=this.sim.dispatchPlayerExplorer(city.center,this.selectedHex!);this.showToast(r.ok?'Explorer dispatched':r.reason??'Unavailable');this.refreshUI();}));
    this.menuEl.querySelector('[data-ctx="reinforce_bridge"]')?.addEventListener('click',()=>{const r=this.sim.reinforceBridge(this.selectedHex!);this.showToast(r.ok?'Bridge reinforced':r.reason??'Unavailable');this.refreshUI();});
    this.menuEl.querySelector('[data-ctx="national_tech"]')?.addEventListener('click',()=>{this.releaseInput();this.setTechTrack('civ');this.showTechDrawer=true;this.renderHud();this.renderTechDrawer();});
    this.menuEl.querySelector('[data-ctx="build_infantry"]')?.addEventListener('click',()=>{
      if(!this.selectedHex)return;
      const res=this.sim.buildInfantry(this.selectedHex);
      this.showToast(res.ok?'City infantry training funded':res.reason??'Cannot recruit infantry');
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
      this.showToast(res.ok ? 'Upgraded to Cobblestone Road!' : res.reason ?? 'Cannot upgrade');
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
          this.showToast(`Bought ${res.vehicle.name} — pick origin tile to load cargo`);
          this.startOrderDraft(res.vehicle);
        } else {
          this.showToast(res.reason ?? 'Could not purchase');
        }
      });
    });
  }

  private startOrderDraft(v: Vehicle): void {
    this.orderFinalCity=v.bargeOrder?.finalCity??v.order?.finalCity;
    this.orderLoading={mode:'available',percent:75,timeoutSeconds:24,...(v.bargeOrder?.loading??v.order?.loading)};
    if(isWaterVehicle(v.kind)){
      this.mode='barge_order';this.bargeStops=v.bargeOrder?.stops.map(s=>({wharf:{...s.wharf},load:[...s.load],unload:[...s.unload]}))??[];
      this.orderRepeat=v.bargeOrder?.repeat??true;this.refreshUI();return;
    }
    this.mode = 'pick_origin';
    this.orderOriginHex = null;
    const draft = initialOrderDraft(v);
    this.orderCargo = draft.cargo;
    this.orderRepeat = draft.repeat;
    this.refreshUI();
  }

  private renderVehicleMenu(v: Vehicle): void {
    if(this.sellConfirmId!==v.id||v.cargoAmount>0)this.sellConfirmId=null;
    const tile = this.sim.getKnownTile(v.pos);
    const wp = tile ? hexToWorld(tile.q, tile.r, tile.elevation) : { x: 0, y: 0 };
    const sp = this.renderer.worldToScreen(wp.x, wp.y);
    const left = Math.min(window.innerWidth - 280, Math.max(12, sp.x + 36));
    const top = Math.max(66,Math.min(window.innerHeight - 480, Math.max(66, sp.y - 60)));

    const details = vehicleDetails(this.sim, v);
    const signature = JSON.stringify([details,this.sellConfirmId]);
    if (signature === this.menuSignature) {
      const el = this.menuEl.querySelector<HTMLElement>('.tile-menu');
      if (el) {
        el.style.left = `${left}px`;
        el.style.top = `${top}px`;
        el.style.setProperty('--menu-top',`${top}px`);
        return;
      }
    }
    this.menuSignature = signature;
    const previousScroll = this.menuEl.querySelector('.tile-menu')?.scrollTop ?? 0;

    this.menuEl.innerHTML = `
      <div class="tile-menu" style="left:${left}px; top:${top}px; --menu-top:${top}px">
        <div class="tile-menu-header">
          <div>
            <div class="tile-menu-title">${v.name}</div>
            <div class="tile-menu-sub">${details.state}${v.recovering?' · ↻ Recovering':''}</div>
          </div>
          <button class="close-btn" data-vctx="close" aria-label="Close transporter details">✕</button>
        </div>
        <div class="tile-stats">
          ${details.origin ? `
          <div class="stat-row"><span>Pickup</span><strong>${details.origin}</strong></div>
          <div class="stat-row"><span>Deliver to</span><strong>${details.destination}</strong></div>
          <div class="stat-row"><span>Order</span><strong>${details.assignedCargo} · ${details.repeat}</strong></div>` : '<div class="stat-row"><span>Order</span><strong>No route assigned</strong></div>'}
          <div class="stat-row"><span>Cargo</span><strong>${details.cargo}</strong></div>
          ${details.loadedFrom ? `<div class="stat-row"><span>Loaded from</span><strong>${details.loadedFrom}</strong></div>` : ''}
          <div class="stat-row"><span title="Stamina / speed">⚡ / ➜</span><strong>${details.stamina}% / ${details.speed} hex/s</strong></div>
          ${details.transit?'<div class="stat-row"><span title="Oldest effective cargo age / value retained (relay waiting excluded)">⏳ / 💎</span><strong>'+details.transit+'</strong></div>':''}
          <div class="stat-row"><span title="Trips / credited earnings (paid only at final city delivery)">🔁 / 💰</span><strong>${details.trips} / $${Math.round(details.earned)}</strong></div>
          <div class="stat-row"><span>Upkeep / yr</span><strong>$${Math.round(monthlyUpkeep(v.kind,this.sim.state.playerTechsUnlocked)*SIM_CONFIG.MONTHS_PER_YEAR)}</strong></div>
          <div class="stat-row"><span title="Running costs">− Costs</span><strong>$${Math.round(details.financials.assessed)}</strong></div>
          <div class="stat-row"><span title="Operating profit">💰 Profit</span><strong>$${Math.round(details.financials.profit)}</strong></div>
          ${details.financials.unpaid>0?`<div class="stat-row"><span>Unpaid costs (not debt)</span><strong>$${Math.round(details.financials.unpaid)}</strong></div>`:''}
          <div class="stat-row"><span>Purchase (capital)</span><strong>$${Math.round(details.financials.purchase)}</strong></div>
          ${details.blockedReason ? `<div class="vehicle-blocked" role="status">${details.blockedReason}</div>` : ''}
        </div>
        <div class="context-actions">
          <button class="action-btn" data-vctx="pause"><span>${v.paused?'Resume transporter':'Pause transporter'}</span><span class="action-cost">${v.paused?'Continue orders':'Keep orders · upkeep continues'}</span></button>
          <button class="action-btn" data-vctx="economics">Compare economics</button>
          <button class="action-btn" data-vctx="clone" ${details.clone.disabledReason?'disabled':''} title="${details.clone.disabledReason??'Buy a fresh empty transporter with the same orders at the first stop'}">
            <span>Clone transporter</span>
            <span class="action-cost">${details.clone.disabledReason??'$'+details.clone.cost}</span>
          </button>
          <button class="action-btn" data-vctx="assign">
            <span>Assign Delivery Route</span>
            <span class="action-cost">${isWaterVehicle(v.kind)?'Choose ordered wharves':'Pick Origin → Dest'}</span>
          </button>
          ${this.sellConfirmId===v.id?'<button class="action-btn" data-vctx="cancel-sell">Cancel sale</button>':''}
          <button class="action-btn sell-vehicle" data-vctx="sell" ${details.sale.reason?'disabled':''} title="${details.sale.reason??'Sell empty transporter for half the original purchase price'}"><span>${this.sellConfirmId===v.id?'Confirm sale?':'Sell transporter'}</span><span class="action-cost">${details.sale.reason??'+$'+details.sale.proceeds}</span></button>
        </div>
      </div>
    `;

    this.menuEl.querySelector('.tile-menu')?.scrollTo(0, previousScroll);
    this.menuEl.querySelector('[data-vctx="close"]')?.addEventListener('click', () => {
      this.selectedVehicleId = null;
      this.sellConfirmId=null;
      this.clearMenu();
    });
    this.menuEl.querySelector('[data-vctx="pause"]')?.addEventListener('click',()=>{
      this.sellConfirmId=null;
      const paused=!v.paused,result=this.sim.setVehiclePaused(v.id,paused);
      this.showToast(result.ok?(paused?'Transporter paused (upkeep continues)':'Transporter resumed'):result.reason??'Could not change pause state');
      this.refreshUI();
    });
    this.menuEl.querySelector('[data-vctx="cancel-sell"]')?.addEventListener('click',()=>{this.sellConfirmId=null;this.renderVehicleMenu(v);});
    this.menuEl.querySelector('[data-vctx="sell"]')?.addEventListener('click',()=>{
      // A second, explicit click protects against selling by accidental tap.
      if(!this.sellConfirmId||this.sellConfirmId!==v.id){
        this.sellConfirmId=v.id;this.menuSignature='';this.renderVehicleMenu(v);return;
      }
      const result=this.sim.sellVehicle(v.id);
      this.sellConfirmId=null;
      if(result.ok){this.selectedVehicleId=null;this.clearMenu();this.showToast(`Sold ${v.name} for $${result.proceeds}`);}
      else this.showToast(result.reason??'Could not sell transporter');
      this.refreshUI();
    });
    this.menuEl.querySelector('[data-vctx="economics"]')?.addEventListener('click',()=>{this.keysPressed.clear();this.economics.show(v.id);});
    this.menuEl.querySelector('[data-vctx="clone"]')?.addEventListener('click',()=>{
      const result=this.sim.cloneVehicle(v.id);
      if(result.ok&&result.vehicle){
        this.selectedVehicleId=result.vehicle.id;
        this.selectedHex=null;
        this.mode='inspect';
        const t=this.sim.getKnownTile(result.vehicle.pos);
        if(t){
          const p=hexToWorld(t.q,t.r,t.elevation);
          this.renderer.camera.x=p.x;this.renderer.camera.y=p.y;
        }
        this.showToast(`Cloned ${v.name} as ${result.vehicle.name} — same orders`);
      }else this.showToast(result.reason??'Could not clone transporter');
      this.refreshUI();
    });
    this.menuEl.querySelector('[data-vctx="assign"]')?.addEventListener('click', () => {
      this.startOrderDraft(v);
    });
  }

  private loadingControl():string {
    return `<label>Loading <select data-loading-mode>${(['available','full','percent'] as const).map(m=>`<option value="${m}" ${this.orderLoading.mode===m?'selected':''}>${m==='available'?'Depart with available':m==='full'?'Wait until full':'Wait for percentage'}</option>`).join('')}</select></label>${this.orderLoading.mode==='percent'?`<label>Target % <input data-loading-percent type="number" min="1" max="100" value="${this.orderLoading.percent??75}"></label>`:''}${this.orderLoading.mode!=='available'?`<label>Max wait (s) <input data-loading-timeout type="number" min="1" max="600" value="${this.orderLoading.timeoutSeconds??24}"></label>`:''}`;
  }
  private mailFinalCityControl():string {
    return `<label>Mail relay final city <select data-mail-final><option value="">Direct delivery / no Mail relay</option>${this.sim.knownCities.map(c=>`<option value="${c.id}" ${this.orderFinalCity?.q===c.center.q&&this.orderFinalCity?.r===c.center.r?'selected':''}>${c.name}</option>`).join('')}</select></label>`;
  }
  private renderModeBanner(): void {
    if (this.mode !== 'build_road') this.roadBannerSignature = '';
    if (this.mode === 'inspect') {
      this.bannerEl.innerHTML = '';
      return;
    }

    if (this.mode === 'build_road') {
      const hasCobble = this.sim.hasPlayerTech('cobblestone_roads');
      const quote = this.roadPlanner.quote();
      const count = this.roadPlanner.path.length - 1;
      const signature = JSON.stringify([hasCobble, this.roadPlanner.surface, count, quote.cost, quote.ok, quote.reason]);
      if (signature === this.roadBannerSignature) return;
      this.roadBannerSignature = signature;
      const roadBtns = (['trail', 'dirt', 'cobble'] as BuildableRoadSurface[])
        .map((surf) => {
          const def = ROAD_DEFS[surf];
          const locked = surf === 'cobble' && !hasCobble;
          return `<button class="hud-btn ${this.roadPlanner.surface === surf ? 'active' : ''}" data-road-surface="${surf}" ${locked ? 'disabled title="Research Cobblestone Roads to unlock"' : `title="${def.summary}"`}>${def.label} (${def.speedMultiplier}x)</button>`;
        })
        .join('');
      this.bannerEl.innerHTML = `
        <div class="mode-banner road-banner">
          <div class="road-banner-row">
            <span>Plan road</span>
            ${roadBtns}
          </div>
          <div class="road-banner-row road-banner-summary">
            <span class="road-total ${quote.ok ? '' : 'road-error'}" data-road-total>
              ${count > 0 ? (quote.valid ? `${count} link${count === 1 ? '' : 's'} · Total $${quote.cost}` : 'Blocked route') : 'Tap or click adjacent hexes to plan'}
            </span>
            <button class="hud-btn" data-banner="undo" ${count > 0 ? '' : 'disabled'}>Undo</button>
            <button class="hud-btn primary" data-banner="confirm" ${count > 0 && quote.ok ? '' : 'disabled'}>Build ${count > 0 && quote.valid ? '($' + quote.cost + ')' : ''}</button>
            <button class="hud-btn" data-banner="done">Cancel<span class="desktop-shortcut"> (Esc)</span></button>
          </div>
          <span class="road-banner-help ${quote.ok ? '' : 'road-error'}" role="status">
            ${quote.reason ?? 'Circles mark connected sides · Cyan: new · Gold: public · White: existing'}
          </span>
        </div>
      `;
    } else if(this.mode==='barge_order'){
      const cargos=CARGO_KINDS;
      this.bannerEl.innerHTML=`<div class="mode-banner road-banner"><div class="road-banner-row"><strong>Water route · select docks on map</strong><button class="hud-btn" data-repeat="toggle">${this.orderRepeat?'Repeat':'One trip'}</button><button class="hud-btn" data-barge-undo>Remove last</button><button class="hud-btn primary" data-barge-confirm ${this.bargeStops.length<2?'disabled':''}>Assign route</button><button class="hud-btn" data-banner="done">Cancel</button></div>
      <div class="barge-stops">${this.bargeStops.map((s,i)=>`<div class="barge-stop"><strong>${i+1}. Wharf (${s.wharf.q}, ${s.wharf.r})</strong><div>Load ${cargos.map(c=>`<button class="hud-btn ${s.load.includes(c)?'active':''}" data-barge-cargo="${i}:load:${c}">${cargoWeightLabel(c)}</button>`).join('')}</div><div>Unload ${cargos.map(c=>`<button class="hud-btn ${s.unload.includes(c)?'active':''}" data-barge-cargo="${i}:unload:${c}">${cargoWeightLabel(c)}</button>`).join('')}</div></div>`).join('')}</div>
      ${this.mailFinalCityControl()}${this.loadingControl()}</div>`;
      this.bannerEl.querySelectorAll<HTMLElement>('[data-barge-cargo]').forEach(btn=>btn.addEventListener('click',()=>{
        const [i,action,c]=btn.dataset.bargeCargo!.split(':');const stop=this.bargeStops[Number(i)],cargo=c as ResourceKind,key=action as 'load'|'unload';
        const opposite=key==='load'?'unload':'load';
        if(stop[key].includes(cargo))stop[key]=stop[key].filter(x=>x!==cargo);
        else {stop[key].push(cargo);stop[opposite]=stop[opposite].filter(x=>x!==cargo);}
        this.renderModeBanner();
      }));
      this.bannerEl.querySelector('[data-barge-undo]')?.addEventListener('click',()=>{this.bargeStops.pop();this.renderModeBanner();});
      this.bannerEl.querySelector('[data-barge-confirm]')?.addEventListener('click',()=>{
        const result=this.sim.assignBargeOrder(this.selectedVehicleId!,{stops:this.bargeStops,repeat:this.orderRepeat,finalCity:this.orderFinalCity,loading:this.orderLoading});
        this.showToast(result.ok?'Barge route assigned':result.reason??'Cannot assign');if(result.ok)this.cancelMode();else this.refreshUI();
      });
    } else if (this.mode === 'pick_origin') {
      this.bannerEl.innerHTML = `
        <div class="mode-banner">
          <span>Step 1/2: Tap or click the origin tile to load cargo (producer, City Hall for mail, station or wharf)</span>
          <button class="hud-btn" data-banner="done">Cancel</button>
        </div>
      `;
    } else if (this.mode === 'pick_destination') {
      const selected=this.sim.knownVehicles.find(v=>v.id===this.selectedVehicleId);
      const cargoBtns = CARGO_KINDS.filter(c=>!isWaterVehicle(selected?.kind)||c!=='mail')
        .map(
          (c) =>
            `<button class="hud-btn ${(isWaterVehicle(selected?.kind)?this.bargeCargo.includes(c):this.orderCargo === c) ? 'active' : ''}" data-cargo="${c}" title="${cargoWeightDescription(c)}">${cargoWeightLabel(c)}${selected?' · '+this.sim.getCargoCapacity(selected.kind,c).units:''}</button>`
        )
        .join('');
      const repeatLabel = this.orderRepeat ? 'Repeat: On' : 'Repeat: One-time';
      this.bannerEl.innerHTML = `
        <div class="mode-banner">
          <span>Step 2/2: Pick cargo, then tap or click the destination tile</span>
          <div class="order-banner-actions">
            ${cargoBtns}
            ${this.orderCargo==='mail'?this.mailFinalCityControl():''}${this.loadingControl()}
            <button class="hud-btn ${this.orderRepeat ? 'active' : ''}" data-repeat="toggle">${repeatLabel}</button>
            <button class="hud-btn" data-banner="done">Cancel</button>
          </div>
        </div>
      `;
    }

    this.bannerEl.querySelector<HTMLSelectElement>('[data-loading-mode]')?.addEventListener('change',e=>{this.orderLoading.mode=(e.currentTarget as HTMLSelectElement).value as LoadingPolicy['mode'];this.renderModeBanner();});
    this.bannerEl.querySelector<HTMLInputElement>('[data-loading-percent]')?.addEventListener('change',e=>{this.orderLoading.percent=Math.min(100,Math.max(1,Number((e.currentTarget as HTMLInputElement).value)||75));});
    this.bannerEl.querySelector<HTMLInputElement>('[data-loading-timeout]')?.addEventListener('change',e=>{this.orderLoading.timeoutSeconds=Math.min(600,Math.max(1,Number((e.currentTarget as HTMLInputElement).value)||24));});
    this.bannerEl.querySelector<HTMLSelectElement>('[data-mail-final]')?.addEventListener('change',e=>{
      const value=(e.currentTarget as HTMLSelectElement).value;
      this.orderFinalCity=this.sim.knownCities.find(c=>c.id===value)?.center;this.renderModeBanner();
    });
    const displayedQuote = this.mode === 'build_road' ? this.roadPlanner.quote().cost : 0;
    this.bannerEl.querySelector('[data-banner="confirm"]')?.addEventListener('click', () => {
      const res = this.roadPlanner.confirm(displayedQuote);
      if (res.ok) {
        this.cancelMode();
        this.showToast((res.cost ?? 0) > 0 ? `Built road (-$${res.cost})` : 'Road already connected');
      } else {
        this.showToast(res.reason ?? 'Cannot build road');
        this.renderModeBanner();
      }
    });
    this.bannerEl.querySelector('[data-banner="undo"]')?.addEventListener('click', () => {
      this.roadPlanner.undo();
      this.refreshUI();
    });
    this.bannerEl.querySelector('[data-banner="done"]')?.addEventListener('click', () => {
      this.cancelMode();
    });
    this.bannerEl.querySelector('[data-repeat="toggle"]')?.addEventListener('click', () => {
      this.orderRepeat = !this.orderRepeat;
      this.renderModeBanner();
    });
    this.bannerEl.querySelectorAll('[data-cargo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cargo=(btn as HTMLElement).dataset.cargo as ResourceKind;
        const selected=this.sim.knownVehicles.find(v=>v.id===this.selectedVehicleId);
        if(isWaterVehicle(selected?.kind)){this.bargeCargo=this.bargeCargo.includes(cargo)?this.bargeCargo.filter(c=>c!==cargo):[...this.bargeCargo,cargo];}
        else this.orderCargo=cargo;
        this.renderModeBanner();
      });
    });
    this.bannerEl.querySelectorAll('[data-road-surface]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = this.roadPlanner.setSurface((btn as HTMLElement).dataset.roadSurface as BuildableRoadSurface);
        if (!res.ok) this.showToast(res.reason ?? 'Cannot use this road surface');
        this.renderModeBanner();
      });
    });
  }

  private focusCoord(coord:HexCoord):void {
    const tile=this.sim.getKnownTile(coord);
    if(!tile)return;
    const p=hexToWorld(coord.q,coord.r,tile.elevation);
    this.renderer.camera.x=p.x;this.renderer.camera.y=p.y;
  }

  private locateVehicle(id:string):void {
    const v=this.sim.knownVehicles.find(v=>v.id===id);if(!v)return;
    this.cancelMode();this.selectedVehicleId=id;
    this.focusCoord(v.pos);this.refreshUI();
  }

  private locateTile(coord:HexCoord):void {
    if(!this.sim.getKnownTile(coord))return;
    this.cancelMode();this.selectedHex={...coord};this.menuSubtab='main';
    this.focusCoord(coord);this.refreshUI();
  }

  private setTechTrack(track:TechTrack):void {
    const scroll=this.techEl.querySelector('.tech-tree-scroll');
    if(scroll)this.techScroll[this.techTrack]={left:scroll.scrollLeft,top:scroll.scrollTop};
    this.techTrack=track;
    this.techSignature='';
  }

  private renderTechDrawer(): void {
    if(!this.showTechDrawer){
      const scroll=this.techEl.querySelector('.tech-tree-scroll');
      if(scroll)this.techScroll[this.techTrack]={left:scroll.scrollLeft,top:scroll.scrollTop};
      this.techEl.innerHTML='';this.techSignature='';return;
    }
    const track=this.techTrack;
    const html=technologyTreeHtml(this.sim,track,this.techSelection[track]);
    if(html===this.techSignature)return;
    // Preserve the horizontal tree viewport and selected node even when the
    // national research amount changes. Only regenerate when content changes.
    const oldGrid=this.techEl.querySelector('.tech-tree-scroll');
    if(oldGrid&&this.techSignature)this.techScroll[track]={left:oldGrid.scrollLeft,top:oldGrid.scrollTop};
    const panelTop=this.techEl.querySelector('.tech-drawer')?.scrollTop??0;
    const focusedEl=document.activeElement as HTMLElement|null;
    const focusSelector=focusedEl&&this.techEl.contains(focusedEl)
      ?focusedEl.dataset.techNode?`[data-tech-node="${focusedEl.dataset.techNode}"]`
      :focusedEl.dataset.techTrack?`[data-tech-track="${focusedEl.dataset.techTrack}"]`
      :focusedEl.matches('.tech-tree-scroll')?'.tech-tree-scroll'
      :focusedEl.matches('[data-ptech]')?'[data-ptech]'
      :focusedEl.matches('[data-sponsor]')?'[data-sponsor]':null:null;
    this.techSignature=html;this.techEl.innerHTML=html;
    const grid=this.techEl.querySelector('.tech-tree-scroll');
    grid?.scrollTo(this.techScroll[track].left,this.techScroll[track].top);
    this.techEl.querySelector('.tech-drawer')?.scrollTo(0,panelTop);
    drawTechnologyLinks(this.techEl,this.sim,track);
    if(focusSelector)this.techEl.querySelector<HTMLElement>(focusSelector)?.focus({preventScroll:true});
    this.techEl.querySelector('[data-tech-close]')?.addEventListener('click',()=>{
      this.showTechDrawer=false;this.renderHud();this.renderTechDrawer();
    });
    this.techEl.querySelectorAll<HTMLElement>('[data-tech-track]').forEach(btn=>btn.addEventListener('click',()=>{
      this.setTechTrack(btn.dataset.techTrack as TechTrack);this.renderTechDrawer();
    }));
    this.techEl.querySelectorAll<HTMLElement>('[data-tech-node]').forEach(btn=>btn.addEventListener('click',()=>{
      this.techSelection[track]=btn.dataset.techNode as TechId;this.renderTechDrawer();
    }));
    this.techEl.querySelector('[data-ptech]')?.addEventListener('click',()=>{
      const id=this.techSelection[track] as PlayerTechId;
      const res=this.sim.researchPlayerTech(id);
      this.showToast(res.ok?'Technology researched!':res.reason??'Failed');this.refreshUI();
    });
    this.techEl.querySelector('[data-sponsor]')?.addEventListener('click',()=>{
      const res=this.sim.sponsorCivTech();this.showToast(res.ok?'Sponsored national research!':res.reason??'Failed');this.refreshUI();
    });
  }
}
