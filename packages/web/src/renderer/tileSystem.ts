import {
  hasEdge, hexKey, hexNeighbor, isRoadMaskAllowed, listEdges, mountainTopology, oppositeDir,
  type HexTile, type RoadSurface, type TerrainType, type Vehicle,
} from '@civtransport/sim';
import catalog from '../../../../artwork/00b/manifest.json';
import {
  ELEVATION_PX, evalQuadBezier, getRoadCurveControl, getRoadHub,
  hexCorners, hexEdgeMidpoint, hexToWorld, HEX_RADIUS, type Point2D,
} from './geometry.js';

type Pixel = [number, number];
type Grade = Exclude<RoadSurface, 'none'>;
interface RoadArt {
  centerline: Pixel[];
  overlays: Partial<Record<Grade, string>>;
}
interface PairArt extends RoadArt { edges: [number, number] }
interface ArmArt extends RoadArt { edge: number }
interface TileArt {
  id: string;
  terrain: TerrainType;
  base: string;
  access: number[];
  routes: PairArt[];
  arms: ArmArt[];
  riverEdges?: [number, number];
}
interface SpriteFrame { atlas: string; rect: [number, number, number, number] }
interface TileCatalog {
  version: number;
  geometry: { canvas: Pixel; anchor: Pixel; edgeMidpoints: Pixel[] };
  terrain: TileArt[];
  spriteFrames: Record<string, SpriteFrame>;
  donkey: { anchor: Pixel; directions: { direction: number; frames: string[] }[] };
}
const data = catalog as unknown as TileCatalog;
const terrainById = new Map(data.terrain.map((t) => [t.id, t]));
const landIds: Record<Exclude<TerrainType,'mountain'|'river'>, string[]> = {
  plains: ['plains_meadow', 'plains_rocky', 'plains_rolling'],
  forest: ['forest_pines','forest_mixed','forest_oaks'],
  hills: ['hills_rolling','hills_ridge','hills_knolls'],
  marsh: ['marsh_reeds','marsh_pools','marsh_fen'],
};
const riverByMask = new Map<number, TileArt[]>();
for (const t of data.terrain) {
  if (!t.riverEdges) continue;
  const mask = maskFor(t.riverEdges);
  const group = riverByMask.get(mask) ?? [];
  group.push(t);
  riverByMask.set(mask, group);
}
const [anchorX, anchorY] = data.geometry.anchor;
const [donkeyX, donkeyY] = data.donkey.anchor;
const urls: Record<string, string> = {
  'atlases/terrain_and_roads.png': new URL('../../../../artwork/00b/atlases/terrain_and_roads.png', import.meta.url).href,
  'atlases/donkeys.png': new URL('../../../../artwork/00b/atlases/donkeys.png', import.meta.url).href,
};

export interface TileRenderPlan {
  /** A null template means the complete old tile, not a silent missing road. */
  template: TileArt | null;
  roadOverlays: string[];
  /** All points are projected world-pixel offsets relative to the logical tile center. */
  hub: Point2D;
  arms: Partial<Record<number, Point2D[]>>;
  fallbackReason?: 'legacy-terrain' | 'river-ports' | 'mountain-mask' | 'surface';
}

const mod = (x: number, n: number): number => ((x % n) + n) % n;
const toLocal = ([x, y]: Pixel): Point2D => ({ x: x - anchorX, y: y - anchorY });
function maskFor(dirs: number[]): number { return dirs.reduce((mask, d) => mask | (1 << d), 0); }
function legacyPlan(tile: HexTile, reason: TileRenderPlan['fallbackReason']): TileRenderPlan {
  const center = hexToWorld(tile.q, tile.r, tile.elevation);
  const hub = getRoadHub(tile);
  return { template: null, roadOverlays: [], arms: {}, hub: {x: hub.x-center.x, y:hub.y-center.y}, fallbackReason: reason };
}

/** Same neighbour convention as the simulation and original river renderer. */
export function riverPortMask(tile: HexTile, tiles: Map<string, HexTile>): number {
  const ports: number[] = [];
  const offMap: number[] = [];
  for (let d = 0; d < 6; d++) {
    const n = tiles.get(hexKey(hexNeighbor(tile, d)));
    if (n?.terrain === 'river') ports.push(d);
    if (!n) offMap.push(d);
  }
  if (ports.length === 1 && offMap.length) {
    const straight = oppositeDir(ports[0]);
    ports.push(offMap.includes(straight) ? straight : offMap[0]);
  }
  return maskFor(ports);
}

function distance(a: Point2D, b: Point2D): number { return Math.hypot(b.x-a.x,b.y-a.y); }
function lerp(a: Point2D, b: Point2D, t: number): Point2D {
  return { x: a.x+(b.x-a.x)*t, y: a.y+(b.y-a.y)*t };
}

/** Split a full authored path into two hub→edge halves at its arclength midpoint. */
export function splitPolyline(points: Point2D[]): [Point2D[], Point2D[]] {
  if (points.length < 2) return [points.slice(), points.slice()];
  const total = points.slice(1).reduce((sum, p, i) => sum+distance(points[i],p),0);
  let remain=total/2;
  for (let i=1;i<points.length;i++) {
    const segment=distance(points[i-1],points[i]);
    if (segment > 0 && remain <= segment) {
      const mid=lerp(points[i-1],points[i],remain/segment);
      return [[mid,...points.slice(0,i).reverse()],[mid,...points.slice(i)]];
    }
    remain-=segment;
  }
  return [[points[0]],[points[0],...points.slice(1)]];
}

export function samplePolyline(points: Point2D[], t: number): Point2D {
  if (!points.length) return {x:0,y:0};
  if (t<=0 || points.length===1) return points[0];
  if (t>=1) return points[points.length-1];
  let total=0;
  for (let i=1;i<points.length;i++) total+=distance(points[i-1],points[i]);
  let remain=total*t;
  for (let i=1;i<points.length;i++) {
    const len=distance(points[i-1],points[i]);
    if (len>0 && remain<=len) return lerp(points[i-1],points[i],remain/len);
    remain-=len;
  }
  return points[points.length-1];
}

/** Deterministic artwork selection. Surface upgrades never select a different base. */
export function resolveTilePlan(tile: HexTile, tiles: Map<string, HexTile>, ports = tile.terrain === 'river' ? riverPortMask(tile,tiles) : 0): TileRenderPlan {
  let template: TileArt | undefined;
  if (tile.terrain === 'mountain') {
    if (!isRoadMaskAllowed(tile,tile.roadMask)) return legacyPlan(tile,'mountain-mask');
    template=terrainById.get(mountainTopology(tile)!.id);
  }
  else if (tile.terrain === 'river') {
    const options=riverByMask.get(ports);
    if (!options?.length) return legacyPlan(tile,'river-ports');
    template=options[mod(tile.decorSeed,options.length)];
  } else {
    const ids=landIds[tile.terrain];
    template=terrainById.get(ids[mod(tile.q-tile.r,ids.length)]);
  }
  if (!template) return legacyPlan(tile,'legacy-terrain');

  const dirs=listEdges(tile.roadMask);
  const plan: TileRenderPlan={template,roadOverlays:[],arms:{},hub:{x:0,y:0}};
  if (!dirs.length) {
    if (tile.terrain!=='mountain' && template.arms.length) plan.hub=toLocal(template.arms[0].centerline[0]);
    return plan;
  }
  const grade=tile.roadSurface;
  if (grade==='none') return legacyPlan(tile,'surface');
  if (dirs.length===2) {
    const pair=template.routes.find((r)=>maskFor(r.edges)===tile.roadMask && r.overlays[grade]);
    if (pair) {
      const [a,b]=splitPolyline(pair.centerline.map(toLocal));
      plan.hub=a[0];plan.arms[pair.edges[0]]=a;plan.arms[pair.edges[1]]=b;
      plan.roadOverlays.push(pair.overlays[grade]!);
      return plan;
    }
  }
  // Mountain arms have distinct carved hubs; a single port is valid, but an
  // unsupported through-route/junction must not be drawn across a cliff.
  if (tile.terrain==='mountain' && dirs.length!==1) return legacyPlan(tile,'mountain-mask');
  for (const dir of dirs) {
    const arm=template.arms.find((a)=>a.edge===dir && a.overlays[grade]);
    if (!arm) return legacyPlan(tile,tile.terrain==='mountain'?'mountain-mask':'surface');
    const local=arm.centerline.map(toLocal);
    plan.hub=local[0];plan.arms[dir]=local;plan.roadOverlays.push(arm.overlays[grade]!);
  }
  return plan;
}

export interface TileArtStats {
  assetState: 'loading' | 'ready' | 'legacy' | 'error';
  atlasTiles: number;
  atlasRoadTiles: number;
  legacyTiles: number;
  mountainFallbacks: number;
  riverFallbacks: number;
  tinyDonkeys: number;
  terrainCache: 'off' | 'hit' | 'rebuild' | 'oversize';
}
const DEFAULT_STATS: TileArtStats={assetState:'loading',atlasTiles:0,atlasRoadTiles:0,legacyTiles:0,mountainFallbacks:0,riverFallbacks:0,tinyDonkeys:0,terrainCache:'off'};

interface CachedPlan { terrain: HexTile['terrain']; mask: number; surface: RoadSurface; seed: number; elevation: number; ports: number; plan:TileRenderPlan }
export class TileSystem {
  private images = new Map<string,HTMLImageElement>();
  private cache = new WeakMap<HexTile,CachedPlan>();
  public stats: TileArtStats={...DEFAULT_STATS};
  constructor(enabled: boolean) {
    if (!enabled) { this.stats.assetState='legacy';return; }
    void Promise.all(Object.entries(urls).map(([key,url])=>new Promise<void>((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>{this.images.set(key,img);resolve();};
      img.onerror=()=>reject(new Error('Could not load '+key));
      img.src=url;
    }))).then(()=>{this.stats.assetState='ready';}).catch((err:unknown)=>{
      this.images.clear(); this.stats.assetState='error'; console.warn('Pixel atlas unavailable; using legacy art',err);
    });
  }
  public get ready(): boolean {return this.stats.assetState==='ready';}
  public resetFrame(): void {this.stats={...DEFAULT_STATS,assetState:this.stats.assetState};}
  public plan(tile:HexTile,tiles:Map<string,HexTile>):TileRenderPlan {
    if (!this.ready) return legacyPlan(tile,'legacy-terrain');
    const ports=tile.terrain==='river'?riverPortMask(tile,tiles):0;
    const prev=this.cache.get(tile);
    if (prev && prev.terrain===tile.terrain && prev.mask===tile.roadMask && prev.surface===tile.roadSurface &&
        prev.seed===tile.decorSeed && prev.elevation===tile.elevation && prev.ports===ports) return prev.plan;
    const plan=resolveTilePlan(tile,tiles,ports);
    this.cache.set(tile,{terrain:tile.terrain,mask:tile.roadMask,surface:tile.roadSurface,seed:tile.decorSeed,elevation:tile.elevation,ports,plan});
    return plan;
  }
  public count(plan:TileRenderPlan): void {
    if (plan.template) {
      this.stats.atlasTiles++;
      if (plan.roadOverlays.length) this.stats.atlasRoadTiles++;
    } else {
      this.stats.legacyTiles++;
      if (plan.fallbackReason==='mountain-mask')this.stats.mountainFallbacks++;
      if (plan.fallbackReason==='river-ports')this.stats.riverFallbacks++;
    }
  }
  private drawFrame(ctx:CanvasRenderingContext2D,key:string,x:number,y:number,ax=anchorX,ay=anchorY):void {
    const frame=data.spriteFrames[key];
    if (!frame) return;
    const img=this.images.get(frame.atlas);
    if (!img) return;
    const [sx,sy,w,h]=frame.rect;
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(img,sx,sy,w,h,x-ax,y-ay,w,h);
  }
  public drawTile(ctx:CanvasRenderingContext2D,tile:HexTile,plan:TileRenderPlan):void {
    if (!plan.template)return;
    const center=hexToWorld(tile.q,tile.r,tile.elevation);
    this.drawFrame(ctx,plan.template.base,center.x,center.y);
    for (const overlay of plan.roadOverlays)this.drawFrame(ctx,overlay,center.x,center.y);
  }
  /** Solid quiet underlay masks fractional-pixel seams; skirts only at downhill/map edges. */
  public drawGround(ctx:CanvasRenderingContext2D,tile:HexTile,tiles:Map<string,HexTile>):void {
    const p=hexToWorld(tile.q,tile.r,tile.elevation), corners=hexCorners(p.x,p.y);
    const faces=[[0,1,0],[1,2,5],[2,3,4]] as const;
    const colors=tile.terrain==='marsh'?['#60704a','#495c3b','#596747']:['#677c45','#52663c','#627641'];
    for(let i=0;i<faces.length;i++){
      const [a,b,d]=faces[i],n=tiles.get(hexKey(hexNeighbor(tile,d)));
      const depth=n?Math.max(0,(tile.elevation-n.elevation)*ELEVATION_PX):4+tile.elevation*ELEVATION_PX;
      if(depth<.01)continue;
      ctx.fillStyle=colors[i];ctx.beginPath();ctx.moveTo(corners[a].x,corners[a].y);
      ctx.lineTo(corners[b].x,corners[b].y);ctx.lineTo(corners[b].x,corners[b].y+depth);
      ctx.lineTo(corners[a].x,corners[a].y+depth);ctx.closePath();ctx.fill();
    }
    ctx.fillStyle=tile.terrain==='marsh'?'#798347':tile.terrain==='forest'?'#6e8546':'#80974e';ctx.beginPath();ctx.moveTo(corners[0].x,corners[0].y);
    for(let i=1;i<6;i++)ctx.lineTo(corners[i].x,corners[i].y);
    ctx.closePath();ctx.fill();
  }
  public hub(tile:HexTile,tiles:Map<string,HexTile>):Point2D {
    const c=hexToWorld(tile.q,tile.r,tile.elevation),p=this.plan(tile,tiles).hub;
    return {x:c.x+p.x,y:c.y+p.y};
  }
  public edgeJoin(tile:HexTile,other:HexTile|null,d:number):Point2D {
    const p=hexToWorld(tile.q,tile.r,tile.elevation),self=hexEdgeMidpoint(p.x,p.y,d);
    if(!other)return self;
    const q=hexToWorld(other.q,other.r,other.elevation),opp=hexEdgeMidpoint(q.x,q.y,oppositeDir(d));
    return lerp(self,opp,.5);
  }
  /** The single source of truth for road highlighting, through motion and tile seams. */
  public halfPath(tile:HexTile,other:HexTile|null,d:number,tiles:Map<string,HexTile>):Point2D[] {
    const c=hexToWorld(tile.q,tile.r,tile.elevation),p=this.plan(tile,tiles),join=this.edgeJoin(tile,other,d);
    const arm=p.arms[d];
    if (arm) {
      const world=arm.map((a)=>({x:c.x+a.x,y:c.y+a.y}));
      world.push(join);
      return world;
    }
    const hub={x:c.x+p.hub.x,y:c.y+p.hub.y};
    const ctrl=getRoadCurveControl(tile,hub.x,hub.y,join,d);
    return Array.from({length:17},(_,i)=>evalQuadBezier(hub,ctrl,join,i/16));
  }
  public edgePath(a:HexTile,b:HexTile,d:number,tiles:Map<string,HexTile>):Point2D[] {
    return [...this.halfPath(a,b,d,tiles),...this.halfPath(b,a,oppositeDir(d),tiles).reverse().slice(1)];
  }
  public sample(a:HexTile,b:HexTile|null,d:number,t:number,tiles:Map<string,HexTile>):Point2D {
    if(!b||d<0)return this.hub(a,tiles);
    if(t<=.5)return samplePolyline(this.halfPath(a,b,d,tiles),t*2);
    return samplePolyline(this.halfPath(b,a,oppositeDir(d),tiles),2-2*t);
  }
  public drawSeams(ctx:CanvasRenderingContext2D,tile:HexTile,plan:TileRenderPlan,tiles:Map<string,HexTile>):void {
    if(!plan.template||!plan.roadOverlays.length||tile.roadSurface==='none')return;
    const styles:Record<Grade,[string,string,number,number]>={
      trail:['#806747','#b29a65',2,1],dirt:['#826a47','#bd9b65',3.8,2.5],
      cobble:['#454b49','#88877d',4.9,3.5],bridge:['#4d4335','#9c7950',4.4,3],
    };
    const [border,fill,outer,inner]=styles[tile.roadSurface];
    const c=hexToWorld(tile.q,tile.r,tile.elevation);
    ctx.save();ctx.lineCap='round';
    for(const d of listEdges(tile.roadMask)){
      const other=tiles.get(hexKey(hexNeighbor(tile,d)));
      if(!other||!hasEdge(other.roadMask,oppositeDir(d)))continue;
      const port=hexEdgeMidpoint(c.x,c.y,d),join=this.edgeJoin(tile,other,d);
      if(distance(port,join)<.01)continue;
      const stroke=(color:string,width:number)=>{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(port.x,port.y);ctx.lineTo(join.x,join.y);ctx.stroke();};
      stroke(border,outer);stroke(fill,inner);
    }
    ctx.restore();
  }
  public drawDonkey(ctx:CanvasRenderingContext2D,v:Vehicle,p:Point2D,d:number,timeSec:number,selected:boolean):boolean {
    if(!this.ready||v.kind!=='donkey')return false;
    const dir=mod(d,6);
    const moving=v.state==='to_origin'||v.state==='to_destination';
    const frame=moving?Math.floor(timeSec*8)%2:0;
    const key=data.donkey.directions[dir].frames[frame];
    if(selected){ctx.save();ctx.strokeStyle='#ffdf6b';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(p.x,p.y,5,3,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
    this.drawFrame(ctx,key,p.x,p.y,donkeyX,donkeyY);this.stats.tinyDonkeys++;return true;
  }
}
