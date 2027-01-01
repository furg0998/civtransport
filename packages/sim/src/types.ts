import type { GameMode, ConflictState } from './conflict.js';
import type { HexCoord } from './hex.js';
import type { ResourceKind } from './cargoCatalog.js';
export type { ResourceKind } from './cargoCatalog.js';

export type TerrainType = 'plains' | 'forest' | 'hills' | 'mountain' | 'marsh' | 'river';

export type RoadSurface = 'none' | 'trail' | 'dirt' | 'cobble' | 'bridge';

export type BuildableRoadSurface = 'trail' | 'dirt' | 'cobble';

export type RoadOwner = 'none' | 'public' | 'player';

export type BuildingKind =
  | 'none'
  | 'city_hall'
  | 'house'
  | 'farm'
  | 'lumber_camp'
  | 'quarry'
  | 'station'
  | 'wharf'
  | 'workshop' | 'sawmill' | 'stone_cutter' | 'copper_mine' | 'metalworks' | 'fishery' | 'luxury_gatherer';

export type VehicleKind = 'runner' | 'donkey' | 'horse' | 'horse_cart' | 'ox_cart' | 'barge' | 'handcart' | 'sailboat';

export type VehicleState =
  | 'idle'
  | 'to_origin'
  | 'loading'
  | 'to_destination'
  | 'unloading'
  | 'blocked';

/** Hydrology is independent of terrain artwork. A shore has dry centre and wet edge sectors. */
export interface WaterGeometry {
  kind: 'river' | 'lake' | 'sea' | 'shore';
  mask: number;
  freshwater: boolean;
  downstream?: number;
}
export interface HexTile {
  damageIds?:string[];
  buildingIntegrity?:number;
  /** Canonical anchor direction only; reciprocal link integrity is not duplicated. */
  roadIntegrity?:Partial<Record<number,number>>;
  water?: WaterGeometry;
  dockEdge?: number;
  dockType?:'sea';
  wharfUpgraded?:boolean;
  houseLevel?:2;
  saplingMonths?:number;
  warehouse?:boolean;
  bridgeGrade?: 'foot'|'legacy'|'reinforced';
  deposit?: 'copper'|'amber'|'spice'|'shells';
  industryInputs?: Partial<Record<ResourceKind,number>>;
  q: number;
  r: number;
  terrain: TerrainType;
  elevation: number; // 0 = water/marsh, 1 = plains/forest, 2 = hills, 3 = mountain
  roadMask: number; // 6-bit mask for directions 0..5
  roadSurface: RoadSurface;
  roadOwner: RoadOwner;
  building: BuildingKind;
  cityId: string | null;
  stockpile: Record<ResourceKind, number>;
  productionRate: Partial<Record<ResourceKind, number>>; // units per game month
  decorSeed: number;
}

export interface ConstructionProject {
  id: string;
  kind: 'house' | 'house_upgrade' | 'public_cobble' | 'workshop' | 'public_road' | 'farm' | 'lumber_camp' | 'quarry' | 'sawmill' | 'stone_cutter' | 'copper_mine' | 'metalworks' | 'fishery' | 'luxury_gatherer';
  targetCoord: HexCoord;
  roadFromCoord?: HexCoord;
  totalMonths: number;
  progressMonths: number;
  quota: Partial<Record<ResourceKind, number>>;
  delivered: Partial<Record<ResourceKind, number>>;
}

export interface City {
  id: string;
  name: string;
  center: HexCoord;
  tiles: HexCoord[];
  population: number;
  housingCapacity: number;
  houseCount: number;
  workshopCount: number;
  wealth: number;
  foodLocalProduction: number;
  foodDemand: number;
  foodDeliveredThisMonth: number;
  foodLastSurplus: number;
  foodResilienceMonths: number;
  foodResilienceCap: number;
  activeProject: ConstructionProject | null;
  foundedYear: number;
  totalDeliveriesReceived: number;
  luxuryReceivedThisMonth?:number;
  settlerProgress: number; // 0..100, founds new city at 100
}

export interface LoadingPolicy { mode:'available'|'full'|'percent'; percent?:number; timeoutSeconds?:number }
export interface VehicleOrder {
  loading?:LoadingPolicy;
  origin: HexCoord;
  destination: HexCoord;
  cargo: ResourceKind;
  repeat: boolean;
  /** Required for Mail staged at a wharf, never inferred from a relay. */
  finalCity?: HexCoord;
}

/** Live holder is determined by the containing vehicle or station inventory. */
export interface CargoLot {
  id: string;
  parentId: string | null;
  cargo: ResourceKind;
  units: number;
  source: HexCoord | null;
  sourceCityId: string | null;
  pickedUpAt: number | null;
  /** Effective ageing seconds, excluding relay dwell and weighted by transport mode. */
  transitAgeSeconds: number | null;
  /** Physical distance travelled per carrier, per unit of this lot. Split children own copies. */
  carriedHexes: Record<string,number>;
  stationUsed: boolean;
  finalCity?: HexCoord;
  /** Older scalar station inventory has explicitly unknown provenance. */
  legacyUnknown: boolean;
}
export interface DeliveryCredit { vehicleId: string; amount: number }
export interface CargoDelivery {
  vehicleId: string;
  destination: HexCoord;
  deliveredAt: number;
  lots: CargoLot[];
  units: number;
  payout: number;
  /** Shares of the one city payment; sum exactly to payout, not extra cash. */
  credits: DeliveryCredit[];
  /** Per-lot settlement calculation; legacy comparator records rounded total only. */
  settlement?: {lotId:string;distance:number;elapsed:number|null;wallElapsed:number|null;retention:number;stationBonus:number;payout:number;purpose?:'defence'|'repair'}[];
}

export interface CostAccount {
  rawAssessed: number;
  assessed: number;
  paid: number;
  unpaid: number;
}
export interface VehicleOperatingCosts {
  upkeep: CostAccount;
  distance: CostAccount;
  time: CostAccount;
  physicalHexes: number;
  seconds: number;
}

export interface BargeStop {
  wharf: HexCoord;
  load: ResourceKind[];
  unload: ResourceKind[];
}
export interface BargeOrder { stops: BargeStop[]; repeat:boolean; finalCity?:HexCoord; loading?:LoadingPolicy }
export interface Vehicle {
  bargeOrder?: BargeOrder;
  bargeStopIndex?: number;
  loadingStartedAt?:number;
  /** Parked; preserve the route and progress, charge upkeep but do not move/load. */
  paused:boolean;
  id: string;
  kind: VehicleKind;
  name: string;
  pos: HexCoord;
  nextPos: HexCoord | null;
  stamina: number; // normalized biological endurance; constant profiles stay full
  recovering: boolean; // latched until fully rested
  actualSpeed: number; // accepted logical hexes per simulation second
  edgeProgress: number; // 0..1 along current edge
  facingDir: number; // 0..5
  route: HexCoord[];
  routeIndex: number;
  cargoKind: ResourceKind | null;
  cargoAmount: number;
  cargoLots: CargoLot[];
  cargoOrigin: HexCoord | null;
  order: VehicleOrder | null;
  state: VehicleState;
  blockedReason: string | null;
  stateTimer: number;
  tripsCompleted: number;
  totalEarned: number;
  totalUpkeepPaid: number; // actual cash paid (not assessed obligation)
  operating: VehicleOperatingCosts;
  purchaseCost: number;
}

export type TechTrack = 'civ' | 'player';
export type TechAge = 1|2|3|4|5|6;
export type TechBranch = 'transport'|'infrastructure'|'enterprise'|'agriculture'|'industry'|'civilisation';
export type CivTechId =
  | "granaries"
  | "forestry"
  | "masonry"
  | "urban_planning"
  | "metallurgy"
  | "cultivation"
  | "woodcutting"
  | "stone_extraction"
  | "fishing"
  | "craftsmanship"
  | "settlement_organisation"
  | "exploration"
  | "settlement_expansion"
  | "writing"
  | "irrigation"
  | "mineral_extraction"
  | "luxury_gathering"
  | "timber_processing"
  | "stone_cutting"
  | "metalworking"
  | "shipcraft"
  | "markets"
  | "permanent_housing"
  | "public_works"
  | "livestock"
  | "improved_agriculture"
  | "deep_mining"
  | "pottery"
  | "bronze_working"
  | "ironworking"
  | "textile_production"
  | "shipyards"
  | "architecture"
  | "education"
  | "military_organisation"
  | "crop_rotation"
  | "water_power"
  | "papermaking"
  | "municipal_government"
  | "universities"
  | "mechanised_agriculture"
  | "industrial_mining"
  | "steelmaking"
  | "manufacturing"
  | "urban_infrastructure"
  | "geological_survey"
  | "automated_manufacturing"
  | "modern_services";
export type PlayerTechId =
  | "pack_saddles"
  | "timber_bridges"
  | "cobblestone_roads"
  | "reinforced_axles"
  | "waystation_network"
  | "wheelmaking"
  | "animal_harnesses"
  | "cargo_baskets"
  | "animal_husbandry"
  | "road_grading"
  | "surveying"
  | "forest_planting"
  | "warehousing"
  | "handcarts"
  | "sailmaking"
  | "structural_carpentry"
  | "wharf_construction"
  | "coastal_ports"
  | "industrial_enterprise"
  | "prospecting"
  | "commercial_farming"
  | "quarrying_rights"
  | "improved_hulls"
  | "spoked_wheels"
  | "shipbuilding"
  | "arch_construction"
  | "mountain_engineering"
  | "harbour_engineering"
  | "cartography"
  | "commercial_mining"
  | "trade_agreements"
  | "advanced_rigging"
  | "canals"
  | "long_bridges"
  | "maritime_exploration"
  | "logistics_management"
  | "steam_power"
  | "railway_engineering"
  | "steel_construction"
  | "industrial_investment"
  | "combustion_engines"
  | "highway_engineering"
  | "advanced_logistics";
export type TechId = CivTechId | PlayerTechId;
export interface TechDefinition {
  id: TechId;
  track: TechTrack;
  age: TechAge;
  branch: TechBranch;
  name: string;
  description: string;
  icon: 'food'|'wood'|'stone'|'mail'|'house'|'cart'|'pack';
  cost: number;
  minCargo: number;
  prerequisites: TechId[];
  core: boolean;
  availability: 'starter'|'implemented'|'planned';
  effect?: TechId;
  conflictOnly?: boolean;
}

export interface SimEvent {
  id: number;
  timeSeconds: number;
  kind: 'delivery' | 'construction' | 'settlement' | 'tech' | 'info';
  coord?: HexCoord;
  text: string;
  amount?: number;
  /** Prevent old hidden events from replaying on later discovery. */
  hiddenAtEmission?: true;
  /** Attribution for the existing bounded recent-event list, not a cargo history. */
  transport?: { vehicleId: string; cargo: ResourceKind; units: number; credits?: DeliveryCredit[] };
}

/** Sold vehicles are absent from the active fleet but can receive later
 * credits for previously carried cargo, and incur no further costs. */
export interface RetiredVehicle {
  id:string; name:string; kind:VehicleKind; pos:HexCoord;
  soldAt:number; saleProceeds:number; totalEarned:number; purchaseCost:number;
  operating:VehicleOperatingCosts; tripsCompleted:number;
}
export interface WharfFlowPeriod {
  incoming:Record<ResourceKind,number>;
  outgoing:Record<ResourceKind,number>;
}
export interface WharfFlow {
  current:WharfFlowPeriod;
  last:WharfFlowPeriod|null;
}
export interface EconomyMetrics {
  totalDeliveries: number;
  totalUnitsDelivered: Record<ResourceKind, number>;
  totalRevenue: number;
  totalInfrastructureSpent: number;
  totalVehicleSpent: number;
  totalVehicleSales: number;
  totalUpkeepSpent: number; // actual cash paid
  totalOperatingAssessed: number;
  totalOperatingPaid: number;
  totalOperatingUnpaid: number;
  totalResearchSpent: number;
}

export interface Expedition {
  id:string;
  kind:'adventurer'|'settler';
  homeId:string;
  playerOwned?:boolean;
  /** Actual refundable treasury charge. Absent on older settlers (65). */
  settlementWealthCost?:number;
  people:number;
  pos:HexCoord;
  nextPos?:HexCoord;
  progress:number;
  entry:number;
  status:'outbound'|'returning'|'stranded';
  target?:HexCoord;
  path:HexCoord[];
  endurance:number;
  endured:number;
  edgeCost:number;
  retryAt:number;
  resume:'outbound'|'returning';
}
export interface ExpeditionEvent {
  time:number; month:number; id:string; kind:Expedition['kind'];
  action:'depart'|'advance'|'observe'|'returning'|'stranded'|'recovered'|'return'|'found'|'cancel';
  pos:HexCoord; people:number; endurance:number; target?:HexCoord; revealed?:string[];
  homeId:string; reserve?:number; next?:HexCoord; cost?:number;
}
export interface PopulationLedger { initial:number; births:number; deaths:number; settlementCharges:number; settlementRefunds:number; legacyCreated:number }
export interface SimState {
  mode?:GameMode;
  conflict?:ConflictState;
  seed: number;
  radius: number;
  /** Shared, monotonic knowledge, separate from actual tiles; JSON-safe. */
  discovered: Record<string, true>;
  discoveryRevision: number;
  elapsedSeconds: number;
  monthIndex: number; // total elapsed game months
  year: number; // 1-based
  monthOfYear: number; // 1..12
  playerMoney: number;
  tiles: Map<string, HexTile>;
  cities: City[];
  expeditions: Expedition[];
  expeditionEvents: ExpeditionEvent[];
  settlementReservations: Record<string,string>;
  populationLedger: PopulationLedger;
  vehicles: Vehicle[];
  retiredVehicles: Record<string,RetiredVehicle>;
  wharfFlows: Record<string,WharfFlow>;
  civTechsUnlocked: CivTechId[];
  civResearchPoints: number;
  civActiveResearch: CivTechId | null;
  playerTechsUnlocked: PlayerTechId[];
  metrics: EconomyMetrics;
  recentEvents: SimEvent[];
  stationCargoLots: Record<string,Partial<Record<ResourceKind,CargoLot[]>>>;
  cargoHistory: CargoDelivery[];
  nextCargoLotId: number;
}
