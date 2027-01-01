import { INDUSTRY_KINDS, industryDefinition, isProcessor, processorInputCapacity, processIndustry, NEW_CARGOS, populateDeposits, type IndustryKind } from './industry.js';
import { newConflict, validateConflict, observeCamps, stepScouts, stepTraining, stepInfantry, infantryRecruitmentQuote, recruitInfantry, defenceNeed, receiveDefence, INFANTRY, civicRepairNeed, receiveRepair, projectConflictTile, repairDamage, damagedRoad, buildingIntegrity, stepCivicRepairs, generateCamps, campReserved, type GameMode } from './conflict.js';
import {
  addEdge,
  directionBetween,
  hasEdge,
  hexDistance,
  hexDisk,
  hexEquals,
  hexKey,
  hexNeighbor,
  hexNeighbors,
  oppositeDir,
  type HexCoord,
} from './hex.js';
import {
  CARGO_DEFS,
  BULK_CARGO_KINDS,
  emptyCargoStock,
  restoreCargoStock,
  CITY_NAMES,
  isRoadSurfaceAllowedOnTerrain,
  ROAD_DEFS,
  SIM_CONFIG,
  TERRAIN_DEFS,
  VEHICLE_DEFS,
} from './config.js';
import { getTechDef, isTechUnlocked, unmetTechPrerequisites, lifetimeCargoDelivered, researchAge, ageProgress, techAgeEligible, eligibleNationalResearch } from './technology.js';
import { isRoadMaskAllowed, isRoadMaskComplete, mountainConnectionReason } from './terrainAccess.js';
import { canVehicleEnterTile, edgeTraversalCost, findRoadRoute } from './pathfinding.js';
import type {
  BargeOrder,
  BuildableRoadSurface,
  City,
  CargoLot,
  CivTechId,
  ConstructionProject,
  HexTile,
  PlayerTechId,
  TechTrack,
  ResourceKind,
  RoadSurface,
  SimEvent,
  SimState,
  Vehicle,
  VehicleKind,
  VehicleOrder,
} from './types.js';
import { monthlyUpkeep, newOperatingCosts, operatingRates, vehicleSaleQuote, type OperatingRateOverrides, type CostCategory } from './operatingCosts.js';
import { allocateDeliveryCredits, cargoPayment, preciseMoney } from './payments.js';
import { lotUnits, newCargoLot, withdrawLots, sortLots } from './cargoLots.js';
import { cargoCapacity, nominalCapacity, cargoFatigueMultiplier, mixedHold } from './capacity.js';
import { restEndurance, travelEnduranceSpeed, travelEndurance, arrivalEndurance } from './endurance.js';
import { shouldDepart,validLoadingPolicy } from './loadingPolicy.js';
import { WaterRouter, waterSpeedMultiplier, isWaterVehicle, canNavigate } from './waterRoutes.js';
import { newWharfFlow,recordWharfTransfer,rolloverWharfFlows } from './wharfThroughput.js';
import {localSettlementFrontier,settlementRequirements} from './settlementPolicy.js';
import { chooseFrontier, expeditionEdge, expeditionRoutes, expeditionRestTile, expeditionTurn } from './expeditions.js';
import type { Expedition, ExpeditionEvent } from './types.js';
import { nearFreshwater, navigableWater } from './hydrology.js';
import { DEFAULT_MAP_RADIUS, MAX_GAME_MAP_RADIUS, cityLimitForRadius, mapTileCount, isGameSeed, generateWorld, type WorldOptions } from './worldgen.js';

export interface ActionResult {
  ok: boolean;
  reason?: string;
  cost?: number;
}

/** A read-only quote against the current network. Valid routes can still be unaffordable. */
export interface RoadRoutePreview extends ActionResult {
  valid: boolean;
  cost: number;
  tiles: Map<string, HexTile>;
}

export interface SimulationOptions extends WorldOptions { mode?:GameMode; neutralWeights?: boolean; legacyPayout?: boolean; operatingCosts?: OperatingRateOverrides; /** Explicit test/debug fixture only. */ discovery?: 'all'; /** Historical economy QA only; never set by the game UI. */ legacySettlement?: boolean }

/** Versioned full-state save. No generator replay or cargo/ID reconstruction. */
export interface SimulationSnapshot {
  version:1;
  options:SimulationOptions;
  state:Omit<SimState,'tiles'>&{tiles:HexTile[]};
  runtime:{
    stepAccumulator:number;monthAccumulator:number;nextVehicleId:number;
    nextProjectId:number;nextEventId:number;nextExpeditionId:number;
    lastAdventureMonth:Record<string,number>;
  };
}

function readSnapshot(input:unknown):SimulationSnapshot {
  const bad=()=>{throw new Error('This save is incomplete or incompatible.');};
  if(!input||typeof input!=='object')return bad();
  const save=input as SimulationSnapshot;
  if(save.version!==1)throw new Error('This save uses an unsupported game version.');
  const s=save.state,r=save.runtime;
  if(!s||!r||!save.options||typeof save.options!=='object'||
    !isGameSeed(s.seed)||!Number.isInteger(s.radius)||s.radius<1||s.radius>MAX_GAME_MAP_RADIUS||
    !Array.isArray(s.tiles)||s.tiles.length!==mapTileCount(s.radius)||
    !Array.isArray(s.cities)||!s.cities.length||!Array.isArray(s.vehicles)||
    !Array.isArray(s.expeditions)||!Array.isArray(s.expeditionEvents)||
    !Array.isArray(s.cargoHistory)||!Array.isArray(s.recentEvents)||
    !Array.isArray(s.civTechsUnlocked)||!Array.isArray(s.playerTechsUnlocked)||
    !s.discovered||!s.settlementReservations||!s.populationLedger||!s.retiredVehicles||
    !s.stationCargoLots||!s.wharfFlows||!s.metrics||!r.lastAdventureMonth)return bad();
  const numbers=[s.elapsedSeconds,s.monthIndex,s.year,s.monthOfYear,s.playerMoney,s.discoveryRevision,s.nextCargoLotId,s.civResearchPoints];
  if(numbers.some(n=>!Number.isFinite(n)||n<0)||
    !(r.stepAccumulator>=0&&r.stepAccumulator<SIM_CONFIG.FIXED_STEP_SECONDS+1e-8)||
    !(r.monthAccumulator>=0&&r.monthAccumulator<SIM_CONFIG.SECONDS_PER_MONTH+1e-8)||
    [r.nextVehicleId,r.nextProjectId,r.nextEventId,r.nextExpeditionId].some(n=>!Number.isSafeInteger(n)||n<1))return bad();
  const keys=new Set<string>();
  for(const tile of s.tiles){
    if(!tile||!Number.isInteger(tile.q)||!Number.isInteger(tile.r)||hexDistance(tile,{q:0,r:0})>s.radius||
      !Object.prototype.hasOwnProperty.call(TERRAIN_DEFS,tile.terrain)||!tile.stockpile||!tile.productionRate||
      !Number.isInteger(tile.roadMask)||tile.roadMask<0||tile.roadMask>63)return bad();
    const key=hexKey(tile);if(keys.has(key))return bad();keys.add(key);
  }
  for(const [k,v] of Object.entries(s.discovered))if(v!==true||!keys.has(k))return bad();
  for(const c of s.cities)if(!c?.center||!keys.has(hexKey(c.center))||!Number.isFinite(c.population))return bad();
  for(const v of [...s.vehicles,...s.expeditions])if(!v?.pos||!keys.has(hexKey(v.pos))||v.nextPos&&!keys.has(hexKey(v.nextPos)))return bad();
  // Found events are an existing authoritative history; the rolling national
  // quota is derived from their chronology rather than introducing a save axis.
  let previousMonth=-1;
  for(const event of s.expeditionEvents){
    if(!event||!Number.isSafeInteger(event.month)||event.month<0||event.month<previousMonth||event.month>s.monthIndex||
      event.action==='found'&&event.kind!=='settler')return bad();
    previousMonth=event.month;
  }
  for(const g of s.expeditions)if(g.settlementWealthCost!==undefined&&
    (g.kind!=='settler'||!Number.isSafeInteger(g.settlementWealthCost)||g.settlementWealthCost<0))return bad();
  if(!validateConflict(s.mode,s.conflict,keys,new Set(s.cities.map(c=>c.id)))||
    (save.options.mode??'peaceful')!==(s.mode??'peaceful'))return bad();
  // Preserve the original IDs and the one national research pool. Starter
  // knowledge and age are derived, not appended to legacy unlock arrays.
  for(const [track,unlocks] of [['civ',s.civTechsUnlocked],['player',s.playerTechsUnlocked]] as const){
    if(new Set(unlocks).size!==unlocks.length||unlocks.some(id=>{const t=getTechDef(id);return !t||t.track!==track||t.availability!=='implemented';}))return bad();
  }
  if(s.civActiveResearch!==null&&(getTechDef(s.civActiveResearch)?.track!=='civ'||getTechDef(s.civActiveResearch)?.availability!=='implemented'||s.civTechsUnlocked.includes(s.civActiveResearch)))return bad();
  const restored = structuredClone(save);
  // Version 1 saves predate newly registered ordinary freight. Fill absent
  // scalar counters without touching existing quantities, cargo lots or IDs.
  for (const tile of restored.state.tiles) tile.stockpile = restoreCargoStock(tile.stockpile);
  if(!restored.state.tiles.some(t=>t.deposit))populateDeposits(new Map(restored.state.tiles.map(t=>[hexKey(t),t])),s.seed,s.cities[0].center);
  for(const tile of restored.state.tiles)if(tile.industryInputs){for(const [cargo,n] of Object.entries(tile.industryInputs))if(!Object.hasOwn(CARGO_DEFS,cargo)||!Number.isFinite(n)||n<0)return bad();}
  restored.state.metrics.totalUnitsDelivered = restoreCargoStock(restored.state.metrics.totalUnitsDelivered);
  if (!Number.isFinite(restored.state.metrics.totalResearchSpent)) restored.state.metrics.totalResearchSpent = 0;
  for (const flow of Object.values(restored.state.wharfFlows)) {
    for (const period of [flow.current, flow.last]) {
      if (!period) continue;
      period.incoming = restoreCargoStock(period.incoming);
      period.outgoing = restoreCargoStock(period.outgoing);
    }
  }
  return restored;
}

function hexDiskCount(tiles:Map<string,HexTile>,center:HexCoord,radius:number,building:string):number {
  let count=0;for(const p of hexDisk(center,radius))if(tiles.get(hexKey(p))?.building===building)count++;return count;
}

export class GameSimulation {
  public state: SimState;
  private stepAccumulator = 0;
  private monthAccumulator = 0;
  private nextVehicleId = 1;
  private nextProjectId = 1;
  private nextEventId = 1;
  private nextExpeditionId = 1;
  private lastAdventureMonth:Record<string,number>={};
  // Derived only. Rebuilt after restore or month advance; no saved game field.
  private settlementWindow={month:-1,cursor:0,count:0};
  private waterRouter: WaterRouter;

  constructor(seed = 42, radius = DEFAULT_MAP_RADIUS, public readonly options: SimulationOptions = {}, restored?:SimulationSnapshot) {
    if(restored){
      const {tiles,...state}=restored.state;
      this.state={...state,tiles:new Map(tiles.map(t=>[hexKey(t),t]))};
      const r=restored.runtime;
      this.stepAccumulator=r.stepAccumulator;this.monthAccumulator=r.monthAccumulator;
      this.nextVehicleId=r.nextVehicleId;this.nextProjectId=r.nextProjectId;this.nextEventId=r.nextEventId;
      this.nextExpeditionId=r.nextExpeditionId;this.lastAdventureMonth=r.lastAdventureMonth;
      this.waterRouter=new WaterRouter(this.state.tiles,this.isDiscovered);
      return;
    }
    if(options.mode!==undefined&&options.mode!=='peaceful'&&options.mode!=='conflict')throw new Error('Invalid game mode');
    const world = generateWorld(seed, radius, options);
    this.waterRouter=new WaterRouter(world.tiles, this.isDiscovered);
    this.state = {
      seed,
      radius,
      ...(options.mode==='conflict'?{mode:options.mode,conflict:newConflict(seed)}:{}),
      discovered: {},
      discoveryRevision: 0,
      elapsedSeconds: 0,
      monthIndex: 0,
      year: 1,
      monthOfYear: 1,
      playerMoney: SIM_CONFIG.STARTING_MONEY,
      tiles: world.tiles,
      cities: world.cities,
      expeditions: [],
      expeditionEvents: [],
      settlementReservations: {},
      populationLedger: {initial:world.cities.reduce((n,c)=>n+c.population,0),births:0,deaths:0,settlementCharges:0,settlementRefunds:0,legacyCreated:0},
      vehicles: [],
      retiredVehicles: {},
      wharfFlows: {},
      civTechsUnlocked: [],
      civResearchPoints: 0,
      civActiveResearch: 'granaries',
      playerTechsUnlocked: [],
      metrics: {
        totalDeliveries: 0,
        totalUnitsDelivered: emptyCargoStock(),
        totalRevenue: 0,
        totalInfrastructureSpent: 0,
        totalVehicleSpent: 0,
        totalVehicleSales: 0,
        totalUpkeepSpent: 0,
        totalOperatingAssessed: 0,
        totalOperatingPaid: 0,
        totalOperatingUnpaid: 0,
        totalResearchSpent: 0,
      },
      recentEvents: [],
      stationCargoLots: {},
      cargoHistory: [],
      nextCargoLotId: 1,
    };
    this.revealFromObservation(world.cities[0].center, options.discovery==='all'?radius*2:SIM_CONFIG.INITIAL_DISCOVERY_RADIUS);
  }

  public snapshot():SimulationSnapshot {
    const {tiles,...state}=this.state;
    return structuredClone({version:1 as const,options:this.options,state:{...state,tiles:[...tiles.values()]},
      runtime:{stepAccumulator:this.stepAccumulator,monthAccumulator:this.monthAccumulator,
        nextVehicleId:this.nextVehicleId,nextProjectId:this.nextProjectId,nextEventId:this.nextEventId,
        nextExpeditionId:this.nextExpeditionId,lastAdventureMonth:this.lastAdventureMonth}});
  }

  public static fromSnapshot(input:unknown):GameSimulation {
    const snapshot=readSnapshot(input);
    return new GameSimulation(snapshot.state.seed,snapshot.state.radius,snapshot.options,snapshot);
  }

  /** Knowledge is a simulation rule, not only a rendering effect. Full reveal
   * is an explicit QA option, including tiles replaced by deterministic fixtures. */
  public readonly isDiscovered = (coord: HexCoord): boolean => {
    const key = hexKey(coord);
    return this.state.tiles.has(key) && (this.options.discovery === 'all' || this.state.discovered[key] === true);
  };

  /** Called by simulation observation (future civilisation units), never UI.
   * Radius zero is one tile. Returns only newly observed tiles in stable order. */
  public revealFromObservation(center: HexCoord, radius = 1): string[] {
    if (!this.getTile(center) || !Number.isInteger(radius) || radius < 0) return [];
    const added: string[] = [];
    // Fast local survey on large maps; full-reveal QA still iterates map once.
    const coords=mapTileCount(radius)<this.state.tiles.size
      ?hexDisk(center,radius):this.state.tiles.values();
    for (const coord of coords) {
      const key=hexKey(coord);
      if (!this.state.discovered[key]&&this.state.tiles.has(key)&&hexDistance(center,coord)<=radius) {
        this.state.discovered[key]=true;added.push(key);
      }
    }
    if (added.length) {
      this.state.discoveryRevision++;
      this.waterRouter.invalidate();
      this.repathBlockedVehicles();
    }
    return added;
  }

  public get mode():GameMode {return this.state.mode??'peaceful';}
  public get knownCamps(){return (this.state.conflict?.sightings??[]).filter(c=>this.isDiscovered(c.pos)).map(c=>({...c,visible:this.isDiscovered(c.pos)}));}
  private visibleConflictPose(g:{pos:HexCoord;nextPos?:HexCoord;progress:number;entry:number}){
    const visibleNext=g.nextPos&&this.isDiscovered(g.nextPos);
    return {pos:{...g.pos},nextPos:visibleNext?{...g.nextPos!}:undefined,progress:visibleNext?g.progress:0,entry:g.entry};
  }
  public get knownScouts(){return (this.state.conflict?.scouts??[]).filter(g=>this.isDiscovered(g.pos)).map(g=>({id:g.id,...this.visibleConflictPose(g),health:g.health,returning:g.returning}));}
  public get knownInfantry(){return (this.state.conflict?.infantry??[]).filter(g=>this.isDiscovered(g.pos)).map(g=>({id:g.id,...this.visibleConflictPose(g),health:g.health,faction:g.faction,status:g.status}));}
  public get knownConflictPeople(){
    return [...this.knownScouts.map(g=>({...g,role:'scout' as const,status:g.returning?'Returning':'Scouting'})),
      ...this.knownInfantry.map(g=>({...g,role:g.faction,status:g.status}))];
  }
  public cityWarning(cityId:string){return this.knownCities.some(c=>c.id===cityId)&&(this.state.conflict?.alerts.some(a=>a.cityId===cityId)??false);}
  public civicDefence(cityId:string){
    const city=this.knownCities.find(c=>c.id===cityId),c=this.state.conflict;if(!city||!c)return undefined;
    const d=c.defence[cityId],alert=this.cityWarning(cityId),ready=c.infantry.filter(u=>u.faction==='city'&&u.homeId===cityId).length;
    
    return {alert,wood:d?.wood??0,stone:d?.stone??0,woodNeed:defenceNeed(this.state,city,'wood'),stoneNeed:defenceNeed(this.state,city,'stone'),training:d?.training.length??0,ready};
  }
  public get knownDamage(){return Object.values(this.state.conflict?.damage??{}).filter(d=>d.seen&&this.isDiscovered(d.pos)&&(!d.other||this.isDiscovered(d.other))).map(d=>({...d,integrity:d.observedIntegrity??d.integrity}));}
  public previewInfantryRecruitment(coord:HexCoord):ActionResult {
    const city=this.getKnownCityAt(coord);
    if(!city||!hexEquals(coord,city.center)||this.getKnownTile(coord)?.building!=='city_hall')return {ok:false,reason:'Select an explored town hall'};
    return infantryRecruitmentQuote(this.state,city);
  }
  public buildInfantry(coord:HexCoord):ActionResult {
    const result=this.previewInfantryRecruitment(coord);
    if(!result.ok)return result;
    return recruitInfantry(this.state,this.getKnownCityAt(coord)!);
  }
  public civicRepairRequests(cityId:string){
    const city=this.knownCities.find(c=>c.id===cityId);return city?{wood:civicRepairNeed(this.state,city,'wood'),stone:civicRepairNeed(this.state,city,'stone')}:undefined;
  }
  public repairInfrastructure(id:string):ActionResult {
    const d=this.state.conflict?.damage[id];
    if(!d||!this.knownDamage.some(x=>x.id===id)||!d.playerOwned)return {ok:false,reason:'Repair not available'};
    if(this.state.conflict!.infantry.some(u=>u.faction==='rebel'&&hexDistance(u.pos,d.pos)<=2))return {ok:false,reason:'Site unsafe'};
    if(d.observedIntegrity!==undefined&&d.observedIntegrity!==d.integrity)return {ok:false,reason:'Reobserve site to update repair quote'};
    const cost=Math.max(1,Math.ceil(d.cost*(100-d.integrity)/100));
    if(this.state.playerMoney<cost)return {ok:false,reason:'Insufficient funds',cost};
    if(!repairDamage(this.state,d,100))return {ok:false,reason:'Repair failed'};
    this.state.playerMoney-=cost;this.state.metrics.totalInfrastructureSpent+=cost;
    this.waterRouter.invalidate();this.repathBlockedVehicles();return {ok:true,cost};
  }
  public get knownCities(): City[] {
    return this.state.cities.filter(c => this.isDiscovered(c.center));
  }
  public isVehicleDiscovered(v: Vehicle): boolean {
    return this.isDiscovered(v.pos) && (!v.nextPos || this.isDiscovered(v.nextPos));
  }
  public get knownExpeditions(): Expedition[] {
    return this.state.expeditions.filter(g=>this.isDiscovered(g.pos)&&(!g.nextPos||this.isDiscovered(g.nextPos))&&this.knownCities.some(c=>c.id===g.homeId));
  }
  public get knownVehicles(): Vehicle[] {
    return this.state.vehicles.filter(v=>this.isVehicleDiscovered(v));
  }

  /** Project only discovered edges for presentation. Never expose a hidden
   * neighbour's connection, elevation, water direction or city identity. */
  public getKnownTile(coord: HexCoord): HexTile | undefined {
    if (!this.isDiscovered(coord)) return undefined;
    return this.projectKnownTile(this.getTile(coord)!);
  }

  private projectKnownTile(tile:HexTile):HexTile {
    tile=projectConflictTile(this.state,tile);
    if(tile.deposit&&!(tile.deposit==='copper'?this.hasPlayerTech('prospecting'):this.hasCivTech('luxury_gathering'))) {
      const {deposit:_,...visible}=tile;tile=visible;
    }
    if (this.options.discovery==='all') return tile;
    let mask=0;
    for (let d=0;d<6;d++) if(this.isDiscovered(hexNeighbor(tile,d)))mask|=1<<d;
    const roadMask=tile.roadMask&mask;
    const water=tile.water?{...tile.water,mask:tile.water.mask&mask,
      downstream:tile.water.downstream!==undefined&&(mask&(1<<tile.water.downstream))?tile.water.downstream:undefined}:undefined;
    const city=this.getCityById(tile.cityId);
    if(roadMask===tile.roadMask&&water?.mask===tile.water?.mask&&water?.downstream===tile.water?.downstream&&
      (!city||this.isDiscovered(city.center))&&(tile.dockEdge===undefined||!!(mask&(1<<tile.dockEdge))))return tile;
    return {...tile,roadMask,water,cityId:city&&this.isDiscovered(city.center)?tile.cityId:null,
      roadSurface:tile.roadMask&&!roadMask?'none':tile.roadSurface,
      roadOwner:tile.roadMask&&!roadMask?'none':tile.roadOwner,
      dockEdge:tile.dockEdge!==undefined&&(mask&(1<<tile.dockEdge))?tile.dockEdge:undefined};
  }
  public getKnownCityAt(coord: HexCoord): City | undefined {
    if(!this.isDiscovered(coord))return undefined;
    const tile=this.getTile(coord)!;
    if(tile.building==='wharf')return undefined;
    const city=this.getCityById(tile.cityId);
    if(city&&this.isDiscovered(city.center))return city;
    if(tile.building==='station')for(const n of hexNeighbors(coord)){
      if(!this.isDiscovered(n))continue;
      const c=this.getCityById(this.getTile(n)?.cityId??null);
      if(c&&this.isDiscovered(c.center))return c;
    }
    return undefined;
  }
  public getKnownTerritoryOwner(coord:HexCoord):City|null {
    if(!this.isDiscovered(coord))return null;
    let owner:City|null=null,best=Infinity;
    for(const c of this.knownCities){
      const d=hexDistance(coord,c.center);
      if(d<=SIM_CONFIG.TERRITORY_RADIUS&&d<best){owner=c;best=d;}
    }
    return owner;
  }

  public getTile(coord: HexCoord): HexTile | undefined {
    return this.state.tiles.get(hexKey(coord));
  }

  public getCityById(id: string | null): City | undefined {
    if (!id) return undefined;
    return this.state.cities.find((c) => c.id === id);
  }

  public getCityAt(coord: HexCoord): City | undefined {
    const tile = this.getTile(coord);
    if (!tile) return undefined;
    if(tile.building==='wharf')return undefined;
    if (tile.cityId) return this.getCityById(tile.cityId);
    // Also allow delivering to a station directly adjacent to a city
    if (tile.building === 'station') {
      for (const n of hexNeighbors(coord)) {
        const nt = this.getTile(n);
        if (nt?.cityId) return this.getCityById(nt.cityId);
      }
    }
    return undefined;
  }

  public hasCivTech(id: CivTechId): boolean {
    return isTechUnlocked(this.state,id);
  }

  public hasPlayerTech(id: PlayerTechId): boolean {
    return isTechUnlocked(this.state,id);
  }

  /** Nominal space, not a cargo-specific load limit. */
  public getVehicleCapacity(kind: VehicleKind): number {
    return nominalCapacity(kind,this.state.playerTechsUnlocked);
  }
  public getCargoCapacity(kind: VehicleKind,cargo: ResourceKind) {
    return cargoCapacity(kind,cargo,this.state.playerTechsUnlocked,this.options.neutralWeights);
  }

  private resolveTargetSurface(
    tile: HexTile,
    requestedSurface?: BuildableRoadSurface
  ): Exclude<RoadSurface, 'none'> {
    const tDef = TERRAIN_DEFS[tile.terrain];
    if (tDef.requiresBridge) return 'bridge';
    if (requestedSurface) return requestedSurface;
    return tDef.defaultRoadSurface;
  }

  public canBuildRoadSegment(
    from: HexCoord,
    to: HexCoord,
    requestedSurface?: BuildableRoadSurface
  ): ActionResult {
    if(!this.isDiscovered(from)||!this.isDiscovered(to))return {ok:false,reason:'Undiscovered terrain'};
    return this.checkCompleteRoadSegment(from,to,requestedSurface);
  }

  private checkCompleteRoadSegment(from:HexCoord,to:HexCoord,requestedSurface?:BuildableRoadSurface):ActionResult {
    const dir = directionBetween(from, to);
    if (dir === -1) return { ok: false, reason: 'Tiles are not adjacent' };
    const ta = this.getTile(from);
    const tb = this.getTile(to);
    if (!ta || !tb) return { ok: false, reason: 'Tile out of bounds' };
    const check=this.checkRoadSegment(ta,tb,dir,requestedSurface);
    if(check.ok&&(!isRoadMaskComplete(ta,addEdge(ta.roadMask,dir))||!isRoadMaskComplete(tb,addEdge(tb.roadMask,oppositeDir(dir)))))
      return {ok:false,reason:'Build the full river crossing in a single road draft'};
    return check;
  }

  private checkRoadSegment(
    ta: HexTile, tb: HexTile, dir: number, requestedSurface?: BuildableRoadSurface
  ): ActionResult {
    if(damagedRoad(this.state,ta,tb))return {ok:false,reason:'Repair this damaged road first'};
    if(campReserved(this.state,ta)||campReserved(this.state,tb))return {ok:false,reason:'Site unavailable'};
    if(ta.water?.kind==='river'&&tb.water?.kind==='river')return {ok:false,reason:'Cannot build along a water channel'};
    if((ta.building==='wharf'&&ta.dockEdge===dir)||(tb.building==='wharf'&&tb.dockEdge===oppositeDir(dir)))return {ok:false,reason:'Dock edge is reserved for water access'};
    const accessReason = mountainConnectionReason(ta, dir) ??
      mountainConnectionReason(tb, oppositeDir(dir));
    if (accessReason) return { ok: false, reason: accessReason };
    if (hasEdge(ta.roadMask, dir) && hasEdge(tb.roadMask, oppositeDir(dir))) {
      return { ok: true, cost: 0 };
    }

    if (requestedSurface) {
      const rDef = ROAD_DEFS[requestedSurface];
      if (rDef.requiresTech && !this.hasPlayerTech(rDef.requiresTech)) {
        return { ok: false, reason: `Research Cobblestone Roads to build ${rDef.label}` };
      }
      // Check terrain restrictions only on unroaded tiles that will receive the requested surface
      const tilesToCheck = [ta, tb].filter((t) => t.roadMask === 0);
      for (const t of tilesToCheck) {
        if (!isRoadSurfaceAllowedOnTerrain(t.terrain, requestedSurface)) {
          return {
            ok: false,
            reason: `Blocked: ${rDef.label} on ${TERRAIN_DEFS[t.terrain].label}`,
          };
        }
      }
    }

    const cost = this.roadSegmentCost(ta, tb, dir, requestedSurface);
    return { ok: true, cost };
  }

  public getRoadSegmentCost(
    from: HexCoord,
    to: HexCoord,
    requestedSurface?: BuildableRoadSurface
  ): number {
    if(!this.isDiscovered(from)||!this.isDiscovered(to))return Infinity;
    const dir = directionBetween(from, to);
    if (dir === -1) return Infinity;
    const ta = this.getTile(from);
    const tb = this.getTile(to);
    if (!ta || !tb) return Infinity;
    return this.roadSegmentCost(ta, tb, dir, requestedSurface);
  }

  private roadSegmentCost(
    ta: HexTile, tb: HexTile, dir: number, requestedSurface?: BuildableRoadSurface
  ): number {
    if (mountainConnectionReason(ta, dir) || mountainConnectionReason(tb, oppositeDir(dir))) return Infinity;
    if (hasEdge(ta.roadMask, dir) && hasEdge(tb.roadMask, oppositeDir(dir))) {
      return 0;
    }

    const calcTileCost = (t: HexTile): number => {
      let c = TERRAIN_DEFS[t.terrain].roadCost;
      if (t.terrain === 'river' && this.hasPlayerTech('timber_bridges')) {
        c = Math.round(c * SIM_CONFIG.TIMBER_BRIDGES_COST_MULT);
      } else if (!TERRAIN_DEFS[t.terrain].requiresBridge) {
        const surf =
          t.roadMask !== 0 && t.roadSurface !== 'none'
            ? t.roadSurface
            : this.resolveTargetSurface(t, requestedSurface);
        c = Math.round(c * ROAD_DEFS[surf].costMultiplier);
      }
      return c;
    };

    let cost = 0;
    if (ta.roadMask === 0) {
      cost += Math.round(calcTileCost(ta) * SIM_CONFIG.ROAD_ANCHOR_TILE_FRACTION);
    }
    if (tb.roadMask === 0) {
      cost += calcTileCost(tb);
    } else {
      // Adding a new junction edge into an existing road tile
      cost += Math.round(calcTileCost(tb) * SIM_CONFIG.ROAD_JUNCTION_TILE_FRACTION);
    }
    return Math.max(SIM_CONFIG.MIN_ROAD_SEGMENT_COST, cost);
  }

  public connectHexes(
    from: HexCoord,
    to: HexCoord,
    freePublic = false,
    requestedSurface?: BuildableRoadSurface
  ): ActionResult {
    if(!freePublic&&(!this.isDiscovered(from)||!this.isDiscovered(to)))return {ok:false,reason:'Undiscovered terrain'};
    const dir = directionBetween(from, to);
    if (dir === -1) return { ok: false, reason: 'Tiles are not adjacent' };
    const ta = this.getTile(from);
    const tb = this.getTile(to);
    if (!ta || !tb) return { ok: false, reason: 'Tile out of bounds' };
    if(ta.water?.kind==='river'&&tb.water?.kind==='river')return {ok:false,reason:'Cannot build along a water channel'};
    if((ta.building==='wharf'&&ta.dockEdge===dir)||(tb.building==='wharf'&&tb.dockEdge===oppositeDir(dir)))return {ok:false,reason:'Dock edge is reserved for water access'};
    const accessReason = mountainConnectionReason(ta, dir) ??
      mountainConnectionReason(tb, oppositeDir(dir));
    if (accessReason) return { ok: false, reason: accessReason };

    if (hasEdge(ta.roadMask, dir) && hasEdge(tb.roadMask, oppositeDir(dir))) {
      return { ok: true, cost: 0 };
    }

    // Public construction waives payment, never terrain or access rules.
    const check = this.checkCompleteRoadSegment(from, to, requestedSurface);
    if (!check.ok) return check;

    const cost = freePublic ? 0 : this.getRoadSegmentCost(from, to, requestedSurface);
    if (!freePublic && this.state.playerMoney < cost) {
      return { ok: false, reason: `Need $${cost} to build road`, cost };
    }

    if (!freePublic) {
      this.state.playerMoney -= cost;
      this.state.metrics.totalInfrastructureSpent += cost;
    }

    this.applyRoadSegment(ta, tb, dir, freePublic, requestedSurface);
    if (!freePublic) this.cancelSupersededRoadProjects(from, to);
    this.repathBlockedVehicles();
    return { ok: true, cost };
  }

  private applyRoadSegment(
    ta: HexTile, tb: HexTile, dir: number, freePublic: boolean, requestedSurface?: BuildableRoadSurface
  ): void {
    const taHadRoad = ta.roadMask !== 0;
    const tbHadRoad = tb.roadMask !== 0;

    ta.roadMask = addEdge(ta.roadMask, dir);
    tb.roadMask = addEdge(tb.roadMask, oppositeDir(dir));

    const assignSurface = (t: HexTile, hadRoad: boolean) => {
      if (!hadRoad || t.roadSurface === 'none') {
        t.roadSurface = this.resolveTargetSurface(t, requestedSurface);
        if(t.roadSurface==='bridge'&&!t.bridgeGrade)t.bridgeGrade='foot';
      }
      if (t.roadOwner === 'none') {
        t.roadOwner = freePublic ? 'public' : 'player';
      }
    };
    assignSurface(ta, taHadRoad);
    assignSurface(tb, tbHadRoad);
  }

  private cancelSupersededRoadProjects(from: HexCoord, to: HexCoord): void {
    for (const c of this.state.cities) {
      const p = c.activeProject;
      if (
        p && p.kind === 'public_road' && p.roadFromCoord &&
        ((hexEquals(p.roadFromCoord, from) && hexEquals(p.targetCoord, to)) ||
          (hexEquals(p.roadFromCoord, to) && hexEquals(p.targetCoord, from)))
      ) {
        c.activeProject = null;
      }
    }
  }

  /** Simulate the entire chain on copies of touched tiles, in click order.
   * Reuse the single-edge rules, including accumulated mountain masks and costs. */
  public previewRoadRoute(path: readonly HexCoord[], surface?: BuildableRoadSurface): RoadRoutePreview {
    const quote=this.planRoadRoute(path,surface);
    return {...quote,tiles:new Map([...quote.tiles].map(([key,tile])=>[key,this.projectKnownTile(tile)]))};
  }

  private planRoadRoute(path: readonly HexCoord[], surface?: BuildableRoadSurface): RoadRoutePreview {
    const tiles = new Map<string, HexTile>();
    const copyTile = (coord: HexCoord): HexTile | undefined => {
      const key = hexKey(coord);
      const found = tiles.get(key);
      if (found) return found;
      const original = this.getTile(coord);
      if (!original) return undefined;
      const copy = { ...original, stockpile: { ...original.stockpile }, productionRate: { ...original.productionRate } };
      tiles.set(key, copy);
      return copy;
    };
    const invalid = (reason: string): RoadRoutePreview => ({
      ok: false, valid: false, reason, cost: 0, tiles: new Map(),
    });
    if (path.some(c=>!this.isDiscovered(c))) return invalid('Undiscovered terrain');
    if (!path.length || !copyTile(path[0])) return invalid('Select a start tile');
    let cost = 0;
    for (let i = 1; i < path.length; i++) {
      const dir = directionBetween(path[i - 1], path[i]);
      if (dir === -1) return invalid('Select an adjacent hex');
      const a = copyTile(path[i - 1]), b = copyTile(path[i]);
      if (!a || !b) return invalid('Tile out of bounds');
      const check = this.checkRoadSegment(a, b, dir, surface);
      if (!check.ok) return invalid(check.reason ?? 'Blocked');
      const segmentCost = check.cost ?? 0;
      cost += segmentCost;
      if (segmentCost > 0) this.applyRoadSegment(a, b, dir, false, surface);
    }
    if([...tiles.values()].some(t=>!isRoadMaskComplete(t,t.roadMask)))
      return {ok:false,valid:true,cost,tiles,reason:'Select the opposite bank to complete the crossing'};
    const ok = this.state.playerMoney >= cost;
    return { ok, valid: true, cost, tiles,
      reason: ok ? undefined : `Need $${cost} total (have $${Math.floor(this.state.playerMoney)})` };
  }

  /** Revalidate every edge and the full price before modifying any live tile.
   * expectedCost is the last quoted total accepted by the player. */
  public buildRoadRoute(path: readonly HexCoord[], surface: BuildableRoadSurface, expectedCost: number): ActionResult {
    if (path.length < 2) return { ok: false, reason: 'Select at least two adjacent hexes' };
    const plan = this.planRoadRoute(path, surface);
    if (!plan.ok) return { ok: false, reason: plan.reason, cost: plan.cost };
    if (plan.cost !== expectedCost) {
      return { ok: false, reason: 'Road cost changed — review the new total', cost: plan.cost };
    }
    if (plan.cost === 0) return { ok: true, cost: 0 };
    // Identify newly purchased links before applying the projected masks.
    for (let i = 1; i < path.length; i++) {
      const a = this.getTile(path[i - 1])!, b = this.getTile(path[i])!;
      const d = directionBetween(a, b);
      if (!hasEdge(a.roadMask, d) || !hasEdge(b.roadMask, oppositeDir(d))) {
        this.cancelSupersededRoadProjects(a, b);
      }
    }
    for (const projected of plan.tiles.values()) {
      const tile = this.getTile(projected)!;
      tile.roadMask = projected.roadMask;
      tile.roadSurface = projected.roadSurface;
      tile.roadOwner = projected.roadOwner;
      if(projected.bridgeGrade)tile.bridgeGrade=projected.bridgeGrade;
    }
    this.state.playerMoney -= plan.cost;
    this.state.metrics.totalInfrastructureSpent += plan.cost;
    this.repathBlockedVehicles();
    return { ok: true, cost: plan.cost };
  }

  public previewEnterprise(coord:HexCoord,action:'plant'|'warehouse'|'sawmill'|'farm'|'quarry'):ActionResult {
    const specs={plant:['forest_planting',25],warehouse:['warehousing',85],sawmill:['industrial_enterprise',180],farm:['commercial_farming',120],quarry:['quarrying_rights',140]} as const;
    const [tech,cost]=specs[action];
    const fail=(reason:string):ActionResult=>({ok:false,reason,cost});
    const tile=this.getKnownTile(coord);
    if(!tile)return fail('Explore this site first');
    if(!this.hasPlayerTech(tech))return fail('Research required');
    if(this.isReservedByCityProject(coord))return fail('Site unavailable');
    if(action==='warehouse'){
      if(tile.building!=='station'||tile.warehouse||buildingIntegrity(tile)<100)return fail('Select an intact ordinary station');
    }else{
      if(tile.building!=='none'||tile.cityId||tile.saplingMonths||tile.water?.kind==='river'||tile.water?.kind==='lake'||tile.water?.kind==='sea')return fail('Select empty dry terrain');
      if(action==='plant'){
        if(tile.terrain!=='plains'||tile.roadMask||tile.water)return fail('Plant on dry road-free plains');
      }else{
        const city=this.territoryOwnerAt(coord);
        if(!city||!this.isDiscovered(city.center)||this.isForeignTerritory(coord,city))return fail('Known city jurisdiction required');
        if(action==='sawmill'&&(!this.hasCivTech('timber_processing')||!this.industrySiteValid(city,tile,'sawmill')))return fail('National Timber Processing and eligible site required');
        if(action==='farm'&&tile.terrain!=='plains')return fail('Farm requires plains');
        if(action==='quarry'&&!this.materialTerrainMatches(tile,'quarry'))return fail('Quarry requires hill or mountain');
      }
    }
    return this.state.playerMoney>=cost?{ok:true,cost}:fail('Insufficient money');
  }

  public fundEnterprise(coord:HexCoord,action:'plant'|'warehouse'|'sawmill'|'farm'|'quarry'):ActionResult {
    const q=this.previewEnterprise(coord,action);if(!q.ok)return q;
    const t=this.getTile(coord)!;
    if(action==='plant')t.saplingMonths=6;
    else if(action==='warehouse')t.warehouse=true;
    else if(action==='sawmill')this.commissionIndustry(this.territoryOwnerAt(coord)!,t,'sawmill');
    else {t.building=action;t.productionRate=action==='farm'?{food:SIM_CONFIG.FARM_PRODUCTION_RATE}:{stone:SIM_CONFIG.QUARRY_PRODUCTION_RATE};}
    this.state.playerMoney-=q.cost!;this.state.metrics.totalInfrastructureSpent+=q.cost!;
    this.pushEvent('info','Funded '+action,coord);return q;
  }

  public previewPlayerExplorer(home:HexCoord,target:HexCoord):ActionResult {
    const cost=75,fail=(reason:string):ActionResult=>({ok:false,reason,cost});
    if(!this.hasPlayerTech('surveying'))return fail('Research Surveying');
    const city=this.getKnownCityAt(home),tile=this.getKnownTile(target);
    if(!city||!hexEquals(city.center,home)||!tile||!expeditionRestTile(tile)||campReserved(this.state,target))return fail('Select a known town and frontier');
    if(!hexNeighbors(target).some(n=>this.getTile(n)&&!this.isDiscovered(n)))return fail('Select a known frontier bordering fog');
    if(hexDistance(home,target)*.8>SIM_CONFIG.ADVENTURER_ENDURANCE)return fail('Frontier beyond round-trip endurance');
    const route=expeditionRoutes(this.state.tiles,home,this.isDiscovered).get(hexKey(target));
    if(!route||route.cost*2>SIM_CONFIG.ADVENTURER_ENDURANCE||route.path.length<2)return fail('Frontier beyond round-trip endurance');
    return this.state.playerMoney>=cost?{ok:true,cost}:fail('Insufficient money');
  }

  public dispatchPlayerExplorer(home:HexCoord,target:HexCoord):ActionResult {
    const q=this.previewPlayerExplorer(home,target);if(!q.ok)return q;
    const city=this.getKnownCityAt(home)!;
    const g=this.newExpedition(city,'adventurer');g.playerOwned=true;g.people=0;g.target={q:target.q,r:target.r};
    g.path=expeditionRoutes(this.state.tiles,home,this.isDiscovered).get(hexKey(target))!.path.slice(1);
    this.state.expeditions.push(g);this.state.playerMoney-=q.cost!;this.state.metrics.totalInfrastructureSpent+=q.cost!;
    this.expeditionEvent(g,'depart');return q;
  }

  public previewBridgeReinforcement(coord:HexCoord):ActionResult{
    if(!this.isDiscovered(coord))return {ok:false,reason:'Undiscovered terrain'};
    const t=this.getTile(coord),cost=55;
    if(!t||t.roadSurface!=='bridge'||t.bridgeGrade!=='foot'||!isRoadMaskComplete(t,t.roadMask))return {ok:false,reason:'No foot bridge to reinforce',cost};
    if(!this.hasPlayerTech('structural_carpentry'))return {ok:false,reason:'Research Structural Carpentry',cost};
    if((t.damageIds?.length??0)>0)return {ok:false,reason:'Repair bridge damage first',cost};
    return this.state.playerMoney>=cost?{ok:true,cost}:{ok:false,reason:'Insufficient money',cost};
  }
  public reinforceBridge(coord:HexCoord):ActionResult{
    const q=this.previewBridgeReinforcement(coord);if(!q.ok)return q;
    const tile=this.getTile(coord)!;tile.bridgeGrade='reinforced';
    this.state.playerMoney-=q.cost!;this.state.metrics.totalInfrastructureSpent+=q.cost!;
    this.repathBlockedVehicles();return q;
  }
  public upgradeRoad(coord: HexCoord, targetSurface: 'dirt' | 'cobble'): ActionResult {
    if(!this.isDiscovered(coord))return {ok:false,reason:'Undiscovered terrain'};
    const tile = this.getTile(coord);
    if (!tile || tile.roadMask === 0) {
      return { ok: false, reason: 'No road on this tile' };
    }
    if (!isRoadMaskComplete(tile, tile.roadMask)) {
      return { ok: false, reason: 'Invalid mountain pass; no road upgrade possible' };
    }
    if (tile.roadSurface === 'bridge') {
      return { ok: false, reason: 'Bridge grade is independent of road surface' };
    }
    if (!isRoadSurfaceAllowedOnTerrain(tile.terrain, targetSurface)) {
      return {
        ok: false,
        reason: `${TERRAIN_DEFS[tile.terrain].label} blocks ${ROAD_DEFS[targetSurface].label}`,
      };
    }
    if (targetSurface === 'cobble' && !this.hasPlayerTech('cobblestone_roads')) {
      return { ok: false, reason: 'Research Cobblestone Roads first' };
    }
    if (targetSurface === 'dirt' && tile.roadSurface !== 'trail') {
      return { ok: false, reason: 'Only donkey trails can be upgraded to dirt road' };
    }
    if (targetSurface === 'cobble' && tile.roadSurface !== 'trail' && tile.roadSurface !== 'dirt') {
      return { ok: false, reason: 'Already a Cobblestone Road' };
    }
    const cost =
      targetSurface === 'dirt' ? SIM_CONFIG.DIRT_UPGRADE_COST : SIM_CONFIG.COBBLE_UPGRADE_COST;
    if (this.state.playerMoney < cost) {
      return { ok: false, reason: `Need $${cost}`, cost };
    }
    this.state.playerMoney -= cost;
    this.state.metrics.totalInfrastructureSpent += cost;
    tile.roadSurface = targetSurface;
    this.repathBlockedVehicles();
    return { ok: true, cost };
  }

  public upgradeRoadToCobble(coord: HexCoord): ActionResult {
    return this.upgradeRoad(coord, 'cobble');
  }

  public buildStation(coord: HexCoord): ActionResult {
    if(!this.isDiscovered(coord))return {ok:false,reason:'Undiscovered terrain'};
    const tile = this.getTile(coord);
    if (!tile) return { ok: false, reason: 'Invalid tile' };
    if (tile.building !== 'none') {
      return { ok: false, reason: 'Tile already has a building' };
    }
    if (this.isReservedByCityProject(coord)) {
      return { ok: false, reason: this.knownCities.some(c=>c.activeProject&&hexEquals(c.activeProject.targetCoord,coord))?'Tile is reserved by an active city construction project':'Site unavailable' };
    }
    if (tile.terrain === 'river' || tile.terrain === 'mountain') {
      return { ok: false, reason: 'Cannot build station on river or snow mountain' };
    }
    const cost = SIM_CONFIG.STATION_BUILD_COST;
    if (this.state.playerMoney < cost) {
      return { ok: false, reason: `Need $${cost}`, cost };
    }
    this.state.playerMoney -= cost;
    this.state.metrics.totalInfrastructureSpent += cost;
    tile.building = 'station';
    if (tile.roadSurface === 'none') {
      tile.roadSurface = TERRAIN_DEFS[tile.terrain].defaultRoadSurface;
      tile.roadOwner = 'player';
    }
    this.pushEvent('info', `Built transport station`, coord);
    return { ok: true, cost };
  }

  /** Wharf land and water endpoints are distinct; the dock never creates road bits. */
  public dockWater(coord:HexCoord,kind?:VehicleKind):HexCoord|null {
    if(!this.isDiscovered(coord))return null;
    const t=this.getTile(coord);
    if(t?.building!=='wharf'||t.dockEdge===undefined||buildingIntegrity(t)<=0)return null;
    const node=hexNeighbor(coord,t.dockEdge);
    return this.isDiscovered(node)&&(!kind||kind===(t.dockType==='sea'?'sailboat':'barge'))&&canNavigate(this.getTile(node),t.dockType==='sea'?'sailboat':'barge')?node:null;
  }
  public wharfDockEdges(coord:HexCoord):number[] {
    if(!this.isDiscovered(coord))return [];
    const t=this.getTile(coord);
    if(!t||t.terrain==='river'||t.terrain==='mountain')return [];
    return [0,1,2,3,4,5].filter(d=>!(t.roadMask&(1<<d))&&this.isDiscovered(hexNeighbor(coord,d))&&navigableWater(this.getTile(hexNeighbor(coord,d))));
  }
  public coastalDockEdges(coord:HexCoord):number[]{
    const t=this.getKnownTile(coord);if(!t||t.terrain==='river'||t.terrain==='mountain'||!this.hasPlayerTech('coastal_ports'))return [];
    return [0,1,2,3,4,5].filter(d=>!(t.roadMask&(1<<d))&&this.isDiscovered(hexNeighbor(coord,d))&&canNavigate(this.getTile(hexNeighbor(coord,d)),'sailboat'));
  }
  public previewCoastalPort(coord:HexCoord,edge:number):ActionResult{
    const cost=220,t=this.getKnownTile(coord);
    if(!t||t.building!=='none'||t.saplingMonths||this.isReservedByCityProject(coord)||!this.coastalDockEdges(coord).includes(edge))return {ok:false,reason:'Requires Coastal Ports and a free known saltwater bank',cost};
    return this.state.playerMoney>=cost?{ok:true,cost}:{ok:false,reason:'Insufficient funds',cost};
  }
  public buildCoastalPort(coord:HexCoord,edge:number):ActionResult{
    const q=this.previewCoastalPort(coord,edge);if(!q.ok)return q;const t=this.getTile(coord)!;
    t.building='wharf';t.dockType='sea';t.dockEdge=edge;t.wharfUpgraded=true;this.state.wharfFlows[hexKey(t)]=newWharfFlow();
    this.state.playerMoney-=q.cost!;this.state.metrics.totalInfrastructureSpent+=q.cost!;this.waterRouter.invalidate();return q;
  }
  public previewWharfUpgrade(coord:HexCoord):ActionResult{
    const cost=100,t=this.getKnownTile(coord);
    if(!t||t.building!=='wharf'||t.wharfUpgraded||buildingIntegrity(t)<100||!this.hasPlayerTech('wharf_construction'))return {ok:false,reason:'Research Wharf Construction and select intact ordinary wharf',cost};
    return this.state.playerMoney>=cost?{ok:true,cost}:{ok:false,reason:'Insufficient funds',cost};
  }
  public upgradeWharf(coord:HexCoord):ActionResult{
    const q=this.previewWharfUpgrade(coord);if(!q.ok)return q;this.getTile(coord)!.wharfUpgraded=true;this.state.playerMoney-=q.cost!;this.state.metrics.totalInfrastructureSpent+=q.cost!;return q;
  }
  public previewWharf(coord:HexCoord,edge?:number):ActionResult {
    if(!this.isDiscovered(coord))return {ok:false,reason:'Undiscovered terrain'};
    const t=this.getTile(coord),cost=SIM_CONFIG.WHARF_BUILD_COST;
    if(!t||t.building!=='none'||this.isReservedByCityProject(coord))return {ok:false,reason:'Occupied or reserved site',cost};
    const choices=this.wharfDockEdges(coord);
    if(!choices.length||(edge!==undefined&&!choices.includes(edge)))return {ok:false,reason:'Choose a dry bank adjoining navigable freshwater',cost};
    if(this.state.playerMoney<cost)return {ok:false,reason:'Insufficient funds',cost};
    return {ok:true,cost};
  }
  public buildWharf(coord:HexCoord,edge?:number):ActionResult {
    const result=this.previewWharf(coord,edge);if(!result.ok)return result;
    const tile=this.getTile(coord)!;
    tile.building='wharf';tile.dockEdge=edge??this.wharfDockEdges(coord)[0];
    this.state.wharfFlows[hexKey(tile)]=newWharfFlow();
    this.state.playerMoney-=SIM_CONFIG.WHARF_BUILD_COST;
    this.state.metrics.totalInfrastructureSpent+=SIM_CONFIG.WHARF_BUILD_COST;
    this.pushEvent('info','Built transport wharf',coord);
    return result;
  }
  public buyVehicle(
    kind: VehicleKind,
    spawnCoord: HexCoord
  ): ActionResult & { vehicle?: Vehicle } {
    const result=this.prepareVehiclePurchase(kind,spawnCoord);
    if(result.ok&&result.vehicle)this.commitVehiclePurchase(result.vehicle,spawnCoord);
    return result;
  }

  /** Prepare a fresh empty vehicle without spending cash or mutating any state.
   * This lets cloning validate copied orders before committing the purchase. */
  private prepareVehiclePurchase(kind:VehicleKind,spawnCoord:HexCoord):ActionResult & {vehicle?:Vehicle} {
    if(kind==='handcart'&&!this.hasPlayerTech('handcarts'))return {ok:false,reason:'Research Handcarts first'};
    if(!this.isDiscovered(spawnCoord))return {ok:false,reason:'Undiscovered terrain'};
    const tile = this.getKnownTile(spawnCoord);
    if (!tile) return { ok: false, reason: 'Invalid tile' };
    if(!Object.hasOwn(VEHICLE_DEFS,kind))return {ok:false,reason:'Unknown transporter'};
    if(kind==='sailboat'&&(!this.hasPlayerTech('sailmaking')||!this.hasPlayerTech('coastal_ports')))return {ok:false,reason:'Research Sailmaking and Coastal Ports'};
    const dock=isWaterVehicle(kind)?this.dockWater(spawnCoord,kind):null;
    if(isWaterVehicle(kind)&&!dock)return {ok:false,reason:'Purchase vessel at a compatible dock'};
    if (!isWaterVehicle(kind) && tile.roadMask === 0 && tile.building === 'none') {
      return { ok: false, reason: 'Place transporters on a road, station, or settlement' };
    }
    if (!isWaterVehicle(kind)&&!canVehicleEnterTile(tile, kind)) {
      const reason = VEHICLE_DEFS[kind].requiresCobblestone
        ? `${VEHICLE_DEFS[kind].label} can only travel on Cobblestone Roads`
        : `${VEHICLE_DEFS[kind].label} cannot operate on dirt ${TERRAIN_DEFS[tile.terrain].label} roads (upgrade to cobblestone)`;
      return { ok: false, reason };
    }
    const def = VEHICLE_DEFS[kind];
    if (this.state.playerMoney < def.cost) {
      return { ok: false, reason: `Need $${def.cost} for ${def.label}`, cost: def.cost };
    }

    const id = `v-${this.nextVehicleId}`;
    const vehicle: Vehicle = {
      id,
      paused:false,
      kind,
      name: `${def.label} #${this.nextVehicleId}`,
      pos: { ...(dock??spawnCoord) },
      nextPos: null,
      stamina: 1,
      recovering: false,
      actualSpeed: 0,
      edgeProgress: 0,
      facingDir: 0,
      route: [],
      routeIndex: 0,
      cargoKind: null,
      cargoAmount: 0,
      cargoLots: [],
      cargoOrigin: null,
      order: null,
      state: 'idle',
      blockedReason: null,
      stateTimer: 0,
      tripsCompleted: 0,
      totalEarned: 0,
      totalUpkeepPaid: 0,
      operating: newOperatingCosts(),
      purchaseCost: def.cost,
    };
    return { ok: true, cost: def.cost, vehicle };
  }

  private commitVehiclePurchase(vehicle:Vehicle,spawnCoord:HexCoord):void {
    this.state.playerMoney-=vehicle.purchaseCost;
    this.state.metrics.totalVehicleSpent+=vehicle.purchaseCost;
    this.nextVehicleId++;
    this.state.vehicles.push(vehicle);
    this.pushEvent('info',`Purchased ${vehicle.name}`,spawnCoord);
  }

  /** Buy a new independent transporter at the first order stop. No cargo,
   * stamina, profit, route progress or costs are copied. Validate the complete
   * order before charging; broken orders or insufficient funds leave no clone. */
  public cloneVehicle(sourceId:string):ActionResult & {vehicle?:Vehicle} {
    const source=this.state.vehicles.find(v=>v.id===sourceId);
    if(!source||!this.isVehicleDiscovered(source))return {ok:false,reason:'Transporter not found'};
    const bargeOrder=isWaterVehicle(source.kind)?source.bargeOrder:undefined;
    const roadOrder=!isWaterVehicle(source.kind)?source.order:undefined;
    const spawn=bargeOrder?.stops[0]?.wharf??roadOrder?.origin;
    if(!spawn)return {ok:false,reason:'Assign a route before cloning this transporter'};
    const purchase=this.prepareVehiclePurchase(source.kind,spawn);
    if(!purchase.ok||!purchase.vehicle)return purchase;
    const clone=purchase.vehicle;
    const assigned=bargeOrder?this.applyBargeOrder(clone,bargeOrder,false):this.applyRoadOrder(clone,roadOrder!,false);
    if(!assigned.ok||clone.state==='blocked')return {ok:false,reason:assigned.reason??clone.blockedReason??'Cannot clone an invalid route'};
    this.commitVehiclePurchase(clone,spawn);
    return purchase;
  }

  /** Pause parks a transporter in place without changing its itinerary, cargo
   * or financial history. It is bypassable by other traffic while parked. */
  public setVehiclePaused(id:string,paused:boolean):ActionResult {
    const v=this.state.vehicles.find(x=>x.id===id);
    if(!v||!this.isVehicleDiscovered(v))return {ok:false,reason:'Transporter not found'};
    v.paused=paused;
    if(paused)v.actualSpeed=0;
    else if(v.state==='blocked'){
      if(isWaterVehicle(v.kind)&&v.bargeOrder)this.routeBarge(v,true);
      else if(v.order)this.routeVehicleTo(v,v.cargoAmount?v.order.destination:v.order.origin,v.cargoAmount?'to_destination':'to_origin',true);
    }
    return {ok:true};
  }

  /** An empty vehicle may be sold anywhere. Keep its archival ledger because
   * already-staged cargo can earn a share of a later city delivery. */
  public sellVehicle(id:string):ActionResult & {proceeds?:number} {
    const index=this.state.vehicles.findIndex(v=>v.id===id);
    if(index<0)return {ok:false,reason:'Transporter not found'};
    const v=this.state.vehicles[index],quote=vehicleSaleQuote(v);
    if(quote.reason)return {ok:false,reason:quote.reason};
    this.state.retiredVehicles[id]={id:v.id,name:v.name,kind:v.kind,pos:{...v.pos},soldAt:this.state.elapsedSeconds,
      saleProceeds:quote.proceeds,totalEarned:v.totalEarned,purchaseCost:v.purchaseCost,operating:structuredClone(v.operating),tripsCompleted:v.tripsCompleted};
    this.state.vehicles.splice(index,1);
    this.state.playerMoney=preciseMoney(this.state.playerMoney+quote.proceeds);
    this.state.metrics.totalVehicleSales=preciseMoney(this.state.metrics.totalVehicleSales+quote.proceeds);
    this.pushEvent('info',`Sold ${v.name} for $${quote.proceeds}`,v.pos,quote.proceeds);
    return {ok:true,proceeds:quote.proceeds};
  }

  /** Mail is produced at a real city hall and must reach a different city,
   * never a station (even if a station would count as a city for other cargo). */
  private mailDestinationError(origin: HexCoord, destination: HexCoord): string | null {
    const source = this.getTile(origin);
    const originCity = source?.building === 'city_hall' ? this.getCityById(source.cityId) : undefined;
    if (!originCity || !hexEquals(originCity.center, origin)) return 'Mail must be collected from a City Hall';
    const dest = this.getTile(destination);
    const destCity = dest && dest.building !== 'station' && dest.building!=='wharf' ? this.getCityById(dest.cityId) : undefined;
    if (!destCity || !this.isDiscovered(destCity.center)) return 'Mail must be delivered to a city, not a station';
    if (originCity.id === destCity.id) return 'Mail must be delivered to a different city';
    return null;
  }

  private genuineMail(lot:CargoLot,final:HexCoord):boolean {
    return lot.cargo==='mail'&&!!lot.source&&!!lot.finalCity&&hexEquals(lot.finalCity,final)&&
      !lot.legacyUnknown&&lot.pickedUpAt!==null&&this.mailDestinationError(lot.source,final)===null&&
      this.getTile(lot.source)?.cityId===lot.sourceCityId;
  }
  private mailOrderError(order:VehicleOrder,vehicle:Vehicle,checkStock=false):string|null {
    const origin=this.getTile(order.origin),dest=this.getTile(order.destination);
    if(origin?.building==='station')return 'Mail must be collected from a City Hall, not an ordinary station';
    if(dest?.building==='station')return 'Mail must be delivered to a city, not a station';
    const relay=origin?.building==='wharf'||dest?.building==='wharf';
    if(!relay){
      if(order.finalCity&&!hexEquals(order.finalCity,order.destination))return 'Mail is bound to another city';
      const error=this.mailDestinationError(order.origin,order.destination);if(error)return error;
      if(vehicle.cargoLots.some(l=>l.finalCity&&!hexEquals(l.finalCity,order.destination)))return 'Mail is bound to another city';
      if(vehicle.cargoAmount>0)return this.mailDestinationError(vehicle.cargoLots[0]?.source??vehicle.cargoOrigin??order.origin,order.destination);
      return null;
    }
    const final=order.finalCity??(dest?.building!=='wharf'?order.destination:undefined);
    if(!final||this.getTile(final)?.building!=='city_hall')return 'Select the intended final City Hall for wharf Mail';
    if(dest?.building!=='wharf'&&!hexEquals(order.destination,final))return 'Mail is bound to another city';
    if(checkStock&&origin?.building==='wharf'&&origin.stockpile.mail>0&&!this.state.stationCargoLots[hexKey(origin)]?.mail?.some(l=>this.genuineMail(l,final)))return 'No Mail at this wharf is bound to the selected city';
    if(origin?.building!=='wharf'){
      const err=this.mailDestinationError(order.origin,final);if(err)return err;
    }
    if(vehicle.cargoAmount>0&&vehicle.cargoLots.some(l=>!this.genuineMail(l,final)))return 'Loaded Mail has a different or unknown final city';
    return null;
  }
  public assignOrder(vehicleId: string, order: VehicleOrder): ActionResult {
    const vehicle = this.state.vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) return { ok: false, reason: 'Vehicle not found' };
    if(isWaterVehicle(vehicle.kind))return this.assignBargeOrder(vehicleId,{stops:[{wharf:order.origin,load:[order.cargo],unload:[]},{wharf:order.destination,load:[],unload:[order.cargo]}],repeat:order.repeat,loading:order.loading,finalCity:order.finalCity});
    return this.applyRoadOrder(vehicle,order);
  }

  /** A producer/processor is a real endpoint, not an alias for its city. */
  public knownIndustryInput(coord:HexCoord,cargo:ResourceKind):number {
    const tile=this.getKnownTile(coord);return tile?processorInputCapacity(tile,cargo):0;
  }
  private cityCargoDemand(city:City,cargo:ResourceKind):number {
    if(!NEW_CARGOS.includes(cargo))return Infinity;
    const p=city.activeProject;
    const quota=Math.max(0,(p?.quota[cargo]??0)-(p?.delivered[cargo]??0));
    if(cargo==='luxury'&&this.hasCivTech('markets'))return Math.max(0,Math.min(12,Math.ceil(city.population/4))-(city.luxuryReceivedThisMonth??0));
    return quota;
  }
  public knownCityCargoDemand(cityId:string,cargo:ResourceKind):number {
    const city=this.knownCities.find(c=>c.id===cityId);return city?this.cityCargoDemand(city,cargo):0;
  }

  private applyRoadOrder(vehicle:Vehicle,order:VehicleOrder,checkMailStock=true):ActionResult {
    if(!this.isVehicleDiscovered(vehicle)||![order.origin,order.destination,...(order.finalCity?[order.finalCity]:[])].every(this.isDiscovered))return {ok:false,reason:'Undiscovered terrain'};
    if(!validLoadingPolicy(order.loading))return {ok:false,reason:'Invalid loading threshold or timeout'};
    if (this.getCargoCapacity(vehicle.kind,order.cargo).units === 0) return {ok:false,reason:'This transporter cannot carry one unit of this cargo'};
    if (hexEquals(order.origin, order.destination)) {
      return { ok: false, reason: 'Origin and destination must be different tiles' };
    }
    if (vehicle.cargoAmount > 0 && vehicle.cargoKind !== order.cargo) {
      return {
        ok: false,
        reason: `Cannot switch to ${CARGO_DEFS[order.cargo].label} while carrying ${vehicle.cargoAmount} ${vehicle.cargoKind}`,
      };
    }
    const originTile = this.getTile(order.origin);
    if (order.cargo === 'mail') {
      const error=this.mailOrderError(order,vehicle,checkMailStock);
      if(error)return {ok:false,reason:error};
    } else if (!originTile || (originTile.building !== 'station' && originTile.building !== 'wharf' &&
       !((originTile.productionRate[order.cargo] ?? 0) > 0) &&
       !(originTile.stockpile[order.cargo] > 0))) {
      return { ok: false, reason: `Origin tile does not produce or store ${CARGO_DEFS[order.cargo].label}` };
    }
    const destCity = this.getKnownCityAt(order.destination);
    const destTile = this.getTile(order.destination);
    if(isProcessor(destTile)&&!industryDefinition(destTile!.building)?.inputs[order.cargo])return {ok:false,reason:'Processor does not accept this cargo'};
    if (!destCity && !isProcessor(destTile) && destTile?.building !== 'station' && destTile?.building !== 'wharf') {
      return { ok: false, reason: 'Destination must be a city or transport station' };
    }

    const deliveryRoute = findRoadRoute(
      this.state.tiles, order.origin, order.destination, vehicle.kind, this.state.playerTechsUnlocked, this.isDiscovered
    );
    if (!deliveryRoute) {
      const foot=findRoadRoute(this.state.tiles,order.origin,order.destination,'runner',this.state.playerTechsUnlocked,this.isDiscovered)?.path.find(p=>this.getTile(p)?.bridgeGrade==='foot'&&!canVehicleEnterTile(this.getTile(p)!,vehicle.kind));
      if(foot)return {ok:false,reason:`Foot bridge at (${foot.q}, ${foot.r}) requires reinforcement`};
      return {
        ok: false,
        reason: `No valid road route for ${VEHICLE_DEFS[vehicle.kind].label} between origin and destination`,
      };
    }

    // Only this vehicle is modified, and order coordinates are owned copies.
    vehicle.order = { ...order, origin: { ...order.origin }, destination: { ...order.destination }, finalCity:order.finalCity?{...order.finalCity}:undefined, loading:order.loading?{...order.loading}:undefined };
    if (vehicle.cargoAmount > 0) {
      this.routeVehicleTo(vehicle, vehicle.order.destination, 'to_destination', true);
    } else {
      vehicle.cargoKind = null;
      vehicle.cargoAmount = 0;
      vehicle.cargoLots = [];
      vehicle.cargoOrigin = null;
      this.routeVehicleTo(vehicle, vehicle.order.origin, 'to_origin', true);
    }
    // Invalid delivery orders were rejected above; a valid delivery route
    // with an unreachable approach remains assigned and visibly blocked.
    return { ok: true };
  }

  /** Shared authority for UI and purchase; 10.01 preserves historical gates. */
  public previewPlayerResearch(techId: PlayerTechId): ActionResult {
    const def=getTechDef(techId);
    if(!def||def.track!=='player')return {ok:false,reason:'Unknown tech'};
    if(this.hasPlayerTech(techId))return {ok:false,reason:'Already researched'};
    if(def.availability!=='implemented')return {ok:false,reason:'Planned technology'};
    if(unmetTechPrerequisites(this.state,def).length)return {ok:false,reason:'Prerequisites not met',cost:def.cost};
    if(!techAgeEligible(this.state,def))return {ok:false,reason:'Complete two current-age branches first',cost:def.cost};
    if(lifetimeCargoDelivered(this.state)<def.minCargo)return {ok:false,reason:`Deliver ${def.minCargo} lifetime cargo units first`,cost:def.cost};
    if(this.state.playerMoney<def.cost)return {ok:false,reason:`Need $${def.cost}`,cost:def.cost};
    return {ok:true,cost:def.cost};
  }

  public researchSummary(track:TechTrack) {
    const age=researchAge(this.state,track);
    return {track,age,progress:ageProgress(this.state,track,age),lifetimeCargo:lifetimeCargoDelivered(this.state),
      unlocked: (track==='player'?this.state.playerTechsUnlocked:this.state.civTechsUnlocked).slice(),
      active: track==='civ'?this.state.civActiveResearch:null,
      points: track==='civ'?this.state.civResearchPoints:0};
  }

  public researchPlayerTech(techId: PlayerTechId): ActionResult {
    const quote=this.previewPlayerResearch(techId);
    if(!quote.ok)return quote;
    const def=getTechDef(techId)!;
    this.state.playerMoney -= def.cost;
    this.state.metrics.totalResearchSpent += def.cost;
    this.state.playerTechsUnlocked.push(techId);
    this.pushEvent('tech', `Unlocked Transport Tech: ${def.name}`);
    this.repathBlockedVehicles();
    return { ok: true, cost: def.cost };
  }

  public sponsorCivTech(): ActionResult {
    if (!this.state.civActiveResearch) {
      return { ok: false, reason: 'All civilisation technologies researched' };
    }
    const cost = SIM_CONFIG.SPONSOR_CIV_TECH_COST;
    if (this.state.playerMoney < cost) {
      return { ok: false, reason: `Need $${cost} to sponsor research`, cost };
    }
    this.state.playerMoney -= cost;
    this.state.metrics.totalResearchSpent += cost;
    this.state.civResearchPoints += SIM_CONFIG.SPONSOR_CIV_TECH_POINTS;
    this.checkCivTechCompletion();
    return { ok: true, cost };
  }

  public previewRoute(
    origin: HexCoord,
    destination: HexCoord,
    kind: VehicleKind
  ): HexCoord[] | null {
    if(isWaterVehicle(kind)){
      const a=this.dockWater(origin,kind),b=this.dockWater(destination,kind);
      return a&&b?this.waterRouter.find(a,b,this.bargeBaseSpeed(kind),kind)?.path??null:null;
    }
    const res = findRoadRoute(
      this.state.tiles,
      origin,
      destination,
      kind,
      this.state.playerTechsUnlocked, this.isDiscovered
    );
    return res ? res.path : null;
  }

  public step(dtSeconds: number): void {
    if (dtSeconds <= 0) return;

    const FIXED_STEP = SIM_CONFIG.FIXED_STEP_SECONDS;
    this.stepAccumulator += dtSeconds;
    while (this.stepAccumulator >= FIXED_STEP - 1e-9) {
      this.stepAccumulator = Math.max(0, this.stepAccumulator - FIXED_STEP);
      this.state.elapsedSeconds += FIXED_STEP;

      // Step vehicles on a fixed timestep so throughput is identical across playback speeds
      this.stepVehicles(FIXED_STEP);
      this.stepExpeditions(FIXED_STEP);
      if(this.state.conflict){stepScouts(this.state,FIXED_STEP);observeCamps(this.state);stepTraining(this.state);stepInfantry(this.state,FIXED_STEP);
        for(const u of this.state.conflict.infantry)if(u.faction==='city'&&u.observedKey!==hexKey(u.pos)){
          u.observedKey=hexKey(u.pos);this.revealFromObservation(u.pos,2);
        }
      }

      // Step economic months on fixed interval
      this.monthAccumulator += FIXED_STEP;
      while (this.monthAccumulator >= SIM_CONFIG.SECONDS_PER_MONTH - 1e-9) {
        this.monthAccumulator = Math.max(0, this.monthAccumulator - SIM_CONFIG.SECONDS_PER_MONTH);
        this.stepMonth();
      }
    }
  }

  /** Fast-forward N game months in deterministic small steps (ideal for scenario tests). */
  public simulateMonths(months: number, stepSeconds = 0.5): void {
    const totalSeconds = months * SIM_CONFIG.SECONDS_PER_MONTH;
    let remaining = totalSeconds;
    while (remaining > 0) {
      const dt = Math.min(stepSeconds, remaining);
      this.step(dt);
      remaining -= dt;
    }
  }

  private repathBlockedVehicles(): void {
    for (const v of this.state.vehicles) {
      if(this.state.conflict&&!v.paused&&v.state==='blocked'&&v.bargeOrder){this.routeBarge(v,true);continue;}
      if (!v.paused && v.state === 'blocked' && v.order) {
        if (v.cargoAmount > 0) {
          this.routeVehicleTo(v, v.order.destination, 'to_destination', true);
        } else {
          this.routeVehicleTo(v, v.order.origin, 'to_origin', true);
        }
      }
    }
  }

  private blockVehicle(vehicle: Vehicle, reason: string): void {
    vehicle.state = 'blocked';
    vehicle.blockedReason = reason;
    vehicle.stateTimer = 0;
  }

  private canTraverseVehicleEdge(vehicle: Vehicle, from?: HexTile, to?: HexTile): boolean {
    if (!from || !to || !this.isDiscovered(from) || !this.isDiscovered(to)) return false;
    const dir = directionBetween(from, to);
    return dir >= 0 && !(from.water?.kind==='river'&&to.water?.kind==='river') && canVehicleEnterTile(from, vehicle.kind) && canVehicleEnterTile(to, vehicle.kind)
      && hasEdge(from.roadMask, dir) && hasEdge(to.roadMask, oppositeDir(dir));
  }

  private routeVehicleTo(
    vehicle: Vehicle,
    target: HexCoord,
    nextState: 'to_origin' | 'to_destination',
    preserveEdge = false
  ): void {
    const purpose = nextState === 'to_origin' ? 'pickup' : 'destination';
    const from = this.getTile(vehicle.pos);
    vehicle.blockedReason = null;
    vehicle.loadingStartedAt=undefined;
    // An order change does not teleport a vehicle back to the previous hub.
    // Finish its current edge, then follow the new route (or block at that hub).
    if (preserveEdge && vehicle.nextPos && vehicle.edgeProgress > 0) {
      const next = this.getTile(vehicle.nextPos);
      if (!this.canTraverseVehicleEdge(vehicle, from, next)) {
        this.blockVehicle(vehicle, 'Current road link is unavailable; restore the connection');
        return;
      }
      const suffix = findRoadRoute(this.state.tiles, vehicle.nextPos, target, vehicle.kind, this.state.playerTechsUnlocked, this.isDiscovered);
      vehicle.route = [{ ...vehicle.pos }, ...(suffix?.path ?? [{ ...vehicle.nextPos }])];
      vehicle.routeIndex = 0;
      vehicle.state = nextState;
      vehicle.stateTimer = 0;
      return;
    }

    const res = findRoadRoute(this.state.tiles, vehicle.pos, target, vehicle.kind, this.state.playerTechsUnlocked, this.isDiscovered);
    vehicle.route = res?.path ?? [];
    vehicle.routeIndex = 0;
    vehicle.nextPos = null;
    vehicle.edgeProgress = 0;
    vehicle.stateTimer = 0;
    if (!res) {
      this.blockVehicle(vehicle, `No valid road route to ${purpose}`);
      return;
    }
    if (hexEquals(vehicle.pos, target)) {
      vehicle.state = nextState === 'to_origin' ? 'loading' : 'unloading';
      vehicle.stateTimer = this.getLoadTime(vehicle, target) *
        (nextState === 'to_origin' ? 1 : SIM_CONFIG.UNLOAD_TIME_FACTOR);
      return;
    }
    vehicle.nextPos = res.path[1];
    vehicle.facingDir = directionBetween(res.path[0], res.path[1]);
    vehicle.state = nextState;
  }

  /** Stable start-of-tick following limits. Front-most vehicle wins; a tie
   * uses purchase ID so departures from the same hub cannot deadlock.
   * The previous approach compared already-advanced progress, allowing
   * crossing or rewinding. Snapshot limits never push a follower backwards. */
  private followingLimits(): Map<string, number> {
    const groups = new Map<string, Vehicle[]>();
    for (const v of this.state.vehicles) {
      if (v.paused || !v.nextPos) continue;
      const a = this.getTile(v.pos), b = this.getTile(v.nextPos);
      if (a?.roadSurface === 'cobble' && b?.roadSurface === 'cobble') continue;
      const key = hexKey(v.pos) + '>' + hexKey(v.nextPos);
      const group = groups.get(key);
      if (group) group.push(v);
      else groups.set(key, [v]);
    }
    const limits = new Map<string, number>();
    for (const group of groups.values()) {
      // Equal progress uses purchase ID, independent of fleet iteration order.
      group.sort((a,b) => b.edgeProgress - a.edgeProgress || Number(a.id.slice(2))-Number(b.id.slice(2)));
      for (let i = 1; i < group.length; i++) {
        const v = group[i], leader = group[i-1];
        limits.set(v.id, Math.max(v.edgeProgress, leader.edgeProgress - SIM_CONFIG.MIN_FOLLOW_GAP));
      }
    }
    return limits;
  }

  private getLoadTime(vehicle: Vehicle, coord: HexCoord): number {
    let t = VEHICLE_DEFS[vehicle.kind].loadTimeSeconds;
    const tile = this.getTile(coord);
    if(tile?.building==='wharf'&&tile.wharfUpgraded)t*=.65;
    if (tile?.building === 'station' && this.hasPlayerTech('waystation_network')) {
      t *= SIM_CONFIG.WAYSTATION_LOAD_TIME_MULT;
    }
    return t/Math.max(.25,buildingIntegrity(tile)/100);
  }

  /** Aggregate ledger; per-tick expenses do not create unbounded events. */
  private chargeOperating(v:Vehicle,category:CostCategory,raw:number):void {
    if(raw<=0)return;
    const a=v.operating[category], m=this.state.metrics;
    a.rawAssessed+=raw;
    const assessed=preciseMoney((this.options.legacyPayout?preciseMoney(a.rawAssessed):Math.round(a.rawAssessed+1e-9))-a.assessed);
    if(assessed<=0)return;
    const paid=preciseMoney(Math.max(0,Math.min(this.state.playerMoney,assessed)));
    const unpaid=preciseMoney(assessed-paid);
    this.state.playerMoney=preciseMoney(Math.max(0,this.state.playerMoney-paid));
    a.assessed=preciseMoney(a.assessed+assessed);a.paid=preciseMoney(a.paid+paid);a.unpaid=preciseMoney(a.unpaid+unpaid);
    m.totalOperatingAssessed=preciseMoney(m.totalOperatingAssessed+assessed);
    m.totalOperatingPaid=preciseMoney(m.totalOperatingPaid+paid);
    m.totalOperatingUnpaid=preciseMoney(m.totalOperatingUnpaid+unpaid);
    if(category==='upkeep'){
      v.totalUpkeepPaid=a.paid;
      m.totalUpkeepSpent=preciseMoney(m.totalUpkeepSpent+paid);
    }
  }

  private advanceCargoAge(v:Vehicle,dt:number):void {
    if(!v.cargoLots.length)return;
    const travelling=v.edgeProgress>0||(!v.paused&&(v.state==='to_origin'||v.state==='to_destination')&&!!v.nextPos);
    if(!travelling){
      if(isWaterVehicle(v.kind)){
        if(hexNeighbors(v.pos).some(n=>{const dock=this.dockWater(n);return dock&&hexEquals(dock,v.pos);}))return;
      }else{
        const building=this.getTile(v.pos)?.building;
        if(building==='station'||building==='wharf')return;
      }
    }
    const age=dt*(isWaterVehicle(v.kind)?SIM_CONFIG.BARGE_CARGO_AGE_MULT:1);
    for(const lot of v.cargoLots)if(lot.transitAgeSeconds!==null)lot.transitAgeSeconds+=age;
  }

  private recordCargoMovement(v:Vehicle,distance:number):void {
    if(distance<=0)return;
    for(const lot of v.cargoLots)lot.carriedHexes[v.id]=(lot.carriedHexes[v.id]??0)+distance;
  }

  private stepVehicles(dt: number): void {
    const limits = this.followingLimits();
    for (const v of [...this.state.vehicles].sort((a,b)=>Number(a.id.slice(2))-Number(b.id.slice(2)))) {
      v.actualSpeed = 0;
      this.advanceCargoAge(v,dt);
      const rates=operatingRates(v.kind,this.options.operatingCosts);
      v.operating.seconds+=dt;
      this.chargeOperating(v,'time',dt*rates.perSecond);
      if(v.paused){
        Object.assign(v,restEndurance(v.kind,v,dt));
        if(v.loadingStartedAt!==undefined)v.loadingStartedAt+=dt;
        continue;
      }
      if(isWaterVehicle(v.kind)){this.stepBarge(v,dt,rates.perHex);continue;}
      const moving = !!v.order && (v.state === 'to_origin' || v.state === 'to_destination') &&
        !!v.nextPos && this.canTraverseVehicleEdge(v,this.getTile(v.pos),this.getTile(v.nextPos));
      if (!moving) Object.assign(v,restEndurance(v.kind,v,dt));
      if (!v.order || v.state === 'idle' || v.state === 'blocked') continue;

      if (v.state === 'loading') {
        if (!hexEquals(v.pos, v.order.origin)) {
          this.routeVehicleTo(v, v.order.origin, 'to_origin');
          continue;
        }
        if (v.order.cargo === 'mail') {
          const error = this.mailOrderError(v.order,v);
          if (error) { this.blockVehicle(v, error); continue; }
        }
        v.stateTimer -= dt;
        if (v.stateTimer <= 0) {
          v.loadingStartedAt??=this.state.elapsedSeconds;
          const loaded = this.tryLoadCargo(v, v.order.origin, v.order.cargo);
          if(loaded>0){
            v.cargoKind=v.order.cargo;v.cargoAmount+=loaded;v.cargoOrigin??={...v.order.origin};
          }
          if(shouldDepart(v.order.loading,v.kind,v.cargoLots,[v.order.cargo],this.state.elapsedSeconds-v.loadingStartedAt,this.state.playerTechsUnlocked,this.options.neutralWeights)){
            this.routeVehicleTo(v,v.order.destination,'to_destination');
          }else{
            v.blockedReason=v.cargoAmount?'Waiting for loading target':'Waiting for cargo';
            v.stateTimer=SIM_CONFIG.WAIT_RETRY_SECONDS;
          }
        }
        continue;
      }

      if (v.state === 'unloading') {
        if (!hexEquals(v.pos, v.order.destination)) {
          this.routeVehicleTo(v, v.order.destination, 'to_destination');
          continue;
        }
        const dest = this.getTile(v.pos);
        const invalid = v.cargoKind === 'mail'
          ? (v.order.finalCity||this.getTile(v.order.origin)?.building==='wharf'?this.mailOrderError(v.order,v):this.mailDestinationError(v.cargoLots[0]?.source ?? v.cargoOrigin ?? v.order.origin, v.pos))
          : !this.getKnownCityAt(v.pos) && !isProcessor(dest) && dest?.building !== 'station' && dest?.building !== 'wharf'
            ? 'Destination is no longer a city or station' : null;
        if (invalid) { this.blockVehicle(v, invalid); continue; }
        v.stateTimer -= dt;
        if (v.stateTimer <= 0) {
          const fullyUnloaded = this.completeDelivery(v);
          if (!fullyUnloaded) {
            // Relay stockpile is full; wait briefly for space to free up
            v.stateTimer = SIM_CONFIG.WAIT_RETRY_SECONDS;
          } else if (v.order.repeat) {
            this.routeVehicleTo(v, v.order.origin, 'to_origin');
          } else {
            v.order = null;
            v.state = 'idle';
            v.blockedReason = null;
            v.route = [];
            v.routeIndex = 0;
            v.stateTimer = 0;
          }
        }
        continue;
      }

      // Moving along route
      if (!v.nextPos) {
        if (v.state === 'to_origin') {
          this.routeVehicleTo(v, v.order.origin, 'to_origin');
        } else {
          this.routeVehicleTo(v, v.order.destination, 'to_destination');
        }
        continue;
      }

      const fromTile = this.getTile(v.pos);
      const toTile = this.getTile(v.nextPos);
      if (!fromTile || !toTile || !this.canTraverseVehicleEdge(v, fromTile, toTile)) {
        this.blockVehicle(v, 'Current road link is unavailable for this transporter');
        continue;
      }

      const edgeCost = edgeTraversalCost(
        fromTile, toTile, v.kind, this.state.playerTechsUnlocked
      );
      const speed = travelEnduranceSpeed(v.kind,v,v.cargoAmount>0,edgeCost);
      const proposed = Math.min(1,v.edgeProgress + speed*dt);
      const accepted = Math.max(v.edgeProgress,Math.min(proposed,limits.get(v.id) ?? Infinity));
      const delta = accepted-v.edgeProgress;
      v.edgeProgress = accepted;
      v.actualSpeed = delta/dt;
      v.operating.physicalHexes+=delta;
      this.recordCargoMovement(v,delta);
      this.chargeOperating(v,'distance',delta*rates.perHex);
      const loadFatigue=v.cargoKind && v.cargoAmount>0
        ? cargoFatigueMultiplier(v.kind,v.cargoKind,v.cargoAmount,this.state.playerTechsUnlocked,this.options.neutralWeights)
        : 0;
      Object.assign(v,travelEndurance(v.kind,v,v.cargoAmount>0,dt,delta,toTile.terrain,edgeCost,accepted < proposed-1e-12,loadFatigue*(v.kind==='horse'&&this.hasPlayerTech('animal_husbandry')?.75:1)));

      if (v.edgeProgress >= 1) {
        v.pos = { ...v.nextPos };
        v.routeIndex += 1;
        v.edgeProgress = 0;

        if (v.routeIndex >= v.route.length - 1) {
          v.nextPos = null;
          // A reassign can finish the current edge before finding a new
          // approach. Never load or unload at an unrelated route endpoint.
          const target = v.state === 'to_origin' ? v.order.origin : v.order.destination;
          const movingState = v.state === 'to_origin' ? 'to_origin' : 'to_destination';
          if (!hexEquals(v.pos, target)) {
            this.routeVehicleTo(v, target, movingState);
          } else {
            Object.assign(v,arrivalEndurance(v.kind,v));
            v.state = movingState === 'to_origin' ? 'loading' : 'unloading';
            v.stateTimer = this.getLoadTime(v, target) *
              (movingState === 'to_origin' ? 1 : SIM_CONFIG.UNLOAD_TIME_FACTOR);
          }
        } else {
          v.nextPos = v.route[v.routeIndex + 1];
          const dir = directionBetween(v.pos, v.nextPos);
          if (dir !== -1) v.facingDir = dir;
        }
      }
    }
  }

  private bargeBaseSpeed(kind:VehicleKind='barge'){return VEHICLE_DEFS[kind].speedHexPerSec*SIM_CONFIG.VEHICLE_SPEED_SCALE;}
  public invalidateWaterRoutes():void {this.waterRouter=new WaterRouter(this.state.tiles,this.isDiscovered);}
  public bargeRouteSeconds(from:HexCoord,to:HexCoord,kind:VehicleKind='barge'):number|null {
    const a=this.dockWater(from,kind),b=this.dockWater(to,kind);
    return a&&b?this.waterRouter.find(a,b,this.bargeBaseSpeed(kind),kind)?.cost??null:null;
  }
  public assignBargeOrder(id:string,order:BargeOrder):ActionResult {
    const v=this.state.vehicles.find(v=>v.id===id&&isWaterVehicle(v.kind));
    if(!v)return {ok:false,reason:'Barge not found'};
    return this.applyBargeOrder(v,order);
  }
  private applyBargeOrder(v:Vehicle,order:BargeOrder,checkMailStock=true):ActionResult {
    if(!this.isVehicleDiscovered(v)||!order.stops.every(s=>this.isDiscovered(s.wharf))||(order.finalCity&&!this.isDiscovered(order.finalCity)))return {ok:false,reason:'Undiscovered terrain'};
    if(!validLoadingPolicy(order.loading))return {ok:false,reason:'Invalid loading threshold or timeout'};
    if(order.stops.length<2)return {ok:false,reason:'Choose at least two wharves for the barge'};
    const stops=order.stops;const nodes=stops.map(s=>this.dockWater(s.wharf,v.kind));
    if(nodes.some(n=>!n))return {ok:false,reason:'Each stop must be a compatible dock'};
    if(stops.some((s,i)=>[...s.load,...s.unload].some(c=>!Object.hasOwn(CARGO_DEFS,c))||s.load.some(c=>s.unload.includes(c))|| (i>0&&hexEquals(s.wharf,stops[i-1].wharf))))
      return {ok:false,reason:'Use distinct stops; do not load and unload the same cargo at one stop'};
    const mail=stops.some(s=>s.load.includes('mail')||s.unload.includes('mail'))||v.cargoLots.some(l=>l.cargo==='mail');
    if(mail&&(!order.finalCity||this.getTile(order.finalCity)?.building!=='city_hall'||v.cargoLots.some(l=>l.cargo==='mail'&&!this.genuineMail(l,order.finalCity!))))
      return {ok:false,reason:'Mail requires a genuine, matching intended final city'};
    if(checkMailStock&&mail&&stops.some(stop=>{const t=this.getTile(stop.wharf)!;return stop.load.includes('mail')&&t.stockpile.mail>0&&!this.state.stationCargoLots[hexKey(t)]?.mail?.some(l=>this.genuineMail(l,order.finalCity!));}))return {ok:false,reason:'No Mail at a pickup wharf is bound to the selected city'};
    if(!stops.some(s=>s.load.length)&&!v.cargoAmount)return {ok:false,reason:'Select cargo to load'};
    if(stops.some((s,i)=>s.load.some(c=>!(order.repeat?stops:stops.slice(i+1)).some(t=>t.unload.includes(c)))))return {ok:false,reason:'Every load needs a later unload (or repeat cycle)'};
    if(v.cargoLots.some(l=>!stops.some(s=>s.unload.includes(l.cargo))))return {ok:false,reason:'New order must unload every cargo currently aboard'};
    for(let i=1;i<nodes.length;i++)if(!this.waterRouter.find(nodes[i-1]!,nodes[i]!,this.bargeBaseSpeed(v.kind),v.kind))return {ok:false,reason:'Wharves are not connected by navigable water'};
    const initial=v.cargoAmount>0?stops.findIndex(s=>v.cargoLots.some(l=>s.unload.includes(l.cargo))):0;
    if(!this.waterRouter.find(v.nextPos&&v.edgeProgress>0?v.nextPos:v.pos,nodes[initial]!,this.bargeBaseSpeed(v.kind),v.kind))return {ok:false,reason:'No navigable approach'};
    v.bargeOrder={stops:stops.map(s=>({wharf:{...s.wharf},load:[...new Set(s.load)],unload:[...new Set(s.unload)]})),repeat:order.repeat,finalCity:order.finalCity?{...order.finalCity}:undefined,loading:order.loading?{...order.loading}:undefined};
    v.bargeStopIndex=initial;this.routeBarge(v,true);return {ok:true};
  }
  private routeBarge(v:Vehicle,preserveEdge=false){
    const stop=v.bargeOrder!.stops[v.bargeStopIndex!], target=this.dockWater(stop.wharf,v.kind);
    if(!target){this.blockVehicle(v,'Wharf is no longer navigable');return;}
    const keep=preserveEdge&&v.nextPos&&v.edgeProgress>0;
    const route=this.waterRouter.find(keep?v.nextPos!:v.pos,target,this.bargeBaseSpeed(v.kind),v.kind);
    if(!route){this.blockVehicle(v,'No navigable water route');return;}
    v.route=keep?[{...v.pos},...route.path]:route.path;v.routeIndex=0;
    if(!keep){v.edgeProgress=0;v.nextPos=v.route[1]??null;}
    v.loadingStartedAt=undefined;v.blockedReason=null;v.state=v.nextPos?'to_destination':'unloading';v.stateTimer=this.getLoadTime(v,stop.wharf)*SIM_CONFIG.UNLOAD_TIME_FACTOR;
  }
  private syncBargeHold(v:Vehicle){
    v.cargoAmount=lotUnits(v.cargoLots);v.cargoKind=v.cargoLots.length&&v.cargoLots.every(l=>l.cargo===v.cargoLots[0].cargo)?v.cargoLots[0].cargo:null;
  }
  private advanceBarge(v:Vehicle){
    const o=v.bargeOrder!;
    if(v.bargeStopIndex!+1<o.stops.length)v.bargeStopIndex!++;
    else if(o.repeat)v.bargeStopIndex=0;
    else {v.state='idle';v.bargeOrder=undefined;v.route=[];v.nextPos=null;v.blockedReason=null;return;}
    this.routeBarge(v);
  }
  private stepBarge(v:Vehicle,dt:number,perHex:number){
    const order=v.bargeOrder;if(!order||v.state==='idle'||v.state==='blocked')return;
    const stop=order.stops[v.bargeStopIndex!];
    if(v.nextPos){
      const a=this.getTile(v.pos),b=this.getTile(v.nextPos),mul=a&&b?waterSpeedMultiplier(a,b,v.kind):null;
      if(mul===null){this.blockVehicle(v,'Water link unavailable');return;}
      v.facingDir=directionBetween(v.pos,v.nextPos);
      const delta=Math.min(1-v.edgeProgress,this.bargeBaseSpeed(v.kind)*mul*dt);
      v.edgeProgress+=delta;v.actualSpeed=delta/dt;v.operating.physicalHexes+=delta;this.recordCargoMovement(v,delta);this.chargeOperating(v,'distance',delta*perHex);
      if(v.edgeProgress>=1-1e-10){v.pos={...v.nextPos};v.edgeProgress=0;v.nextPos=v.route[++v.routeIndex+1]??null;
        if(!v.nextPos){v.state='unloading';v.stateTimer=this.getLoadTime(v,stop.wharf)*SIM_CONFIG.UNLOAD_TIME_FACTOR;}}
      return;
    }
    const tile=this.getTile(stop.wharf);if(tile?.building!=='wharf'||!this.dockWater(stop.wharf,v.kind)||!hexEquals(v.pos,this.dockWater(stop.wharf,v.kind)!)){this.blockVehicle(v,'Not at assigned wharf');return;}
    v.stateTimer-=dt;if(v.stateTimer>0)return;
    if(v.state==='unloading'){
      if(v.cargoLots.some(l=>l.cargo==='mail'&&stop.unload.includes('mail')&&(!order.finalCity||!this.genuineMail(l,order.finalCity)))){this.blockVehicle(v,'Mail destination or provenance invalid');return;}
      const beforeUnload=v.cargoAmount;
      for(const cargo of stop.unload){
        const selected=v.cargoLots.filter(l=>l.cargo===cargo);
        let free=Math.max(0,Math.floor(SIM_CONFIG.WHARF_STORAGE*(tile.wharfUpgraded?2:1)*buildingIntegrity(tile)/100)-Object.values(tile.stockpile).reduce((a,b)=>a+b,0));
        const moved=withdrawLots(this.state,selected,Math.min(free,lotUnits(selected)));
        // withdrawLots mutates split remainders; remove whole lots from hold by identity.
        const other=v.cargoLots.filter(l=>l.cargo!==cargo);v.cargoLots=[...other,...selected];
        const target=this.stationLots(tile,cargo);target.push(...moved);sortLots(target);tile.stockpile[cargo]+=lotUnits(moved);recordWharfTransfer(this.state,tile,"incoming",cargo,lotUnits(moved));
      }
      this.syncBargeHold(v);
      if(v.cargoLots.some(l=>stop.unload.includes(l.cargo))){v.blockedReason='Wharf storage full';v.stateTimer=SIM_CONFIG.WAIT_RETRY_SECONDS;return;}
      if(beforeUnload>v.cargoAmount)v.tripsCompleted++;
      v.blockedReason=null;v.state='loading';v.stateTimer=stop.load.length?this.getLoadTime(v,stop.wharf):0;return;
    }
    if(v.state==='loading'){
      v.loadingStartedAt??=this.state.elapsedSeconds;
      for(const cargo of stop.load){
        const cap=mixedHold(v.cargoLots,v.kind).fits(cargo),amount=Math.min(cap,Math.floor(tile.stockpile[cargo]));
        if(amount>0){
          const moved=cargo==='mail'?(order.finalCity?this.withdrawMail(tile,order.finalCity,amount):[]):withdrawLots(this.state,this.stationLots(tile,cargo),amount);
          v.cargoLots.push(...moved);tile.stockpile[cargo]-=lotUnits(moved);recordWharfTransfer(this.state,tile,"outgoing",cargo,lotUnits(moved));
        }
      }
      this.syncBargeHold(v);
      if(stop.load.length&&!shouldDepart(order.loading,v.kind,v.cargoLots,stop.load,this.state.elapsedSeconds-v.loadingStartedAt)){v.blockedReason=v.cargoAmount?'Waiting for loading target':'Waiting for cargo';v.stateTimer=SIM_CONFIG.WAIT_RETRY_SECONDS;return;}
      v.blockedReason=null;this.advanceBarge(v);
    }
  }

  /** Scalar stock remains the public/UI aggregate. Existing station scalar
   * stock without history is explicitly represented as unknown, never a made-up source. */
  private stationLots(tile:HexTile,cargo:ResourceKind):CargoLot[] {
    const record=this.state.stationCargoLots[hexKey(tile)] ??= {};
    const lots=record[cargo] ??= [];
    const existing=lotUnits(lots), actual=Math.floor(tile.stockpile[cargo]);
    if(existing>actual) throw Error('Station lot inventory exceeds stock: '+hexKey(tile));
    if(actual>existing) lots.push(newCargoLot(this.state,cargo,actual-existing,null,null,null,tile.building==='station'));
    return lots;
  }

  private withdrawMail(tile:HexTile,final:HexCoord,count:number):CargoLot[]{
    const all=this.stationLots(tile,'mail'), eligible=all.filter(l=>this.genuineMail(l,final));
    const unmatched=all.filter(l=>!this.genuineMail(l,final));
    const moved=withdrawLots(this.state,eligible,count);
    all.splice(0,all.length,...unmatched,...eligible);sortLots(all);return moved;
  }

  private tryLoadCargo(vehicle: Vehicle, origin: HexCoord, cargo: ResourceKind): number {
    const cap = Math.max(0,this.getCargoCapacity(vehicle.kind,cargo).units-vehicle.cargoAmount);
    const tile = this.getTile(origin);
    if (!tile || cap<=0||buildingIntegrity(tile)<=0) return 0;
    const lots:CargoLot[]=[];
    let taken = Math.max(0,Math.min(cap,Math.floor(tile.stockpile[cargo])));
    if(cargo==='mail'&&tile.building==='wharf'){
      const final=vehicle.order?.finalCity??vehicle.order?.destination;
      if(!final)return 0;
      const pulled=this.withdrawMail(tile,final,taken);lots.push(...pulled);taken=lotUnits(pulled);tile.stockpile.mail-=taken;
    } else if(taken>0){
      if(tile.building==='station'||tile.building==='wharf') {
        lots.push(...withdrawLots(this.state,this.stationLots(tile,cargo),taken).map(l=>({...l,stationUsed:l.stationUsed||tile.building==='station'})));
      } else {
        const lot=newCargoLot(this.state,cargo,taken,origin,tile.cityId,this.state.elapsedSeconds,false);
        if(cargo==='mail'&&vehicle.order?.finalCity)lot.finalCity={...vehicle.order.finalCity};
        lots.push(lot);
      }
      tile.stockpile[cargo]-=taken;
    }
    // Adjacent producer pulls create a lot at each producer with original pickup time.
    if (taken < cap && tile.building === 'station' && cargo!=='mail') {
      for (const n of hexNeighbors(origin)) {
        if(taken>=cap) break;
        const nt=this.getTile(n);
        if(!nt||buildingIntegrity(nt)<=0||(!['farm','lumber_camp','quarry'].includes(nt.building)&&
          !(nt.building!=='station'&&nt.building!=='wharf'&&nt.building!=='city_hall'&&(nt.productionRate[cargo]??0)>0)))continue;
        const pull=Math.max(0,Math.min(cap-taken,Math.floor(nt.stockpile[cargo])));
        if(pull>0){
          nt.stockpile[cargo]-=pull;taken+=pull;
          lots.push(newCargoLot(this.state,cargo,pull,n,nt.cityId,this.state.elapsedSeconds,true));
        }
      }
    }
    vehicle.cargoLots.push(...lots);
    recordWharfTransfer(this.state,tile,"outgoing",cargo,taken);
    return taken;
  }

  /** Returns true when the vehicle is completely unloaded, false if waiting for relay space. */
  private completeDelivery(vehicle: Vehicle): boolean {
    if (!vehicle.order || !vehicle.cargoKind || vehicle.cargoAmount <= 0) return true;

    const cargo = vehicle.cargoKind;
    const cargoDef = CARGO_DEFS[cargo];
    const actualOrigin = vehicle.cargoOrigin ?? vehicle.order.origin;
    const dist = Math.max(1, hexDistance(actualOrigin, vehicle.order.destination));

    const targetCity = this.getKnownCityAt(vehicle.order.destination);
    const originTile = this.getTile(actualOrigin);
    const destTile = this.getTile(vehicle.order.destination);

    if(buildingIntegrity(destTile)<=0)return false;
    const processor=destTile&&isProcessor(destTile);
    const destCity=processor?undefined:targetCity;
    let units=vehicle.cargoAmount;
    if(processor)units=Math.min(units,processorInputCapacity(destTile!,cargo));
    else if(destCity)units=Math.min(units,this.cityCargoDemand(destCity,cargo));
    if(units<=0){vehicle.blockedReason=processor?'Processor input buffer full':'No remaining city demand';return false;}
    if (!destCity && !processor && destTile) {
      const freeSpace = Math.max(
        0,
        Math.floor(destTile.building==='wharf' ? Math.floor(SIM_CONFIG.WHARF_STORAGE*(destTile.wharfUpgraded?2:1)*buildingIntegrity(destTile)/100) - Object.values(destTile.stockpile).reduce((a,b)=>a+b,0) : Math.floor(SIM_CONFIG.MAX_TILE_STOCKPILE*(destTile.warehouse?2:1)*buildingIntegrity(destTile)/100) - destTile.stockpile[cargo])
      );
      units = Math.min(vehicle.cargoAmount, freeSpace);
      if (units <= 0) return false;
    }

    // A legacy loaded scalar (no save UI exists) can be explicitly migrated.
    if(!vehicle.cargoLots?.length) vehicle.cargoLots=[newCargoLot(this.state,cargo,vehicle.cargoAmount,null,null,null,false)];
    if(lotUnits(vehicle.cargoLots)!==vehicle.cargoAmount) throw Error('Vehicle cargo mismatch: '+vehicle.id);
    const acceptedLots=withdrawLots(this.state,vehicle.cargoLots,units);
    if(lotUnits(acceptedLots)!==units)throw Error('Accepted cargo mismatch');
    let urgencyBonus = 1.0;
    if (destCity) {
      if (cargo === 'food' && destCity.foodLastSurplus < SIM_CONFIG.URGENT_FOOD_THRESHOLD) {
        urgencyBonus = SIM_CONFIG.URGENT_FOOD_BONUS;
      } else if (
        destCity.activeProject &&
        (destCity.activeProject.quota[cargo] ?? 0) >
          (destCity.activeProject.delivered[cargo] ?? 0)
      ) {
        urgencyBonus = SIM_CONFIG.PROJECT_CARGO_BONUS;
      }
    }

    const emergencyUnits=destCity&&destTile?.building==='city_hall'?receiveDefence(this.state,destCity,cargo,units):0;
    const emergencyLots=emergencyUnits>0?withdrawLots(this.state,acceptedLots,emergencyUnits):[];
    const emergencyIds=new Set(emergencyLots.map(l=>l.id));
    const repairUnits=destCity&&destTile?.building==='city_hall'?receiveRepair(this.state,destCity,cargo,units-emergencyUnits):0;
    const repairLots=repairUnits>0?withdrawLots(this.state,acceptedLots,repairUnits):[];
    const repairIds=new Set(repairLots.map(l=>l.id));
    acceptedLots.unshift(...emergencyLots,...repairLots);
    let stationBonus = 1.0;
    if (
      this.hasPlayerTech('waystation_network') &&
      (originTile?.building === 'station' || destTile?.building === 'station')
    ) {
      stationBonus = SIM_CONFIG.WAYSTATION_PAYOUT_MULT;
    }

    // Apply delivery to destination city, or stage cargo at a relay station (payout only on city delivery)
    if (destCity || processor) {
      const legacyPayout = Math.round(emergencyUnits?((units-emergencyUnits)*urgencyBonus+emergencyUnits*INFANTRY.urgency)*(cargoDef.basePayPerUnit+dist*cargoDef.distancePayPerUnitPerHex)*SIM_CONFIG.DELIVERY_PAYOUT_SCALE*stationBonus:units*(cargoDef.basePayPerUnit+dist*cargoDef.distancePayPerUnitPerHex)*SIM_CONFIG.DELIVERY_PAYOUT_SCALE*urgencyBonus*stationBonus);
      const settlement=acceptedLots.map(l=>{
        const usefulDistance=Math.max(1,hexDistance(l.source??actualOrigin,vehicle.order!.destination));
        // Legacy scalar stock has unknown age. Retain neutral time multiplier,
        // use explicit legacy source fallback; history never claims a known age.
        const elapsed=l.transitAgeSeconds;
        const wallElapsed=l.pickedUpAt===null?null:Math.max(0,this.state.elapsedSeconds-l.pickedUpAt);
        const bonus=this.hasPlayerTech('waystation_network')&&(l.stationUsed||destTile?.building==='station')
          ? SIM_CONFIG.WAYSTATION_PAYOUT_MULT:1;
        const emergency=emergencyIds.has(l.id);
        const pay=cargoPayment(cargo,l.units,usefulDistance,elapsed??0,emergency?INFANTRY.urgency:urgencyBonus,bonus,elapsed===null);
        return {lotId:l.id,distance:usefulDistance,elapsed,wallElapsed,retention:pay.retention,stationBonus:bonus,payout:pay.payout,...(emergency?{purpose:'defence' as const}:repairIds.has(l.id)?{purpose:'repair' as const}:{})};
      });
      const payout=this.options.legacyPayout?legacyPayout:Math.round(settlement.reduce((sum,l)=>sum+l.payout,0));
      const credits=allocateDeliveryCredits(acceptedLots,settlement.map(l=>l.payout),payout,vehicle.id);
      this.state.cargoHistory.push({vehicleId:vehicle.id,destination:{...vehicle.order.destination},
        deliveredAt:this.state.elapsedSeconds,lots:acceptedLots.map(l=>({...l,stationUsed:l.stationUsed||destTile?.building==='station'})),units,payout,credits,
        settlement:this.options.legacyPayout?undefined:settlement});
      if(this.state.cargoHistory.length>SIM_CONFIG.MAX_CARGO_DELIVERY_HISTORY)this.state.cargoHistory.shift();
      this.state.playerMoney = preciseMoney(this.state.playerMoney+payout);
      for(const credit of credits){
        const carrier=this.state.vehicles.find(v=>v.id===credit.vehicleId)??this.state.retiredVehicles[credit.vehicleId];
        if(carrier)carrier.totalEarned=preciseMoney(carrier.totalEarned+credit.amount);
      }
      vehicle.tripsCompleted += 1;
      this.state.metrics.totalDeliveries += 1;
      this.state.metrics.totalUnitsDelivered[cargo] += units;
      this.state.metrics.totalRevenue = preciseMoney(this.state.metrics.totalRevenue+payout);

      if(processor){
        const inputs=destTile!.industryInputs??={};inputs[cargo]=(inputs[cargo]??0)+units;
      }
      if(destCity){
      destCity.totalDeliveriesReceived += units;
      // Prototype destination-only contribution; outline 03 value/split are provisional.
      const civWealthGain =
        (units / 100) * SIM_CONFIG.CITY_WEALTH_PER_100_CARGO * SIM_CONFIG.CITY_WEALTH_DELIVERY_MULT;
      destCity.wealth += civWealthGain;

      if (cargo === 'food') {
        destCity.foodDeliveredThisMonth += units;
      }
      if(cargo==='luxury')destCity.luxuryReceivedThisMonth=(destCity.luxuryReceivedThisMonth??0)+units;

      if (destCity.activeProject) {
        const needed = destCity.activeProject.quota[cargo] ?? 0;
        const already = destCity.activeProject.delivered[cargo] ?? 0;
        if (needed > already) {
          destCity.activeProject.delivered[cargo] = Math.min(needed, already + units-emergencyUnits-repairUnits);
        }
      }

      }
      vehicle.blockedReason=null;
      this.pushEvent(
        'delivery',
        `+$${payout.toFixed(0)} (${units} ${cargoDef.label})`,
        vehicle.order.destination,
        payout,
        { vehicleId: vehicle.id, cargo, units, credits }
      );
    } else if (destTile) {
      // Staged at a relay station stockpile (bounded by verified freeSpace); paid when delivered to a city
      const staged=this.stationLots(destTile,cargo);
      staged.push(...acceptedLots.map(l=>({...l,stationUsed:l.stationUsed||destTile.building==='station'})));sortLots(staged);
      destTile.stockpile[cargo] += units;
      recordWharfTransfer(this.state,destTile,"incoming",cargo,units);
      if (units === vehicle.cargoAmount) vehicle.tripsCompleted += 1;
      this.pushEvent(
        'info',
        `Staged ${units} ${cargoDef.label} at ${destTile.building}`,
        vehicle.order.destination,
        undefined,
        { vehicleId: vehicle.id, cargo, units }
      );
    }

    vehicle.cargoAmount -= units;
    if (vehicle.cargoAmount <= 0) {
      vehicle.cargoAmount = 0;
      vehicle.cargoKind = null;
      vehicle.cargoOrigin = null;
      return true;
    }
    return false;
  }

  private stepMonth(): void {
    rolloverWharfFlows(this.state);
    this.state.monthIndex += 1;
    for(const t of this.state.tiles.values())if(t.saplingMonths){
      if(t.building!=='none'||t.roadMask||t.water||this.isReservedByCityProject(t)){delete t.saplingMonths;continue;}
      if(--t.saplingMonths<=0){delete t.saplingMonths;t.terrain='forest';this.state.discoveryRevision++;}
    }
    this.state.year = Math.floor(this.state.monthIndex / SIM_CONFIG.MONTHS_PER_YEAR) + 1;
    this.state.monthOfYear = (this.state.monthIndex % SIM_CONFIG.MONTHS_PER_YEAR) + 1;
    if(this.state.conflict){generateCamps(this.state);if(stepCivicRepairs(this.state)){this.waterRouter.invalidate();this.repathBlockedVehicles();}}

    // 1. Resource tile production
    const farmMult = this.hasCivTech('granaries') ? SIM_CONFIG.GRANARIES_FARM_MULT : 1.0;
    const woodMult = this.hasCivTech('forestry') ? SIM_CONFIG.FORESTRY_WOOD_MULT : 1.0;
    const stoneMult = this.hasCivTech('masonry') ? SIM_CONFIG.MASONRY_STONE_MULT : 1.0;

    // Mail is generated from population later in the city phase. Other
    // registered freight uses the same stock cap and optional tech modifier.
    const productionMultipliers: Partial<Record<ResourceKind, number>> = {
      food: farmMult, wood: woodMult, stone: stoneMult,
    };
    for (const tile of this.state.tiles.values()) {
      if(isProcessor(tile)){processIndustry(tile);continue;}
      for (const cargo of BULK_CARGO_KINDS) {
        const rate = tile.productionRate[cargo];
        if (rate) tile.stockpile[cargo] = Math.min(
          SIM_CONFIG.MAX_TILE_STOCKPILE,
          tile.stockpile[cargo] + rate * (productionMultipliers[cargo] ?? 1)*(cargo==='food'&&tile.building==='farm'&&this.hasCivTech('irrigation')&&nearFreshwater(this.state.tiles,tile)?1.25:1)*(buildingIntegrity(tile)/100)
        );
      }
    }

    // 2. Vehicle monthly upkeep
    for (const v of [...this.state.vehicles].sort((a,b)=>Number(a.id.slice(2))-Number(b.id.slice(2)))) {
      this.chargeOperating(v,'upkeep',monthlyUpkeep(v.kind,this.state.playerTechsUnlocked));
    }

    // 3. City simulation
    const wealthMult = this.hasCivTech('metallurgy') ? SIM_CONFIG.METALLURGY_WEALTH_MULT : 1.0;
    const buildSpeedTechMult = this.hasCivTech('masonry')
      ? SIM_CONFIG.MASONRY_BUILD_SPEED_MULT
      : 1.0;
    const resilienceCap =
      SIM_CONFIG.DEFAULT_RESILIENCE_CAP +
      (this.hasCivTech('granaries') ? SIM_CONFIG.GRANARIES_RESILIENCE_BONUS : 0);

    let totalCivPop = 0;
    let totalWorkshops = 0;

    // Iterate over snapshot since a city may found a new city during the loop
    const existingCities = [...this.state.cities];
    for (const city of existingCities) {
      // Mail accumulates at the city hall for delivery to other cities
      const centerTile = this.getTile(city.center);
      if (centerTile?.building === 'city_hall' && centerTile.cityId === city.id) {
        const mailRate = city.population * SIM_CONFIG.MAIL_PER_POP;
        centerTile.productionRate.mail = mailRate;
        centerTile.stockpile.mail = Math.min(
          SIM_CONFIG.MAX_TILE_STOCKPILE,
          centerTile.stockpile.mail + mailRate
        );
      }

      const damagedHouses=this.state.conflict?city.tiles.reduce((n,p)=>{const t=this.getTile(p);return n+(t?.building==='house'?1-buildingIntegrity(t)/100:0);},0):0;
      const lostHousing=this.state.conflict?city.tiles.reduce((n,p)=>{const t=this.getTile(p);return n+(t?.building==='house'?(1-buildingIntegrity(t)/100)*((this.hasCivTech('urban_planning')?SIM_CONFIG.URBAN_PLANNING_HOUSE_CAPACITY:SIM_CONFIG.HOUSE_HOUSING_CAPACITY)+(t.houseLevel===2?12:0)):0);},0):0;
      const housing=Math.max(SIM_CONFIG.MIN_CITY_POPULATION,city.housingCapacity-lostHousing);
      city.foodResilienceCap = resilienceCap;
      city.foodLocalProduction =
        (SIM_CONFIG.FOOD_BASE_PRODUCTION +
          (city.houseCount-damagedHouses) * SIM_CONFIG.FOOD_PRODUCTION_PER_HOUSE) *
        (this.hasCivTech('granaries') ? SIM_CONFIG.GRANARIES_FARM_MULT : 1.0);
      city.foodDemand = city.population * SIM_CONFIG.FOOD_PER_POP;

      const totalFood = city.foodLocalProduction + city.foodDeliveredThisMonth;
      const surplus = totalFood - city.foodDemand;
      city.foodLastSurplus = surplus;

      const beforePopulation=city.population;
      if (surplus >= 0) {
        // Exact sufficiency is not a surplus: neither bank nor consume resilience.
        if (surplus > 0) {
          city.foodResilienceMonths = Math.min(
            city.foodResilienceCap,
            city.foodResilienceMonths + SIM_CONFIG.RESILIENCE_PER_SURPLUS_YEAR / SIM_CONFIG.MONTHS_PER_YEAR
          );
        }
        if (city.population < housing) {
          const growth =
            SIM_CONFIG.POP_GROWTH_BASE +
            Math.min(
              SIM_CONFIG.POP_GROWTH_SURPLUS_CAP,
              surplus * SIM_CONFIG.POP_GROWTH_PER_SURPLUS
            ) +
            (city.foodResilienceMonths >= SIM_CONFIG.RESILIENCE_GROWTH_THRESHOLD
              ? SIM_CONFIG.POP_GROWTH_RESILIENCE_BONUS
              : 0);
          city.population = Math.min(housing, city.population + growth);
        }
      } else {
        // Shortage consumes food resilience first before hurting population
        const severity = Math.min(1.0, Math.abs(surplus) / Math.max(SIM_CONFIG.MIN_SHORTAGE_DEMAND, city.foodDemand));
        city.foodResilienceMonths = Math.max(0, city.foodResilienceMonths - severity);
        if (city.foodResilienceMonths <= 0) {
          city.population = Math.max(
            SIM_CONFIG.MIN_CITY_POPULATION,
            city.population - SIM_CONFIG.POP_DECLINE_PER_MONTH
          );
        }
      }

      const delta=city.population-beforePopulation;
      if(delta>=0)this.state.populationLedger.births+=delta;
      else this.state.populationLedger.deaths-=delta;
      city.foodDeliveredThisMonth = 0;
      if(city.luxuryReceivedThisMonth){city.wealth+=Math.min(12,city.luxuryReceivedThisMonth)*.35;city.luxuryReceivedThisMonth=0;}

      // Population-driven city wealth
      city.wealth +=
        (city.population * SIM_CONFIG.WEALTH_PER_POP +
          city.workshopCount * SIM_CONFIG.WEALTH_PER_WORKSHOP) *
        wealthMult;

      // Independent city construction
      this.stepCityConstruction(city, buildSpeedTechMult);

      // Independent settlement founding
      this.stepSettlementFounding(city);
      if(!this.options.legacySettlement)this.dispatchAdventurers(city);

      totalCivPop += city.population;
      totalWorkshops += city.workshopCount;
    }

    // 4. Independent Civ Tech research
    if (!this.state.civActiveResearch && this.state.civTechsUnlocked.length>=5) {
      const target=eligibleNationalResearch(this.state)[0];
      this.state.civActiveResearch=target?target.id as CivTechId:null;
    }
    if (this.state.civActiveResearch) {
      this.state.civResearchPoints +=
        (totalCivPop * SIM_CONFIG.RESEARCH_PER_POP +
        totalWorkshops * SIM_CONFIG.RESEARCH_PER_WORKSHOP)*(this.hasCivTech('writing')?1.15:1);
      this.checkCivTechCompletion();
    }
  }

  private stepCityConstruction(city: City, techSpeedMult: number): void {
    if (!city.activeProject) {
      // Decide next project independently
      const needsHousing =
        city.population >= city.housingCapacity - SIM_CONFIG.HOUSING_SHORTAGE_MARGIN;
      if(needsHousing&&this.hasCivTech('permanent_housing')&&city.wealth>=70){
        const site=city.tiles.map(c=>this.getTile(c)).find(t=>t?.building==='house'&&t.cityId===city.id&&t.houseLevel!==2&&buildingIntegrity(t)===100&&!this.isReservedByCityProject(t));
        if(site){city.wealth-=70;city.activeProject={id:`proj-${this.nextProjectId++}`,kind:'house_upgrade',targetCoord:{q:site.q,r:site.r},totalMonths:8,progressMonths:0,quota:{planks:12,stone_blocks:8,...(this.hasCivTech('metalworking')?{tools:4}:{})},delivered:{}};return;}
      }
      // Pre-check a farm site so a city that can't place one still falls through
      // to public roads instead of stalling on an unbuildable farm.
      const farmSite =
        city.wealth >= SIM_CONFIG.FARM_PROJECT_WEALTH &&
        this.countFarmsNear(city.center) < this.maxFarmsFor(city)
          ? this.findFarmSite(city)
          : null;
      if(!needsHousing&&this.options.geography!=='legacy'&&this.tryPlanIndustry(city))return;
      if (needsHousing && city.wealth >= SIM_CONFIG.HOUSE_PROJECT_WEALTH) {
        const site = this.findCityExpansionSite(city);
        if (site) {
          city.wealth -= SIM_CONFIG.HOUSE_PROJECT_WEALTH;
          city.activeProject = {
            id: `proj-${this.nextProjectId++}`,
            kind: 'house',
            targetCoord: site,
            totalMonths: SIM_CONFIG.HOUSE_PROJECT_MONTHS,
            progressMonths: 0,
            quota: { wood: SIM_CONFIG.HOUSE_PROJECT_WOOD, ...(this.hasCivTech('timber_processing')?{planks:8}:{}) },
            delivered: { wood: 0 },
          };
        }
      } else if (
        city.houseCount >= SIM_CONFIG.WORKSHOP_MIN_HOUSES &&
        city.workshopCount < Math.floor(city.houseCount / SIM_CONFIG.HOUSES_PER_WORKSHOP) &&
        city.wealth >= SIM_CONFIG.WORKSHOP_PROJECT_WEALTH
      ) {
        const site = this.findCityExpansionSite(city);
        if (site) {
          city.wealth -= SIM_CONFIG.WORKSHOP_PROJECT_WEALTH;
          city.activeProject = {
            id: `proj-${this.nextProjectId++}`,
            kind: 'workshop',
            targetCoord: site,
            totalMonths: SIM_CONFIG.WORKSHOP_PROJECT_MONTHS,
            progressMonths: 0,
            quota: {
              wood: SIM_CONFIG.WORKSHOP_PROJECT_WOOD,
              stone: SIM_CONFIG.WORKSHOP_PROJECT_STONE,
              ...(this.hasCivTech('metalworking')?{tools:6}:{}),
            },
            delivered: { wood: 0, stone: 0 },
          };
        }
      } else if (farmSite) {
        // Found a new farm on open plains nearby — creates fresh haulage demand
        city.wealth -= SIM_CONFIG.FARM_PROJECT_WEALTH;
        city.activeProject = {
          id: `proj-${this.nextProjectId++}`,
          kind: 'farm',
          targetCoord: farmSite,
          totalMonths: SIM_CONFIG.FARM_PROJECT_MONTHS,
          progressMonths: 0,
          quota: { wood: SIM_CONFIG.FARM_PROJECT_WOOD },
          delivered: { wood: 0 },
        };
      } else {
        // Use the same time, city budget and optional wood quota as a farm.
        // Keep historical fixture geographies unchanged.
        const material = city.wealth >= SIM_CONFIG.FARM_PROJECT_WEALTH &&
          (this.options.geography === 'regional-v2' || this.options.geography === 'regional-v1')
          ? this.findMaterialProducerSite(city) : null;
        if (material) {
          city.wealth -= SIM_CONFIG.FARM_PROJECT_WEALTH;
          city.activeProject = {
            id: `proj-${this.nextProjectId++}`,
            kind: material.kind,
            targetCoord: material.coord,
            totalMonths: SIM_CONFIG.FARM_PROJECT_MONTHS,
            progressMonths: 0,
            quota: { wood: SIM_CONFIG.FARM_PROJECT_WOOD },
            delivered: { wood: 0 },
          };
          return;
        }
        if (city.wealth < SIM_CONFIG.PUBLIC_ROAD_MIN_WEALTH) return;
        if(this.hasCivTech('public_works')&&city.wealth>=50){
          const site=[...hexDisk(city.center,SIM_CONFIG.TERRITORY_RADIUS)].map(p=>this.getTile(p)).find(t=>t&&t.roadOwner==='public'&&t.roadMask&&t.roadSurface==='dirt'&&isRoadSurfaceAllowedOnTerrain(t.terrain,'cobble')&&!this.isForeignTerritory(t,city)&&!this.isReservedByCityProject(t)&&!(t.damageIds?.length));
          if(site){city.wealth-=50;city.activeProject={id:`proj-${this.nextProjectId++}`,kind:'public_cobble',targetCoord:{q:site.q,r:site.r},totalMonths:6,progressMonths:0,quota:{stone_blocks:10,stone:5},delivered:{}};return;}
        }
        const roadSite = this.findPublicRoadStep(city);
        if (roadSite) {
          city.wealth -= SIM_CONFIG.PUBLIC_ROAD_WEALTH_COST;
          city.activeProject = {
            id: `proj-${this.nextProjectId++}`,
            kind: 'public_road',
            targetCoord: roadSite.to,
            roadFromCoord: roadSite.from,
            totalMonths: SIM_CONFIG.PUBLIC_ROAD_MONTHS,
            progressMonths: 0,
            quota: { stone: SIM_CONFIG.PUBLIC_ROAD_STONE, ...(this.hasCivTech('stone_cutting')?{stone_blocks:6}:{}) },
            delivered: { stone: 0 },
          };
        }
      }
      return;
    }

    const proj = city.activeProject;
    if (proj.kind === 'public_road' && proj.roadFromCoord) {
      const fromTile = this.getTile(proj.roadFromCoord);
      const toTile = this.getTile(proj.targetCoord);
      const dir = directionBetween(proj.roadFromCoord, proj.targetCoord);
      if (
        fromTile &&
        toTile &&
        dir !== -1 &&
        hasEdge(fromTile.roadMask, dir) &&
        hasEdge(toTile.roadMask, oppositeDir(dir))
      ) {
        city.activeProject = null;
        return;
      }
    }
    let totalQuota = 0;
    let totalDelivered = 0;
    for (const key of Object.keys(proj.quota) as ResourceKind[]) {
      totalQuota += proj.quota[key] ?? 0;
      totalDelivered += proj.delivered[key] ?? 0;
    }
    const fulfillment = totalQuota > 0 ? Math.min(1, totalDelivered / totalQuota) : 0;
    // Delivering full quota doubles construction speed (e.g. 12 months -> 6 months)
    const monthlyProgress = (1 + fulfillment * SIM_CONFIG.PROJECT_MATERIAL_SPEED_BONUS) * techSpeedMult;
    proj.progressMonths += monthlyProgress;

    if (proj.progressMonths >= proj.totalMonths) {
      this.completeCityProject(city, proj);
      city.activeProject = null;
    }
  }

  private industrySiteValid(city:City,tile:HexTile,kind:IndustryKind,ignore?:string):boolean {
    const d=industryDefinition(kind)!;
    return tile.building==='none'&&!tile.cityId&&!tile.saplingMonths&&hexDistance(city.center,tile)<=SIM_CONFIG.TERRITORY_RADIUS+2&&
      !this.isForeignTerritory(tile,city)&&!this.isReservedByCityProject(tile,undefined,ignore)&&!campReserved(this.state,tile)&&
      tile.terrain!=='river'&&d.terrain.includes(tile.terrain)&&(!d.deposit||(d.deposit==='copper'?tile.deposit==='copper':!!tile.deposit&&tile.deposit!=='copper'))&&
      (!d.water||nearFreshwater(this.state.tiles,tile));
  }
  private tryPlanIndustry(city:City):boolean{
    for(const kind of INDUSTRY_KINDS){
      const d=industryDefinition(kind)!;
      if(!this.hasCivTech(d.tech)||city.wealth<d.cost||hexDiskCount(this.state.tiles,city.center,SIM_CONFIG.TERRITORY_RADIUS+2,kind)>0)continue;
      const site=[...hexDisk(city.center,SIM_CONFIG.TERRITORY_RADIUS+2)].map(p=>this.getTile(p)).find(t=>t&&this.industrySiteValid(city,t,kind));
      if(!site)continue;
      city.wealth-=d.cost;
      city.activeProject={id:`proj-${this.nextProjectId++}`,kind,targetCoord:{q:site.q,r:site.r},totalMonths:d.months,progressMonths:0,quota:{wood:8,stone:6},delivered:{}};
      return true;
    }
    return false;
  }
  private commissionIndustry(city:City,tile:HexTile,kind:IndustryKind):void {
    const d=industryDefinition(kind)!;
    tile.building=kind;tile.cityId=city.id;tile.productionRate={[d.output]:d.rate};
    tile.industryInputs={};city.tiles.push({q:tile.q,r:tile.r});
    this.connectTileToCityRoad(city,tile);
    this.pushEvent('construction',`${city.name} established ${kind.replaceAll('_',' ')}`,tile,undefined,undefined,city);
  }

  private completeCityProject(city: City, proj: ConstructionProject): void {
    const tile = this.getTile(proj.targetCoord);
    if (!tile) return;
    if (this.isForeignTerritory(proj.targetCoord, city)) {
      this.pushEvent('info', `${city.name} stopped construction: site is now in foreign territory`, proj.targetCoord, undefined, undefined, city);
      return;
    }

    if(proj.kind==='house_upgrade'){
      if(tile.building==='house'&&tile.cityId===city.id&&tile.houseLevel!==2&&buildingIntegrity(tile)===100){
        tile.houseLevel=2;city.housingCapacity+=12;
        this.pushEvent('construction',`${city.name} improved a house (+12 housing)`,tile,undefined,undefined,city);
      }
    }else if(proj.kind==='public_cobble'){
      if(tile.roadOwner==='public'&&tile.roadMask&&tile.roadSurface==='dirt'&&isRoadSurfaceAllowedOnTerrain(tile.terrain,'cobble')&&!(tile.damageIds?.length)){
        tile.roadSurface='cobble';this.repathBlockedVehicles();
        this.pushEvent('construction',`${city.name} upgraded a public street`,tile,undefined,undefined,city);
      }
    }else if(industryDefinition(proj.kind)){
      const kind=proj.kind as IndustryKind;
      if(this.industrySiteValid(city,tile,kind,proj.id))this.commissionIndustry(city,tile,kind);
    } else if (proj.kind === 'house') {
      if (tile.building === 'none') {
        tile.building = 'house';
        tile.cityId = city.id;
        city.tiles.push({ ...proj.targetCoord });
        city.houseCount += 1;
        city.housingCapacity += this.hasCivTech('urban_planning')
          ? SIM_CONFIG.URBAN_PLANNING_HOUSE_CAPACITY
          : SIM_CONFIG.HOUSE_HOUSING_CAPACITY;
        this.connectTileToCityRoad(city, proj.targetCoord);
        this.pushEvent('construction', `${city.name} built a new house`, proj.targetCoord, undefined, undefined, city);
      }
    } else if (proj.kind === 'workshop') {
      if (tile.building === 'none') {
        tile.building = 'workshop';
        tile.cityId = city.id;
        city.tiles.push({ ...proj.targetCoord });
        city.workshopCount += 1;
        this.connectTileToCityRoad(city, proj.targetCoord);
        this.pushEvent('construction', `${city.name} built a workshop`, proj.targetCoord, undefined, undefined, city);
      }
    } else if (proj.kind === 'farm') {
      if (tile.building === 'none') {
        tile.building = 'farm';
        tile.productionRate = { food: SIM_CONFIG.FARM_PRODUCTION_RATE };
        tile.stockpile.food = SIM_CONFIG.FARM_INITIAL_STOCK;
        this.pushEvent('construction', `New farm established near ${city.name}`, proj.targetCoord, undefined, undefined, city);
      }
    } else if (proj.kind === 'lumber_camp' || proj.kind === 'quarry') {
      if (tile.building === 'none' && tile.cityId === null &&
          this.materialTerrainMatches(tile, proj.kind) && !campReserved(this.state, tile)) {
        const wood = proj.kind === 'lumber_camp';
        tile.building = proj.kind;
        tile.productionRate = wood ? { wood: SIM_CONFIG.LUMBER_PRODUCTION_RATE } : { stone: SIM_CONFIG.QUARRY_PRODUCTION_RATE };
        tile.stockpile[wood ? 'wood' : 'stone'] = wood ? SIM_CONFIG.LUMBER_INITIAL_STOCK : SIM_CONFIG.QUARRY_INITIAL_STOCK;
        this.pushEvent('construction', `New ${wood ? 'lumber camp' : 'quarry'} established near ${city.name}`, proj.targetCoord, undefined, undefined, city);
      }
    } else if (proj.kind === 'public_road' && proj.roadFromCoord) {
      if (!this.connectHexes(proj.roadFromCoord, proj.targetCoord, true).ok) return;
      this.pushEvent('construction', `${city.name} extended public road`, proj.targetCoord, undefined, undefined, city);
    }
  }

  private connectTileToCityRoad(city: City, target: HexCoord): void {
    for (const n of hexNeighbors(target)) {
      const nt = this.getTile(n);
      if (nt && nt.cityId === city.id) {
        this.connectHexes(n, target, true);
        return;
      }
    }
  }

  /** True when `coord` lies inside a *different* city's area of control. */
  private isForeignTerritory(coord: HexCoord, city: City): boolean {
    return this.state.cities.some(
      (c) => c.id !== city.id && hexDistance(coord, c.center) <= SIM_CONFIG.TERRITORY_RADIUS
    );
  }

  /** The city whose area of control contains `coord`, if any (nearest centre wins). */
  public territoryOwnerAt(coord: HexCoord): City | null {
    let owner: City | null = null;
    let best = Infinity;
    for (const c of this.state.cities) {
      const d = hexDistance(coord, c.center);
      if (d <= SIM_CONFIG.TERRITORY_RADIUS && d < best) {
        best = d;
        owner = c;
      }
    }
    return owner;
  }

  private isReservedByCityProject(coord: HexCoord, ignoreExpedition?:string, ignoreProject?:string): boolean {
    const reserved=this.state.settlementReservations[hexKey(coord)];
    return campReserved(this.state,coord)|| (!!reserved&&reserved!==ignoreExpedition)||this.state.cities.some(
      (c) =>
        c.activeProject &&
        c.activeProject.kind !== 'public_road' && c.activeProject.id!==ignoreProject &&
        hexEquals(c.activeProject.targetCoord, coord)
    );
  }

  private maxFarmsFor(city: City): number {
    return 1 + Math.floor(city.population / SIM_CONFIG.POP_PER_EXTRA_FARM);
  }

  private countFarmsNear(center: HexCoord): number {
    let n = 0;
    for(const coord of hexDisk(center,SIM_CONFIG.FARM_SITE_MAX_DIST)){
      if(this.getTile(coord)?.building==='farm')n++;
    }
    return n;
  }

  private findFarmSite(city: City): HexCoord | null {
    let best: HexCoord | null = null;
    let bestDist = Infinity;
    for(const coord of hexDisk(city.center,SIM_CONFIG.FARM_SITE_MAX_DIST)){
      const tile=this.getTile(coord);
      if(!tile||tile.terrain!=='plains'||tile.building!=='none'||tile.cityId!==null)continue;
      const d = hexDistance(coord, city.center);
      if (d > SIM_CONFIG.FARM_SITE_MAX_DIST || d >= bestDist) continue;
      if (this.isForeignTerritory(coord, city) || this.isReservedByCityProject(coord)) continue;
      bestDist = d;
      best = coord;
    }
    return best;
  }

  private materialTerrainMatches(tile: HexTile, kind: 'lumber_camp' | 'quarry'): boolean {
    return (!tile.water || tile.water.kind === 'shore') &&
      (kind === 'lumber_camp' ? tile.terrain === 'forest' : tile.terrain === 'hills' || tile.terrain === 'mountain');
  }

  private findMaterialProducerSite(city: City): { kind: 'lumber_camp' | 'quarry'; coord: HexCoord } | null {
    const radius = SIM_CONFIG.FARM_SITE_MAX_DIST;
    // A bounded local search over explored, traversable terrain prevents cities
    // treating a producer across the sea or an inaccessible cliff as local.
    const routes = expeditionRoutes(this.state.tiles, city.center,
      c => hexDistance(c, city.center) <= radius && this.isDiscovered(c));
    const sites = [...routes.keys()].map(k => this.state.tiles.get(k)!);
    const target = 1 + Math.floor(city.population / SIM_CONFIG.POP_PER_EXTRA_MATERIAL_PRODUCER);
    for (const kind of ['lumber_camp', 'quarry'] as const) {
      if (sites.filter(t => t.building === kind && !this.isForeignTerritory(t, city)).length >= target) continue;
      const site = sites.find(t => t.building === 'none' && t.cityId === null &&
        this.materialTerrainMatches(t, kind) &&
        !this.isForeignTerritory(t, city) && !this.isReservedByCityProject(t));
      if (site) return {kind, coord: {q: site.q, r: site.r}};
    }
    return null;
  }

  private findCityExpansionSite(city: City): HexCoord | null {
    const candidates: HexCoord[] = [];
    const seen = new Set<string>();
    for (const ct of city.tiles) {
      for (const n of hexNeighbors(ct)) {
        const k = hexKey(n);
        if (seen.has(k)) continue;
        seen.add(k);
        const tile = this.getTile(n);
        if (
          tile &&
          tile.building === 'none' &&
          tile.cityId === null &&
          TERRAIN_DEFS[tile.terrain].buildableForCity &&
          hexDistance(n, city.center) <= SIM_CONFIG.CITY_EXPANSION_RADIUS &&
          !this.isForeignTerritory(n, city) &&
          !this.isReservedByCityProject(n)
        ) {
          candidates.push(n);
        }
      }
    }
    if (candidates.length === 0) return null;
    candidates.sort(
      (a, b) => hexDistance(a, city.center) - hexDistance(b, city.center)
    );
    return candidates[0];
  }

  private findPublicRoadStep(city: City): { from: HexCoord; to: HexCoord } | null {
    // Extend a public road one tile outward from city edge if not yet extended
    for (const ct of city.tiles) {
      const t = this.getTile(ct);
      if (!t || t.roadMask === 0) continue;
      for (const n of hexNeighbors(ct)) {
        const nt = this.getTile(n);
        if (
          nt &&
          nt.cityId === null &&
          nt.roadMask === 0 &&
          (nt.terrain === 'plains' || nt.terrain === 'forest') &&
          !this.isForeignTerritory(n, city) && this.checkCompleteRoadSegment(ct,n).ok
        ) {
          return { from: ct, to: n };
        }
      }
    }
    return null;
  }

  private expeditionEvent(g:Expedition,action:ExpeditionEvent['action'],details:Partial<ExpeditionEvent>={}):void {
    this.state.expeditionEvents.push({time:this.state.elapsedSeconds,month:this.state.monthIndex,id:g.id,kind:g.kind,action,
      pos:{...g.pos},people:g.people,endurance:g.endurance,homeId:g.homeId,target:g.target&&{...g.target},...details});
  }

  private newExpedition(city:City,kind:Expedition['kind']):Expedition {
    return {id:'exp-'+this.nextExpeditionId++,kind,homeId:city.id,people:kind==='adventurer'?SIM_CONFIG.ADVENTURER_PEOPLE:SIM_CONFIG.SETTLER_PEOPLE,
      pos:{...city.center},progress:0,entry:-1,status:'outbound',resume:'outbound',path:[],endurance:kind==='adventurer'?SIM_CONFIG.ADVENTURER_ENDURANCE:0,
      endured:0,edgeCost:0,retryAt:0};
  }

  private dispatchAdventurers(city:City):void {
    const C=SIM_CONFIG;
    if(city.population-C.ADVENTURER_PEOPLE<C.ADVENTURER_MIN_REMAINING||city.wealth<C.ADVENTURER_MIN_WEALTH||
      city.foodResilienceMonths<C.ADVENTURER_MIN_RESILIENCE||city.foodLastSurplus+C.ADVENTURER_PEOPLE*C.FOOD_PER_POP<0||
      this.state.expeditions.filter(g=>g.homeId===city.id&&g.kind==='adventurer'&&!g.playerOwned).length>=C.MAX_ADVENTURERS_PER_CITY||
      this.state.monthIndex-(this.lastAdventureMonth[city.id]??-C.ADVENTURER_COOLDOWN_MONTHS)<C.ADVENTURER_COOLDOWN_MONTHS)return;
    if(this.options.discovery==='all'||Object.keys(this.state.discovered).length===this.state.tiles.size)return;
    const g=this.newExpedition(city,'adventurer');
    const trail=chooseFrontier(this.state.tiles,g,city.center,this.isDiscovered);
    // Failed attempts are also throttled; do not search every month with no reachable frontier.
    this.lastAdventureMonth[city.id]=this.state.monthIndex;
    if(!trail)return;
    g.path=trail.path.slice(1);g.target=trail.path.at(-1);
    city.population-=g.people;this.state.expeditions.push(g);this.expeditionEvent(g,'depart');
  }

  private validSettlementSite(site:HexCoord,ignore?:string):boolean {
    const tile=this.getTile(site);
    if(!tile||!this.isDiscovered(site)||tile.terrain!=='plains'||!expeditionRestTile(tile)||
      tile.building!=='none'||tile.cityId!==null||this.isReservedByCityProject(site,ignore))return false;
    // Eligibility must use observed freshwater, not hidden geography.
    if(!hexNeighbors(site).concat([site]).some(n=>hexNeighbors(n).concat([n]).some(p=>{
      const t=this.getKnownTile(p);return t?.water?.freshwater&&t.water.kind!=='shore'&&hexDistance(site,p)<=2;
    })))return false;
    const min=Math.min(...this.state.cities.map(c=>hexDistance(site,c.center)));
    if(min<=SIM_CONFIG.TERRITORY_RADIUS||min<SIM_CONFIG.SETTLEMENT_MIN_SPACING||min>SIM_CONFIG.SETTLEMENT_MAX_SPACING)return false;
    for(const [key,id] of Object.entries(this.state.settlementReservations)){
      if(id!==ignore&&hexDistance(site,this.state.tiles.get(key)!)<SIM_CONFIG.SETTLEMENT_MIN_SPACING)return false;
    }
    return true;
  }

  /** Successful physical foundings in the current rolling 12-month window.
   * Read new events only between month transitions, including while migrated
   * old over-quota parties wait at their destination. */
  private recentSettlementFoundings():number{
    const events=this.state.expeditionEvents,month=this.state.monthIndex;
    const window=this.settlementWindow;
    const cutoff=month-SIM_CONFIG.SETTLEMENT_WINDOW_MONTHS+1;
    if(window.month!==month||window.cursor>events.length){
      window.month=month;window.count=0;window.cursor=events.length;
      for(let i=events.length-1;i>=0&&events[i].month>=cutoff;i--)
        if(events[i].kind==='settler'&&events[i].action==='found')window.count++;
    }else{
      for(;window.cursor<events.length;window.cursor++){
        const e=events[window.cursor];
        if(e.month>=cutoff&&e.kind==='settler'&&e.action==='found')window.count++;
      }
    }
    return window.count;
  }

  /** Public national policy summary, no unobserved sites or actor positions. */
  public settlementStatus(){
    const pending=Object.keys(this.state.settlementReservations).length;
    return {recentFoundings:this.recentSettlementFoundings(),pending,limit:SIM_CONFIG.SETTLEMENT_WINDOW_LIMIT,
      windowMonths:SIM_CONFIG.SETTLEMENT_WINDOW_MONTHS,...settlementRequirements(this.state.cities.length,pending)};
  }

  private stepSettlementFounding(city: City): void {
    const C=SIM_CONFIG;
    const limit=this.options.legacySettlement?C.LEGACY_MAX_CITIES:cityLimitForRadius(this.state.radius);
    const pending=Object.keys(this.state.settlementReservations).length;
    if (this.state.cities.length+pending >= limit) return;
    const requirements=this.options.legacySettlement?{minimumPopulation:C.FOUNDING_MIN_POP,minimumWealth:C.FOUNDING_MIN_WEALTH,wealthCost:C.SETTLING_WEALTH_COST}:
      settlementRequirements(this.state.cities.length,pending);
    if(!this.options.legacySettlement&&this.recentSettlementFoundings()+pending>=C.SETTLEMENT_WINDOW_LIMIT)return;
    if (city.population < requirements.minimumPopulation || city.wealth < requirements.minimumWealth) return;
    const rate = this.hasCivTech('urban_planning') ? C.URBAN_PLANNING_SETTLER_RATE : C.SETTLER_PROGRESS_RATE;
    city.settlerProgress=Math.min(C.SETTLER_PROGRESS_GOAL,city.settlerProgress+rate);
    if(city.settlerProgress<C.SETTLER_PROGRESS_GOAL)return;
    if(this.options.legacySettlement){
      const site=this.findNewSettlementSite();if(!site)return;
      city.settlerProgress=0;city.wealth-=C.SETTLING_WEALTH_COST;
      this.state.populationLedger.legacyCreated+=C.NEW_CITY_POPULATION;
      this.foundCity(site,C.NEW_CITY_POPULATION,true);return;
    }
    if(city.population-C.SETTLER_PEOPLE<C.SETTLER_MIN_REMAINING||
      (city.foodLastSurplus+C.SETTLER_PEOPLE*C.FOOD_PER_POP<0&&city.foodResilienceMonths<C.SETTLER_MIN_RESILIENCE)||
      this.state.expeditions.some(g=>g.homeId===city.id&&g.kind==='settler'))return;
    // Reject enclosed/interior donors before a potentially whole-known-map
    // route search. Sites must be local and no other city may be nearer.
    const candidates=[...hexDisk(city.center,C.SETTLEMENT_MAX_SPACING)]
      .filter(t=>localSettlementFrontier(city,t,this.state.cities)&&this.validSettlementSite(t))
      .sort((a,b)=>a.q-b.q||a.r-b.r);
    if(!candidates.length)return;
    const routes=expeditionRoutes(this.state.tiles,city.center,this.isDiscovered);
    let best:HexCoord|undefined,score=-Infinity;
    for(const t of candidates){
      if(!routes.has(hexKey(t)))continue;
      let value=0;
      for(const coord of hexDisk(t,C.SITE_SCORE_RADIUS)){
        const other=this.getTile(coord);
        if(!other||!this.isDiscovered(other))continue;
        const d=hexDistance(t,other);
        if(['farm','lumber_camp','quarry'].includes(other.building))value+=C.SITE_INDUSTRY_SCORE-d*C.SITE_INDUSTRY_DIST_PENALTY;
        if(other.water?.freshwater&&other.water.kind!=='shore'&&d<=C.SITE_RIVER_MAX_DIST)value+=C.SITE_RIVER_SCORE;
        if(other.terrain==='plains'&&d===1)value+=C.SITE_PLAINS_SCORE;
      }
      value-=routes.get(hexKey(t))!.cost*.5;
      if(value>score){score=value;best={q:t.q,r:t.r};}
    }
    if(!best)return;
    const g=this.newExpedition(city,'settler');g.target=best;g.path=routes.get(hexKey(best))!.path.slice(1);
    this.state.settlementReservations[hexKey(best)]=g.id;
    g.settlementWealthCost=requirements.wealthCost;
    city.settlerProgress=0;city.wealth-=requirements.wealthCost;this.state.populationLedger.settlementCharges+=requirements.wealthCost;
    city.population-=g.people;this.state.expeditions.push(g);this.expeditionEvent(g,'depart');
  }

  private returnExpedition(g:Expedition):void {
    if(g.kind==='settler'&&g.target&&this.state.settlementReservations[hexKey(g.target)]===g.id){
      delete this.state.settlementReservations[hexKey(g.target)];this.expeditionEvent(g,'cancel');
    }
    g.target=undefined;g.path=[];g.status='returning';g.resume='returning';
    this.expeditionEvent(g,'returning');
  }

  private strand(g:Expedition):void {
    if(g.status!=='stranded'){g.resume=g.status;g.status='stranded';this.expeditionEvent(g,'stranded');}
    g.retryAt=this.state.elapsedSeconds+SIM_CONFIG.EXPEDITION_RETRY_SECONDS;
  }

  private stepExpeditions(dt:number):void {
    const C=SIM_CONFIG,tiles=this.state.tiles;
    for(const g of [...this.state.expeditions]){
      const home=this.getCityById(g.homeId);if(!home){this.strand(g);continue;}
      if(g.kind==='settler'&&g.target&&!this.validSettlementSite(g.target,g.id))this.returnExpedition(g);
      if(g.status==='stranded'){
        if(this.state.elapsedSeconds<g.retryAt)continue;
        if(g.nextPos&&!Number.isFinite(expeditionEdge(tiles,g.pos,g.nextPos,this.isDiscovered))){g.retryAt=this.state.elapsedSeconds+C.EXPEDITION_RETRY_SECONDS;continue;}
        if(!g.nextPos&&g.resume==='returning'){
          const route=expeditionRoutes(tiles,g.pos,this.isDiscovered,g.entry).get(hexKey(home.center));
          if(!route||(g.kind==='adventurer'&&route.cost>g.endurance+1e-8)){g.retryAt=this.state.elapsedSeconds+C.EXPEDITION_RETRY_SECONDS;continue;}
        }
        g.status=g.resume;this.expeditionEvent(g,'recovered');
      }
      if(g.nextPos){
        const cost=expeditionEdge(tiles,g.pos,g.nextPos,this.isDiscovered);
        if(!Number.isFinite(cost)){if(g.kind==='settler'&&g.target)this.returnExpedition(g);this.strand(g);continue;}
        const advance=Math.min(1-g.progress,dt*C.EXPEDITION_SPEED);
        const debit=advance*g.edgeCost;
        if(g.kind==='adventurer'&&debit>g.endurance+1e-8){this.strand(g);continue;}
        g.progress+=advance;g.endured+=debit;
        if(g.kind==='adventurer')g.endurance=Math.max(0,g.endurance-debit);
        if(g.progress<1-1e-9)continue;
        g.entry=directionBetween(g.nextPos,g.pos);g.pos=g.nextPos;g.nextPos=undefined;g.progress=0;
        const revealed=this.revealFromObservation(g.pos,1);
        if(revealed.length)this.expeditionEvent(g,'observe',{revealed});
      }
      if(g.status==='returning'&&hexEquals(g.pos,home.center)){
        home.population+=g.people;
        if(g.kind==='settler'){const paid=g.settlementWealthCost??C.SETTLING_WEALTH_COST;home.wealth+=paid;this.state.populationLedger.settlementRefunds+=paid;}
        this.expeditionEvent(g,'return');this.state.expeditions=this.state.expeditions.filter(x=>x!==g);continue;
      }
      if(g.status==='outbound'&&g.kind==='settler'&&g.target&&hexEquals(g.pos,g.target)){
        if(this.state.cities.length<cityLimitForRadius(this.state.radius)&&this.validSettlementSite(g.target,g.id)&&this.state.settlementReservations[hexKey(g.target)]===g.id){
          // Old saves can already have more than two parties in flight.
          // Keep their residents, charge and reserved site; wait until a
          // real rolling-year founding slot opens rather than teleport/refund.
          if(this.recentSettlementFoundings()>=C.SETTLEMENT_WINDOW_LIMIT)continue;
          delete this.state.settlementReservations[hexKey(g.target)];
          const revealed=this.foundCity(g.target,g.people,false);this.expeditionEvent(g,'found',{revealed});
          this.state.expeditions=this.state.expeditions.filter(x=>x!==g);continue;
        }
        this.returnExpedition(g);
      }
      // Recompute only at tile boundaries, and use physical entry port on passes.
      if(g.status==='outbound'&&g.kind==='adventurer'&&!g.path.length){
        const trail=g.playerOwned?undefined:chooseFrontier(tiles,g,home.center,this.isDiscovered);
        if(trail){g.path=trail.path.slice(1);g.target=trail.path.at(-1);}
        else this.returnExpedition(g);
      }
      if(g.status==='outbound'&&g.kind==='settler'&&g.target){
        const path=expeditionRoutes(tiles,g.pos,this.isDiscovered,g.entry).get(hexKey(g.target));
        if(path)g.path=path.path.slice(1);else this.returnExpedition(g);
      }
      if(g.status==='returning'){
        const route=expeditionRoutes(tiles,g.pos,this.isDiscovered,g.entry).get(hexKey(home.center));
        if(!route||(g.kind==='adventurer'&&route.cost>g.endurance+1e-8)){this.strand(g);continue;}
        g.path=route.path.slice(1);
      }
      const next=g.path[0];
      if(!next){this.strand(g);continue;}
      const cost=expeditionEdge(tiles,g.pos,next,this.isDiscovered),entry=directionBetween(next,g.pos);
      const turn=expeditionTurn(this.getTile(g.pos)!,g.entry,directionBetween(g.pos,next));
      if(!Number.isFinite(cost)||!turn){if(g.status==='outbound'){this.returnExpedition(g);continue;}this.strand(g);continue;}
      let reserve:number|undefined;
      if(g.kind==='adventurer'){
        reserve=expeditionRoutes(tiles,next,this.isDiscovered,entry).get(hexKey(home.center))?.cost??Infinity;
        if(cost+reserve>g.endurance+1e-8){
          if(g.status==='outbound'){this.returnExpedition(g);continue;}this.strand(g);continue;
        }
      }
      g.path.shift();g.nextPos={...next};g.edgeCost=cost;g.progress=0;
      this.expeditionEvent(g,'advance',{reserve,cost,next:{...next}});
    }
  }

  private foundCity(site:HexCoord,population:number,legacy:boolean):string[] {
    const newIndex = this.state.cities.length;
    const newId = `city-${newIndex + 1}`;
    const newName = CITY_NAMES[newIndex % CITY_NAMES.length];

    const centerTile = this.getTile(site)!;
    centerTile.building = 'city_hall';
    centerTile.cityId = newId;
    centerTile.stockpile.mail = SIM_CONFIG.NEW_CITY_STARTER_MAIL;
    centerTile.productionRate.mail = population * SIM_CONFIG.MAIL_PER_POP;
    if (centerTile.roadSurface === 'none') {
      centerTile.roadSurface = 'dirt';
    }
    if (centerTile.roadOwner === 'none') {
      centerTile.roadOwner = 'public';
    }

    const newTiles: HexCoord[] = [site];
    let houseCount = 0;

    // Place 1 starter house beside the new settlement center
    for (const n of hexNeighbors(site)) {
      const nt = this.getTile(n);
      if (
        nt &&
        (legacy || (this.isDiscovered(n)&&expeditionRestTile(nt)&&Number.isFinite(expeditionEdge(this.state.tiles,site,n,this.isDiscovered)))) &&
        nt.building === 'none' &&
        nt.cityId === null &&
        TERRAIN_DEFS[nt.terrain].buildableForCity &&
        !this.state.cities.some(c => hexDistance(n, c.center) <= SIM_CONFIG.TERRITORY_RADIUS) &&
        !this.isReservedByCityProject(n)
      ) {
        nt.building = 'house';
        nt.cityId = newId;
        this.connectHexes(site, n, true);
        newTiles.push(n);
        houseCount = 1;
        break;
      }
    }

    const newCity: City = {
      id: newId,
      name: newName,
      center: site,
      tiles: newTiles,
      population,
      housingCapacity:
        SIM_CONFIG.CITY_HALL_HOUSING +
        houseCount *
          (this.hasCivTech('urban_planning')
            ? SIM_CONFIG.URBAN_PLANNING_HOUSE_CAPACITY
            : SIM_CONFIG.HOUSE_HOUSING_CAPACITY),
      houseCount,
      workshopCount: 0,
      wealth: SIM_CONFIG.NEW_CITY_WEALTH,
      foodLocalProduction: legacy?SIM_CONFIG.NEW_CITY_FOOD_PRODUCTION:(SIM_CONFIG.FOOD_BASE_PRODUCTION+houseCount*SIM_CONFIG.FOOD_PRODUCTION_PER_HOUSE)*(this.hasCivTech('granaries')?SIM_CONFIG.GRANARIES_FARM_MULT:1),
      foodDemand: legacy?SIM_CONFIG.NEW_CITY_FOOD_DEMAND:population*SIM_CONFIG.FOOD_PER_POP,
      foodDeliveredThisMonth: 0,
      foodLastSurplus: legacy?SIM_CONFIG.NEW_CITY_SURPLUS:(SIM_CONFIG.FOOD_BASE_PRODUCTION+houseCount*SIM_CONFIG.FOOD_PRODUCTION_PER_HOUSE)*(this.hasCivTech('granaries')?SIM_CONFIG.GRANARIES_FARM_MULT:1)-population*SIM_CONFIG.FOOD_PER_POP,
      foodResilienceMonths: SIM_CONFIG.NEW_CITY_RESILIENCE,
      foodResilienceCap:
        SIM_CONFIG.DEFAULT_RESILIENCE_CAP +
        (this.hasCivTech('granaries') ? SIM_CONFIG.GRANARIES_RESILIENCE_BONUS : 0),
      activeProject: null,
      foundedYear: this.state.year,
      totalDeliveriesReceived: 0,
      settlerProgress: 0,
    };

    this.state.cities.push(newCity);
    // Settlement observation occurs once, only after the actual town exists.
    // Keep the historical comparison fixture unchanged.
    const revealed=legacy?[]:this.revealFromObservation(site,SIM_CONFIG.SETTLEMENT_DISCOVERY_RADIUS);
    this.pushEvent('settlement', `New settlement founded: ${newName}!`, site);
    return revealed;
  }

  private findNewSettlementSite(): HexCoord | null {
    let best: HexCoord | null = null;
    let bestScore = -Infinity;

    for (const tile of this.state.tiles.values()) {
      if (tile.terrain !== 'plains' || tile.building !== 'none' || tile.cityId !== null) {
        continue;
      }
      const coord = { q: tile.q, r: tile.r };
      if (this.isReservedByCityProject(coord)) continue;
      if(this.options.geography!=='legacy' && this.state.radius>=3 && !nearFreshwater(this.state.tiles,coord))continue;

      // Keep comfortable spacing from existing cities
      let minDist = Infinity;
      for (const c of this.state.cities) {
        const d = hexDistance(coord, c.center);
        if (d < minDist) minDist = d;
      }
      // New settlements must found outside every existing city's territory and within spacing bounds
      if (
        minDist <= SIM_CONFIG.TERRITORY_RADIUS ||
        minDist < SIM_CONFIG.SETTLEMENT_MIN_SPACING ||
        minDist > SIM_CONFIG.SETTLEMENT_MAX_SPACING
      ) {
        continue;
      }

      // Score by nearby fertile/resource tiles & river proximity
      let score = 0;
      for (const other of this.state.tiles.values()) {
        const d = hexDistance(coord, other);
        if (d > SIM_CONFIG.SITE_SCORE_RADIUS) continue;
        if (other.building === 'farm' || other.building === 'lumber_camp' || other.building === 'quarry') {
          score += SIM_CONFIG.SITE_INDUSTRY_SCORE - d * SIM_CONFIG.SITE_INDUSTRY_DIST_PENALTY;
        }
        if (other.terrain === 'river' && d <= SIM_CONFIG.SITE_RIVER_MAX_DIST) {
          score += SIM_CONFIG.SITE_RIVER_SCORE;
        }
        if (other.terrain === 'plains' && d === 1) score += SIM_CONFIG.SITE_PLAINS_SCORE;
      }

      if (score > bestScore) {
        bestScore = score;
        best = coord;
      }
    }

    return best;
  }

  private checkCivTechCompletion(): void {
    const activeId = this.state.civActiveResearch;
    if (!activeId) return;
    const def = getTechDef(activeId);
    if (!def) return;

    if (this.state.civResearchPoints >= def.cost) {
      this.state.civResearchPoints -= def.cost;
      this.state.civTechsUnlocked.push(activeId);
      if (def.effect === 'urban_planning') {
        for (const c of this.state.cities) {
          c.housingCapacity += c.houseCount * SIM_CONFIG.URBAN_PLANNING_CAPACITY_BONUS;
        }
      }
      this.pushEvent('tech', `Civilisation discovered ${def.name}`);

      // Pick next eligible civ tech
      const next = eligibleNationalResearch(this.state)[0];
      this.state.civActiveResearch = next ? (next.id as CivTechId) : null;
    }
  }

  public getProsperityScore(knownOnly=false): number {
    const cities=knownOnly?this.knownCities:this.state.cities;
    const totalPop = cities.reduce((sum, c) => sum + c.population, 0);
    const totalWealth = cities.reduce((sum, c) => sum + c.wealth, 0);
    const avgResilience =
      cities.reduce((sum, c) => sum + c.foodResilienceMonths, 0) /
      Math.max(1, cities.length);
    return Math.round(
      totalPop * SIM_CONFIG.PROSPERITY_PER_POP +
        totalWealth * SIM_CONFIG.PROSPERITY_PER_WEALTH +
        cities.length * SIM_CONFIG.PROSPERITY_PER_CITY +
        avgResilience * SIM_CONFIG.PROSPERITY_PER_RESILIENCE +
        this.state.civTechsUnlocked.length * SIM_CONFIG.PROSPERITY_PER_CIV_TECH
    );
  }

  private pushEvent(
    kind: SimEvent['kind'],
    text: string,
    coord?: HexCoord,
    amount?: number,
    transport?: SimEvent['transport'],
    sourceCity?: City
  ): void {
    this.state.recentEvents.push({
      id: this.nextEventId++,
      timeSeconds: this.state.elapsedSeconds,
      kind,
      coord: coord ? { ...coord } : undefined,
      text,
      amount,
      ...(transport ? { transport } : {}),
      ...((coord&&!this.isDiscovered(coord))||(sourceCity&&!this.isDiscovered(sourceCity.center))?{hiddenAtEmission:true}:{}),
    });
    if (this.state.recentEvents.length > SIM_CONFIG.MAX_RECENT_EVENTS) {
      this.state.recentEvents.shift();
    }
  }
}
