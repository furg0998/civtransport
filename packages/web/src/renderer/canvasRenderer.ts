import {isWaterVehicle} from '@civtransport/sim';
import {drawConflictPerson,conflictHitBounds} from './conflictArt.js';
import {
  CITY_COLORS,
  cargoTransitStatus,
  mountainTopology,
  oppositeDir,
  type BuildableRoadSurface,
  type RoadRoutePreview,
  directionBetween,
  hexDistance,
  hexEquals,
  hexKey,
  parseHexKey,
  hexNeighbor,
  SIM_CONFIG,
  type GameSimulation,
  type DeliveryCredit,
  type HexCoord,
  type HexTile,
} from '@civtransport/sim';
import {
  ART_SCALE,
  HEX_RADIUS,
  hexCorners,
  hexCentresInBounds,
  hexToWorld,
  pickHexAtWorld,
  pointInPolygon,
  sortTilesForPainter,
  type Point2D,
} from './geometry.js';
import { deliveryCreditLabels, DELIVERY_CREDIT_SECONDS, DELIVERY_PREVIEW_SECONDS } from './deliveryPopups.js';
import { drawWaterGeometry, drawWaterRipples, drawWharf, drawStationStock } from './waterArt.js';
import { drawHexBase, drawHexFeatureAndBuilding, drawHexRoads, drawPixelBuildingLabels } from './terrainArt.js';
import { drawExpedition, expeditionHitBounds } from './expeditionArt.js';
import { drawVehicleSprite, getVehicleHitBounds } from './sprites.js';
import { pickVehicleInWorld } from './vehiclePicking.js';
import { TileSystem, type TileArtStats } from './tileSystem.js';
import { roadDraftGeometry } from './roadDraftGeometry.js';
import { BuildingAtlas, type BuildingPlacement } from './buildingArt.js';
import { TerrainLayerCache } from './terrainCache.js';
import { getTransportAtlas, transportHitBounds, transportMovementPhase, type TransportAtlas } from './transportArt.js';

export const DEFAULT_ZOOM = 1.3;
export const MIN_ZOOM = 0.45;
export const MAX_ZOOM = 4;

/** World-space margins around the viewport so tall features/labels of edge tiles still draw. */
const CULL_MARGIN_X = HEX_RADIUS * 1.6;
// Tiles below the view still show tall art (trees, peaks, labels) rising into it; tiles above
// the view only reach down by half a hex plus the elevation skirt.
const CULL_MARGIN_ABOVE_VIEW = HEX_RADIUS * 2;
const CULL_MARGIN_BELOW_VIEW = HEX_RADIUS * 2.6;

export interface RenderStats {
  totalTiles: number;
  visibleTiles: number;
  art?: TileArtStats;
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export interface RenderOverlayState {
  hoveredHex: HexCoord | null;
  selectedHex: HexCoord | null;
  selectedVehicleId: string | null;
  hoveredVehicleId?: string | null;
  showTransportBars?: boolean;
  roadDraft: {
    path: readonly HexCoord[];
    quote: RoadRoutePreview;
    candidate: RoadRoutePreview | null;
    surface: BuildableRoadSurface;
  } | null;
  /** Kept for the terrain-access diagnostic smoke harness. */
  roadBlockedReason: string | null;
  routePreview: HexCoord[] | null;
  orderOriginHex: HexCoord | null;
  orderMode: 'none' | 'pick_origin' | 'pick_destination';
}

interface FloatingPopup {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  delivery?: {vehicleId:string; amount:number; credits:DeliveryCredit[]; splitOrigin?:Point2D};
}

export class WorldCanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sim: GameSimulation;
  public readonly tileArt: TileSystem;
  public readonly transportArt: TransportAtlas;
  public readonly buildingArt: BuildingAtlas;
  private readonly terrainCache: TerrainLayerCache;
  public camera: CameraState = { x: 0, y: 0, zoom: DEFAULT_ZOOM };
  public stats: RenderStats = { totalTiles: 0, visibleTiles: 0 };
  private sortedTiles: HexTile[] = [];
  private knownTileMap = new Map<string,HexTile>();
  private visibilityRevision=-1;
  private tileCenters: Point2D[] = [];
  private popups: FloatingPopup[] = [];
  private lastSeenEventId = 0;
  public vehicleScreenPositions = new Map<string, Point2D>();

  constructor(canvas: HTMLCanvasElement, sim: GameSimulation) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not acquire 2D canvas context');
    this.ctx = ctx;
    this.sim = sim;
    const params=new URLSearchParams(window.location.search);
    this.tileArt = new TileSystem(params.get('art') !== 'legacy');
    this.transportArt = getTransportAtlas(params.get('art') !== 'legacy' && params.get('transport') !== 'legacy');
    this.buildingArt = new BuildingAtlas(params.get('art') !== 'legacy' && params.get('buildings') !== 'legacy');
    this.terrainCache=new TerrainLayerCache(params.get('terrainCache') !== 'off');
    this.setSortedTiles();
  }

  private setSortedTiles(): void {
    this.visibilityRevision=this.sim.state.discoveryRevision;
    this.knownTileMap=new Map();
    const coords=this.sim.options.discovery==='all'?this.sim.state.tiles.values():Object.keys(this.sim.state.discovered).map(parseHexKey);
    for(const t of coords){
      const known=this.sim.getKnownTile(t);
      if(known)this.knownTileMap.set(hexKey(t),known);
    }
    this.sortedTiles=sortTilesForPainter(this.knownTileMap.values());
    this.tileCenters=this.sortedTiles.map(t=>hexToWorld(t.q,t.r,t.elevation));
  }

  /** Fog is flat, untextured and independent of all true terrain data. */
  private drawFog(ctx:CanvasRenderingContext2D,width:number,height:number):void {
    if(this.knownTileMap.size===this.sim.state.tiles.size)return;
    const xlim=width/2/this.camera.zoom+HEX_RADIUS,ylim=height/2/this.camera.zoom+HEX_RADIUS;
    const {x,y}=this.camera;
    ctx.beginPath();
    for(const coord of hexCentresInBounds(this.sim.state.radius,x-xlim,y-ylim,x+xlim,y+ylim)){
      const key=hexKey(coord);
      if(this.knownTileMap.has(key)||!this.sim.state.tiles.has(key))continue;
      const p=hexToWorld(coord.q,coord.r,0),corners=hexCorners(p.x,p.y);
      ctx.moveTo(corners[0].x,corners[0].y);
      for(let i=1;i<6;i++)ctx.lineTo(corners[i].x,corners[i].y);
      ctx.closePath();
    }
    ctx.fillStyle='#28343c';ctx.fill();
    ctx.strokeStyle='#35434c';ctx.lineWidth=.7;ctx.stroke();
  }

  /** Painter-sorted tiles whose (padded) bounds intersect the current viewport. */
  private collectVisibleTiles(viewW: number, viewH: number): HexTile[] {
    const halfW = viewW / 2 / this.camera.zoom;
    const halfH = viewH / 2 / this.camera.zoom;
    const left = this.camera.x - halfW - CULL_MARGIN_X;
    const right = this.camera.x + halfW + CULL_MARGIN_X;
    const top = this.camera.y - halfH - CULL_MARGIN_ABOVE_VIEW;
    const bottom = this.camera.y + halfH + CULL_MARGIN_BELOW_VIEW;
    const visible: HexTile[] = [];
    for (let i = 0; i < this.sortedTiles.length; i++) {
      const c = this.tileCenters[i];
      if (c.x < left || c.x > right || c.y < top || c.y > bottom) continue;
      visible.push(this.sortedTiles[i]);
    }
    this.stats = { totalTiles: this.sim.state.tiles.size, visibleTiles: visible.length };
    return visible;
  }

  public setSim(sim: GameSimulation): void {
    this.sim = sim;
    this.setSortedTiles();
    this.terrainCache.invalidate();
    this.popups = [];
    this.lastSeenEventId = 0;
  }

  /** Loaded historical events are already reflected in the saved balances. */
  public acknowledgeExistingEvents(): void {
    for(const event of this.sim.state.recentEvents)this.lastSeenEventId=Math.max(this.lastSeenEventId,event.id);
  }

  public resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public screenToWorld(sx: number, sy: number): Point2D {
    const rect = this.canvas.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    return {
      x: (sx - cx) / this.camera.zoom + this.camera.x,
      y: (sy - cy) / this.camera.zoom + this.camera.y,
    };
  }

  public worldToScreen(wx: number, wy: number): Point2D {
    const rect = this.canvas.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    return {
      x: (wx - this.camera.x) * this.camera.zoom + cx,
      y: (wy - this.camera.y) * this.camera.zoom + cy,
    };
  }

  public pickHexAtScreen(sx: number, sy: number): HexCoord | null {
    if(this.visibilityRevision!==this.sim.state.discoveryRevision)this.setSortedTiles();
    const w = this.screenToWorld(sx, sy);
    return pickHexAtWorld(w.x, w.y, this.sortedTiles);
  }

  /** Fog can be described generically, never picked as a terrain tile. */
  public isFogAtScreen(sx:number,sy:number):boolean {
    if(this.visibilityRevision!==this.sim.state.discoveryRevision)this.setSortedTiles();
    const w=this.screenToWorld(sx,sy);
    for(const coord of hexCentresInBounds(this.sim.state.radius,w.x-HEX_RADIUS,w.y-HEX_RADIUS,w.x+HEX_RADIUS,w.y+HEX_RADIUS)){
      const key=hexKey(coord);
      if(this.knownTileMap.has(key)||!this.sim.state.tiles.has(key))continue;
      const p=hexToWorld(coord.q,coord.r,0);
      if(pointInPolygon(w.x,w.y,hexCorners(p.x,p.y)))return true;
    }
    return false;
  }

  private conflictPositions=new Map<string,Point2D>();
  public pickConflictAtScreen(sx:number,sy:number,touch=false):string|null {
    return pickVehicleInWorld(this.screenToWorld(sx,sy),this.sim.knownConflictPeople.flatMap(g=>{
      const position=this.conflictPositions.get(g.id);return position?[{id:g.id,position,bounds:conflictHitBounds()}]:[];
    }),this.camera.zoom,touch);
  }
  private expeditionPositions=new Map<string,Point2D>();
  public pickExpeditionAtScreen(sx:number,sy:number,touch=false):string|null {
    const candidates=this.sim.knownExpeditions.flatMap(g=>{
      const position=this.expeditionPositions.get(g.id);
      return position?[{id:g.id,position,bounds:expeditionHitBounds(g.kind)}]:[];
    });
    return pickVehicleInWorld(this.screenToWorld(sx,sy),candidates,this.camera.zoom,touch);
  }
  public pickVehicleAtScreen(sx: number, sy: number, touch = false): string | null {
    const candidates = this.sim.knownVehicles.flatMap(v => {
      const position = this.vehicleScreenPositions.get(v.id);
      if (!position) return [];
      const bounds = this.transportArt.ready
        ? transportHitBounds(v.kind)
        : getVehicleHitBounds(v.kind);
      return [{ id: v.id, position, bounds }];
    });
    return pickVehicleInWorld(this.screenToWorld(sx, sy), candidates, this.camera.zoom, touch);
  }

  public render(timeSec: number, dtSec: number, overlay: RenderOverlayState): void {
    const rect = this.canvas.getBoundingClientRect();
    const ctx = this.ctx;
    const knownCities=this.sim.knownCities,knownVehicles=this.sim.knownVehicles;

    // Warm parchment-sea background
    const bg = ctx.createRadialGradient(
      rect.width * 0.5,
      rect.height * 0.45,
      80,
      rect.width * 0.5,
      rect.height * 0.5,
      Math.max(rect.width, rect.height) * 0.8
    );
    bg.addColorStop(0, '#3a6278');
    bg.addColorStop(1, '#223e4f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, rect.width, rect.height);

    // Sync new sim events into floating popups
    for (const ev of this.sim.state.recentEvents) {
      if (ev.id <= this.lastSeenEventId) continue;
      this.lastSeenEventId = ev.id;
      if (ev.coord && this.sim.isDiscovered(ev.coord) && !ev.hiddenAtEmission && (ev.kind === 'delivery' || ev.kind === 'settlement' || ev.kind === 'construction')) {
        const tile = this.sim.getKnownTile(ev.coord);
        if (tile) {
          const p = hexToWorld(tile.q, tile.r, tile.elevation);
          this.popups.push({
            id: ev.id,
            x: p.x,
            y: p.y - 24 * ART_SCALE,
            text: ev.text,
            color:
              ev.kind === 'delivery'
                ? '#ffe074'
                : ev.kind === 'settlement'
                  ? '#9effa8'
                  : '#b7e3ff',
            age: 0,
            delivery: ev.kind==='delivery'&&ev.transport&&ev.amount!==undefined
              ? {vehicleId:ev.transport.vehicleId,amount:ev.amount,credits:ev.transport.credits??[{vehicleId:ev.transport.vehicleId,amount:ev.amount}]}:undefined,
          });
        }
      }
    }

    ctx.save();
    ctx.translate(rect.width / 2, rect.height / 2);
    ctx.scale(this.camera.zoom, this.camera.zoom);
    ctx.translate(-this.camera.x, -this.camera.y);

    if(this.visibilityRevision!==this.sim.state.discoveryRevision){this.setSortedTiles();this.terrainCache.invalidate();}
    // Project live changes to known tiles (roads/buildings/resources) without rebuilding geometry.
    if(this.sim.options.discovery!=='all'){
      this.sortedTiles=this.sortedTiles.map(t=>this.sim.getKnownTile(t)!);
      this.knownTileMap=new Map(this.sortedTiles.map(t=>[hexKey(t),t]));
    }
    this.drawFog(ctx,rect.width,rect.height);
    const visibleTiles = this.collectVisibleTiles(rect.width, rect.height);

    // Resolve each visible tile once. The art system owns native terrain,
    // exact two-port overlays and composable hub arms. Unsupported art masks
    // stay fully playable through the old renderer.
    this.tileArt.resetFrame();
    const plans = visibleTiles.map(tile => {
      const plan = this.tileArt.plan(tile, this.knownTileMap);
      this.tileArt.count(plan);
      return plan;
    });

    // At overview scale, draw the complete native static terrain layer once;
    // road changes invalidate it, but camera movement and vehicles don't.
    const cacheStatus=this.terrainCache.draw(ctx,this.camera.zoom,this.sortedTiles,this.knownTileMap,this.tileArt);
    this.tileArt.stats.terrainCache=cacheStatus;
    if(cacheStatus==='off'||cacheStatus==='oversize'){
    // Pass 1: terrain and atlas roads in painter order. Drawing the complete
    // tile together lets foreground ground cover the lower parts of rear peaks.
    for (let i=0; i<visibleTiles.length; i++) {
      const tile=visibleTiles[i], plan=plans[i];
      if (plan.template) {
        this.tileArt.drawGround(ctx,tile,this.knownTileMap);
        this.tileArt.drawTile(ctx,tile,plan);
      } else {drawHexBase(ctx,tile,timeSec,this.knownTileMap);if(tile.water)drawWaterGeometry(ctx,tile);}
    }

    // Pass 2: legacy roads and atlas elevation-seam connections.
    for (let i=0; i<visibleTiles.length; i++) {
      const tile=visibleTiles[i], plan=plans[i];
      if (plan.template) this.tileArt.drawSeams(ctx,tile,plan,this.knownTileMap);
      else if(tile.terrain!=='mountain') drawHexRoads(ctx,tile,this.tileArt.roadPaths(tile,this.knownTileMap));
    }

    }

    for(const tile of visibleTiles)drawWaterRipples(ctx,tile,timeSec);
    // Pass 2.5: Route preview & active vehicle route highlight
    if (overlay.routePreview && overlay.routePreview.length >= 2) {
      this.drawRouteHighlight(ctx, overlay.routePreview, '#ffd85e');
    } else if (overlay.selectedVehicleId) {
      const v = knownVehicles.find((x) => x.id === overlay.selectedVehicleId);
      if (v && v.route.length >= 2) {
        this.drawRouteHighlight(ctx, v.route, 'rgba(130, 224, 255, 0.85)',isWaterVehicle(v.kind));
      }
    }

    // Pass 3: Terrain features and buildings. Building art is dynamic (city
    // construction), so it stays outside the static overview terrain cache.
    this.tileArt.stats.buildingState=this.buildingArt.state;
    const buildingLabels: {tile:HexTile; placement:BuildingPlacement}[]=[];
    for (let i=0; i<visibleTiles.length; i++) {
      const tile=visibleTiles[i];
      const placement=this.buildingArt.ready?this.buildingArt.placement(tile,plans[i]):null;
      drawHexFeatureAndBuilding(ctx, tile, timeSec, knownCities, this.knownTileMap, !!plans[i].template, !!placement);
      drawWharf(ctx,tile);
      if(!plans[i].template&&tile.terrain==='mountain')drawHexRoads(ctx,tile,this.tileArt.roadPaths(tile,this.knownTileMap));
      if (placement) {
        this.buildingArt.draw(ctx,placement);
        this.tileArt.stats.pixelBuildings++;
        if (placement.kind==='city_hall' || placement.kind==='farm' || placement.kind==='lumber_camp' || placement.kind==='quarry'||['sawmill','stone_cutter','copper_mine','metalworks','fishery','luxury_gatherer'].includes(placement.kind)) {
          buildingLabels.push({tile,placement});
        }
      }
      if(tile.saplingMonths){const p=hexToWorld(tile.q,tile.r,tile.elevation);for(const dx of [-8,0,8]){ctx.fillStyle='#785938';ctx.fillRect(p.x+dx,p.y-2,1,4);ctx.fillStyle='#69a548';ctx.fillRect(p.x+dx-2,p.y-5,5,3);}}
      if(tile.deposit&&tile.building==='none'){const p=hexToWorld(tile.q,tile.r,tile.elevation);ctx.fillStyle=tile.deposit==='copper'?'#cf8a58':'#e6be69';ctx.fillRect(p.x-3,p.y-8,6,4);}
      if(tile.building==='station')drawStationStock(ctx,tile,placement?.position??hexToWorld(tile.q,tile.r,tile.elevation));
    }
    // Labels stay readable over neighbouring sprites.
    for(const tile of visibleTiles)if(tile.roadSurface==='bridge'&&tile.bridgeGrade){
      const p=hexToWorld(tile.q,tile.r,tile.elevation);
      ctx.fillStyle=tile.bridgeGrade==='foot'?'#d9ba7c':'#729990';
      ctx.fillRect(p.x-3,p.y-9,6,3);
      ctx.fillStyle='#493d32';ctx.fillRect(p.x-2,p.y-8,4,1);
    }
    for(const {tile,placement} of buildingLabels) drawPixelBuildingLabels(ctx,tile,placement,knownCities);

    // Pass 3.5: Active city construction scaffolding
    for (const city of knownCities) {
      if (city.activeProject && city.activeProject.kind !== 'public_road') {
        const pt = this.sim.getKnownTile(city.activeProject.targetCoord);
        if (pt) {
          const p = hexToWorld(pt.q, pt.r, pt.elevation);
          const ratio = Math.min(
            1,
            city.activeProject.progressMonths / city.activeProject.totalMonths
          );
          ctx.save();
          ctx.strokeStyle = '#f2c14e';
          ctx.lineWidth = 3 * ART_SCALE;
          ctx.beginPath();
          ctx.arc(
            p.x,
            p.y - 4 * ART_SCALE,
            13 * ART_SCALE,
            -Math.PI / 2,
            -Math.PI / 2 + ratio * Math.PI * 2
          );
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Pass 3.6: City territory boundaries (area of control)
    this.drawTerritoryBoundaries(ctx, visibleTiles);

    // Pass 4: Hover, selection, and road-build preview highlights
    if (overlay.hoveredHex) {
      this.drawHexOutline(ctx, overlay.hoveredHex, 'rgba(255, 248, 214, 0.7)', 1.6);
    }
    if (overlay.selectedHex) {
      this.drawHexOutline(ctx, overlay.selectedHex, '#ffda6b', 2.2);
    }
    if (overlay.orderOriginHex) {
      this.drawHexOutline(ctx, overlay.orderOriginHex, '#72f09c', 2.2);
    }
    if (overlay.roadDraft) {
      this.drawRoadDraft(ctx, overlay.roadDraft, overlay.hoveredHex);
    }

    // Pass 5: Animated transporters
    this.vehicleScreenPositions.clear();
    this.tileArt.stats.transportState=this.transportArt.state;
    for (const v of knownVehicles) {
      const ta=this.sim.getKnownTile(v.pos), tb=v.nextPos?this.sim.getKnownTile(v.nextPos)??null:null;
      const dir=tb?directionBetween(v.pos,tb):v.facingDir;
      const selected=v.id===overlay.selectedVehicleId;
      if(!ta)continue;
      const a=hexToWorld(ta.q,ta.r,ta.elevation),b=tb?hexToWorld(tb.q,tb.r,tb.elevation):a;
      const {position:pos,facing}=isWaterVehicle(v.kind)?
        {position:{x:a.x+(b.x-a.x)*v.edgeProgress,y:a.y+(b.y-a.y)*v.edgeProgress},facing:dir}:
        this.tileArt.samplePose(ta,tb,dir,v.edgeProgress,this.knownTileMap,v.facingDir);
      const loaded=v.cargoAmount>0;
      const pixelDrawn=!!pos&&this.transportArt.draw(ctx,{kind:v.kind,position:pos,direction:facing,
        loaded,phase:transportMovementPhase(v),selected,moving:!v.paused&&!!v.nextPos&&v.actualSpeed>0});
      if(pixelDrawn){
        this.tileArt.stats.pixelTransporters++;
        this.tileArt.stats.pixelTransportersByKind[v.kind]++;
        if(loaded)this.tileArt.stats.loadedTransporters++;
        if(v.kind==='donkey')this.tileArt.stats.tinyDonkeys++;
      }
      const wpos=pixelDrawn?pos!:drawVehicleSprite(ctx,v,timeSec,selected,pos,facing);
      this.vehicleScreenPositions.set(v.id,wpos);
      if(v.paused){
        const z=this.camera.zoom,w=14/z,h=12/z,x=wpos.x-w/2,y=wpos.y-25*ART_SCALE-16/z;
        ctx.fillStyle='#342d22';ctx.fillRect(x,y,w,h);
        ctx.fillStyle='#ffe08b';ctx.fillRect(x+4/z,y+3/z,2/z,6/z);ctx.fillRect(x+8/z,y+3/z,2/z,6/z);
      }
    }

    for(const d of this.sim.knownDamage){
      const t=this.sim.getKnownTile(d.pos);if(!t)continue;
      const p=hexToWorld(t.q,t.r,t.elevation);ctx.save();
      ctx.translate(Math.round(p.x),Math.round(p.y));ctx.fillStyle='#593d35';ctx.fillRect(-6,0,12,6);
      ctx.fillStyle=d.integrity===0?'#ca6b50':'#e4b36d';ctx.fillRect(-5,1,3,4);ctx.fillRect(2,1,3,4);ctx.restore();
    }
    for(const camp of this.sim.knownCamps){
      const t=this.sim.getKnownTile(camp.pos);if(!t)continue;
      const p=hexToWorld(t.q,t.r,t.elevation);
      ctx.save();ctx.translate(Math.round(p.x),Math.round(p.y));ctx.globalAlpha=camp.visible?1:.55;
      ctx.fillStyle='#392d25';ctx.fillRect(-12,-3,24,5);
      ctx.fillStyle='#ad7050';ctx.beginPath();ctx.moveTo(-11,-3);ctx.lineTo(-2,-16);ctx.lineTo(7,-3);ctx.fill();
      ctx.fillStyle='#714438';ctx.fillRect(-4,-9,5,6);
      ctx.fillStyle='#e1b060';ctx.fillRect(8,-5,3,3);ctx.restore();
    }
    this.conflictPositions.clear();
    const people=this.sim.knownConflictPeople.flatMap(g=>{
      const a=this.sim.getKnownTile(g.pos),b=g.nextPos?this.sim.getKnownTile(g.nextPos):a;if(!a||!b)return [];
      const p=hexToWorld(a.q,a.r,a.elevation),q=hexToWorld(b.q,b.r,b.elevation);
      const pos={x:p.x+(q.x-p.x)*g.progress+5,y:p.y+(q.y-p.y)*g.progress+4};
      return [{g,pos}];
    }).sort((a,b)=>a.pos.y-b.pos.y);
    for(const {g,pos} of people){
      drawConflictPerson(ctx,g,pos,g.role,this.transportArt,g.id===overlay.selectedVehicleId);
      this.conflictPositions.set(g.id,pos);
    }
    this.expeditionPositions.clear();
    for(const g of this.sim.knownExpeditions){
      const a=this.sim.getKnownTile(g.pos),b=g.nextPos?this.sim.getKnownTile(g.nextPos):a;if(!a||!b)continue;
      const p=hexToWorld(a.q,a.r,a.elevation),q=hexToWorld(b.q,b.r,b.elevation);
      const pos={x:p.x+(q.x-p.x)*g.progress,y:p.y+(q.y-p.y)*g.progress};
      // Keep the party slightly off the carriage line, including when it passes a vehicle.
      pos.x+=7;pos.y+=4;
      drawExpedition(ctx,g,pos,g.id===overlay.selectedVehicleId,this.transportArt);
      this.expeditionPositions.set(g.id,pos);
    }

    // Screen-sized bars drawn after all sprites so following traffic cannot
    // paint over them. No extra DOM or pathfinding work.
    for(const v of knownVehicles){
      if(!overlay.showTransportBars && v.id!==overlay.hoveredVehicleId && v.id!==overlay.selectedVehicleId)continue;
      const pos=this.vehicleScreenPositions.get(v.id);if(!pos)continue;
      const zoom=this.camera.zoom,bounds=this.transportArt.ready?transportHitBounds(v.kind):getVehicleHitBounds(v.kind);
      if(Math.abs(pos.x-this.camera.x)*zoom>rect.width/2+40||Math.abs(pos.y-this.camera.y)*zoom>rect.height/2+40)continue;
      const width=32/zoom,height=4/zoom,x=pos.x-width/2;
      let y=pos.y-bounds.top-9/zoom;
      const bar=(value:number|null,color:string)=>{
        ctx.fillStyle='#152329';ctx.fillRect(x-1/zoom,y-1/zoom,width+2/zoom,height+2/zoom);
        ctx.fillStyle='#5a6468';ctx.fillRect(x,y,width,height);
        if(value!==null){ctx.fillStyle=color;ctx.fillRect(x,y,width*Math.max(0,Math.min(1,value)),height);}
        y-=7/zoom;
      };
      // Green stamina, cyan recovery; gold cargo value remaining (red when old).
      bar(v.stamina,v.recovering?'#69c9ff':'#8de585');
      if(v.cargoAmount>0){
        const t=cargoTransitStatus(v.cargoLots);
        bar(t.retention,t.retention!==null&&t.retention<.5?'#ff8a65':'#ffd76e');
      }
    }

    this.stats.art = { ...this.tileArt.stats };

    // Pass 6: Floating delivery & milestone popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.age += dtSec;
      if (pop.age > (pop.delivery?DELIVERY_CREDIT_SECONDS:2.2)) {
        this.popups.splice(i, 1);
        continue;
      }
      if(pop.delivery){
        const d=pop.delivery,zoom=this.camera.zoom;
        const above=(id:string):Point2D|undefined=>{
          const pos=this.vehicleScreenPositions.get(id);
          const vehicle=knownVehicles.find(v=>v.id===id);
          if(!pos||!vehicle)return undefined;
          const bounds=this.transportArt.ready?transportHitBounds(vehicle.kind):getVehicleHitBounds(vehicle.kind);
          return {x:pos.x,y:pos.y-bounds.top-16/zoom};
        };
        const current=above(d.vehicleId)??{x:pop.x,y:pop.y};
        // Anchor on the delivering vehicle until the split, then keep a fixed
        // departure point while chasing the intermediate vehicles' live positions.
        if(pop.age>=DELIVERY_PREVIEW_SECONDS&&!d.splitOrigin)d.splitOrigin=current;
        const targets=new Map<string,Point2D>();
        for(const credit of d.credits){const target=above(credit.vehicleId);if(target)targets.set(credit.vehicleId,target);}
        const splits=d.credits.some(c=>c.vehicleId!==d.vehicleId&&c.amount>0);
        const soldIds=new Set(d.credits.filter(c=>!!this.sim.state.retiredVehicles[c.vehicleId]).map(c=>c.vehicleId));
        const labels=deliveryCreditLabels(pop.age,d.amount,d.credits,d.vehicleId,splits?(d.splitOrigin??current):current,targets,zoom,soldIds);
        for(const l of labels){
          ctx.save();ctx.globalAlpha=l.alpha;ctx.font=`700 ${14/zoom}px system-ui, sans-serif`;ctx.textAlign='center';
          ctx.lineWidth=3/zoom;ctx.strokeStyle='#332818';ctx.strokeText(l.text,l.x,l.y);
          ctx.fillStyle='#ffe074';ctx.fillText(l.text,l.x,l.y);ctx.restore();
        }
        continue;
      }
      const alpha = Math.max(0, 1 - pop.age / 2.2);
      const lift = pop.age * 18;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20, 16, 12, 0.85)';
      ctx.fillText(pop.text, pop.x + 1, pop.y - lift + 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y - lift);
      ctx.restore();
    }

    ctx.restore();
  }

  /** Direction 0..5 -> the two corner indices of the hex edge facing that neighbor. */
  private static readonly EDGE_CORNERS: ReadonlyArray<readonly [number, number]> = [
    [0, 1],
    [5, 0],
    [4, 5],
    [3, 4],
    [2, 3],
    [1, 2],
  ];

  /** Draws each city's area-of-control: a soft tint over its territory + a dashed boundary ring. */
  private drawTerritoryBoundaries(ctx: CanvasRenderingContext2D, tiles: HexTile[]): void {
    const cities = this.sim.knownCities;
    if (cities.length === 0) return;

    const ownerIndexAt = (coord: HexCoord): number => {
      let best = Infinity;
      let idx = -1;
      for (let i = 0; i < cities.length; i++) {
        const d = hexDistance(coord, cities[i].center);
        if (d <= SIM_CONFIG.TERRITORY_RADIUS && d < best) {
          best = d;
          idx = i;
        }
      }
      return idx;
    };

    const drawnEdges = new Set<string>();
    const radius = HEX_RADIUS;
    ctx.save();
    ctx.lineJoin = 'round';
    for (const tile of tiles) {
      const oi = ownerIndexAt(tile);
      if (oi < 0) continue;
      const color = CITY_COLORS[oi % CITY_COLORS.length];
      const center = hexToWorld(tile.q, tile.r, tile.elevation);
      const corners = hexCorners(center.x, center.y, radius);

      // Soft territorial tint
      ctx.fillStyle = color + '14';
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < 6; i++) ctx.lineTo(corners[i].x, corners[i].y);
      ctx.closePath();
      ctx.fill();

      // Boundary edges facing non-owned hexes
      for (let d = 0; d < 6; d++) {
        const n = hexNeighbor(tile, d);
        if (!this.sim.isDiscovered(n) || ownerIndexAt(n) === oi) continue;
        const k1 = `${tile.q},${tile.r}`;
        const k2 = `${n.q},${n.r}`;
        const edgeKey = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
        if (drawnEdges.has(edgeKey)) continue;
        drawnEdges.add(edgeKey);
        const [c0, c1] = WorldCanvasRenderer.EDGE_CORNERS[d];
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.4 * ART_SCALE;
        ctx.setLineDash([7 * ART_SCALE, 5 * ART_SCALE]);
        ctx.beginPath();
        ctx.moveTo(corners[c0].x, corners[c0].y);
        ctx.lineTo(corners[c1].x, corners[c1].y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawHexOutline(
    ctx: CanvasRenderingContext2D,
    coord: HexCoord,
    color: string,
    width: number
  ): void {
    const tile = this.sim.getKnownTile(coord);
    if (!tile) return;
    const center = hexToWorld(tile.q, tile.r, tile.elevation);
    const corners = hexCorners(center.x, center.y, HEX_RADIUS - 2 * ART_SCALE);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < 6; i++) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.restore();
  }

  /** Validity is evaluated with accumulated planned masks, not the live tile alone. */
  private drawMountainAccess(
    ctx: CanvasRenderingContext2D, path: readonly HexCoord[], quote: RoadRoutePreview, surface: BuildableRoadSurface,
  ): void {
    const coord = path.at(-1);
    if (!coord) return;
    const tile = quote.tiles.get(hexKey(coord)) ?? this.sim.getKnownTile(coord);
    if (!tile || !mountainTopology(tile)) return;
    const radius = 3.1 / Math.max(.85, this.camera.zoom);
    ctx.save();
    for (let d = 0; d < 6; d++) {
      const p = this.tileArt.edgePort(tile, d);
      const n = this.sim.getKnownTile(hexNeighbor(tile, d));
      if (!n) continue;
      const projected = quote.tiles.get(hexKey(n)) ?? n;
      const connected = (tile.roadMask & (1 << d)) !== 0 && (projected.roadMask & (1 << oppositeDir(d))) !== 0;
      const allowed = this.sim.previewRoadRoute([...path, n], surface).valid;
      ctx.lineWidth = Math.max(.9, radius * .4);
      ctx.fillStyle = '#27392f';
      ctx.strokeStyle = connected ? '#63d8ff' : allowed ? '#95ef9a' : '#ff8c8c';
      ctx.beginPath(); ctx.arc(p.x, p.y, radius + 1, 0, Math.PI * 2); ctx.fill();
      if (connected || allowed) {
        ctx.beginPath(); ctx.arc(p.x, p.y, radius * .65, 0, Math.PI * 2);
        if (connected) ctx.stroke(); else { ctx.fillStyle = '#95ef9a'; ctx.fill(); }
      } else {
        ctx.beginPath();
        ctx.moveTo(p.x-radius*.65,p.y-radius*.65);ctx.lineTo(p.x+radius*.65,p.y+radius*.65);
        ctx.moveTo(p.x+radius*.65,p.y-radius*.65);ctx.lineTo(p.x-radius*.65,p.y+radius*.65);ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawRoadDraft(
    ctx: CanvasRenderingContext2D, draft: NonNullable<RenderOverlayState['roadDraft']>, hovered: HexCoord | null,
  ): void {
    const anchor = draft.path.at(-1);
    if (!anchor) return;
    const candidate = draft.candidate;
    const extending = !!hovered && !!candidate?.valid;
    const path = extending ? [...draft.path, hovered!] : draft.path;
    if(path.some(c=>!this.sim.isDiscovered(c)))return;
    const quote = extending ? candidate! : draft.quote;
    this.drawHexOutline(ctx, anchor, '#63d8ff', 2.2);
    if (hovered && candidate && !candidate.ok) this.drawHexOutline(ctx, hovered, '#ff8c8c', 2.8);
    const links = roadDraftGeometry(this.tileArt, this.knownTileMap, path, quote);
    ctx.save();
    const lineWidth = Math.max(1.6, 3 / this.camera.zoom);
    const portRadius = Math.max(1.4, 3.2 / this.camera.zoom);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // Dark outline maintains contrast against snow and woodland.
    for (const link of links) {
      ctx.beginPath();
      link.points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(18,28,38,.8)'; ctx.lineWidth = lineWidth + 2; ctx.stroke();
      ctx.strokeStyle = !quote.ok ? '#ff8c8c' : link.ownership === 'public' ? '#f4cf78' :
        link.ownership === 'existing' ? '#d4dde6' : '#63d8ff';
      ctx.lineWidth = lineWidth; ctx.setLineDash([4, 3]); ctx.stroke();
      ctx.setLineDash([]);
      const color = ctx.strokeStyle;
      for (const port of link.ports) {
        ctx.beginPath(); ctx.arc(port.x, port.y, portRadius, 0, Math.PI * 2);
        ctx.fillStyle = '#17232d'; ctx.fill();
        ctx.strokeStyle = color; ctx.lineWidth = Math.max(.8, 1.5 / this.camera.zoom); ctx.stroke();
      }
    }
    ctx.restore();

    this.drawMountainAccess(ctx, draft.path, draft.quote, draft.surface);
    // Label hover feedback even when optional tooltips are switched off.
    if (!hovered || !candidate) return;
    const t = this.sim.getKnownTile(hovered);
    if (!t) return;
    const p = hexToWorld(t.q, t.r, t.elevation);
    const label = candidate.valid
      ? (candidate.ok ? `+$${candidate.cost - draft.quote.cost} · Total $${candidate.cost}` : candidate.reason!)
      : candidate.reason ?? 'Blocked';
    ctx.save();
    const scale = 1 / this.camera.zoom;
    ctx.translate(p.x, p.y - 21 * ART_SCALE); ctx.scale(scale, scale);
    ctx.font = '700 12px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(18,28,38,.94)';
    ctx.beginPath(); ctx.roundRect(-w/2, -11, w, 22, 7);ctx.fill();
    ctx.fillStyle = candidate.ok ? '#9ef7c0' : '#ff9d9d';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, 0, 0);
    ctx.restore();
  }

  private drawRouteHighlight(
    ctx: CanvasRenderingContext2D,
    route: HexCoord[],
    color: string, water=false
  ): void {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    let connected=false;
    for (let i=1; i<route.length; i++) {
      const a=this.sim.getKnownTile(route[i-1]), b=this.sim.getKnownTile(route[i]);
      const dir=directionBetween(route[i-1],route[i]);
      if(!a||!b||dir<0){connected=false;continue;}
      const path=water?[hexToWorld(a.q,a.r,a.elevation),hexToWorld(b.q,b.r,b.elevation)]:this.tileArt.edgePath(a,b,dir,this.knownTileMap);
      path.forEach((p,j)=>j||connected?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
      connected=true;
    }
    ctx.stroke();
    ctx.restore();
  }
}

export { hexEquals };
