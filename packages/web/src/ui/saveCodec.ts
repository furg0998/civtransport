import { CARGO_DEFS, GameSimulation, INDUSTRY_KINDS, ROAD_DEFS, VEHICLE_DEFS, hexKey, hexDistance, validLoadingPolicy, type SimulationSnapshot } from '@civtransport/sim';
import type { SavedGame } from './gameSave.js';

/** Independent version axes. Schema upgrades and portable files are later stages. */
export const SAVE_ENVELOPE_VERSION = 1;
export const SIMULATION_SNAPSHOT_VERSION = 1;
export const LEGACY_STORAGE_SCHEMA_VERSION = 1;
export class SaveCodecError extends Error {
  constructor(public readonly code: 'invalid' | 'unsupported', message: string) {
    super(message);
    this.name = 'SaveCodecError';
  }
}
const invalid = (where: string): never => { throw new SaveCodecError('invalid', 'Invalid saved game: ' + where); };
export function checkSaveVersions(value: unknown): asserts value is SavedGame {
  if (!value || typeof value !== 'object') invalid('missing envelope');
  const game = value as SavedGame;
  for (const [label, version] of [['save', game.version], ['simulation', game.simulation?.version]] as const) {
    if (!Number.isSafeInteger(version) || version < 1) invalid(label + ' version');
    if (version !== 1) throw new SaveCodecError('unsupported', 'Unsupported ' + label + ' version: ' + version);
  }
}

const TAG = '$civtransport';
const forbidden = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_DEPTH = 64, MAX_NODES = 8_000_000;
/** The snapshot is a tree of plain data after the tile Map is flattened.
 * Explicitly encode undefined and negative zero; ordinary JSON would lose them.
 * Reject cycles, sparse arrays, accessors, non-plain types and nonfinite numbers,
 * rather than silently dropping information. Aliased coordinate objects are
 * value data, not identity-bearing objects in the snapshot contract. */
function walk(value: unknown, mode: 'check' | 'encode' | 'decode', simulationText=false): unknown {
  let nodes = 0;
  const ancestors = new Set<object>();
  function visit(v: unknown, depth: number): unknown {
    if (++nodes > MAX_NODES || depth > MAX_DEPTH) invalid('data limits exceeded');
    if (v === undefined) return mode === 'encode' ? {[TAG]: 'undefined'} : v;
    if (typeof v === 'string') {
      // The current game's HUD has legacy HTML templates for generated labels.
      // Imported simulation labels/IDs are engine data, never arbitrary markup.
      if(simulationText && /[<>"]/u.test(v)) invalid('unsafe simulation text');
      return v;
    }
    if (v === null || typeof v === 'boolean') return v;
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) invalid('nonfinite number');
      return mode === 'encode' && Object.is(v, -0) ? {[TAG]: '-0'} : v;
    }
    if (typeof v !== 'object') return invalid('non-serializable value');
    if (ancestors.has(v)) invalid('cyclic value');
    ancestors.add(v);
    let result: unknown;
    if (Array.isArray(v)) {
      if (v.length > MAX_NODES || Reflect.ownKeys(v).length !== v.length + 1) invalid('sparse or extended array');
      result = mode === 'check' ? v : new Array(v.length);
      for (let i = 0; i < v.length; i++) {
        const d = Object.getOwnPropertyDescriptor(v, String(i));
        if (!d || !('value' in d)) invalid('invalid array entry');
        const item = visit(d!.value, depth + 1);
        if (mode !== 'check') (result as unknown[])[i] = item;
      }
    } else {
      const proto = Object.getPrototypeOf(v);
      if (proto !== Object.prototype && proto !== null) invalid('non-plain object');
      const keys = Reflect.ownKeys(v);
      if (keys.includes(TAG)) {
        const d = Object.getOwnPropertyDescriptor(v, TAG);
        if (mode !== 'decode' || keys.length !== 1 || !d || !('value' in d)) invalid('reserved codec tag');
        if (d!.value === 'undefined') result = undefined;
        else if (d!.value === '-0') result = -0;
        else invalid('unknown codec tag');
      } else {
        result = mode === 'check' ? v : {};
        for (const key of keys) {
          if (typeof key !== 'string' || forbidden.has(key) || simulationText && /[<>"]/u.test(key)) invalid('unsafe property');
          const d = Object.getOwnPropertyDescriptor(v, key);
          if (!d || !d.enumerable || !('value' in d)) invalid('non-data property');
          const item = visit(d!.value, depth + 1);
          if (mode !== 'check') (result as Record<string, unknown>)[key as string] = item;
        }
      }
    }
    ancestors.delete(v);
    return result;
  }
  return visit(value, 0);
}

const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const nonnegative = (x: unknown): x is number => finite(x) && x >= 0;
const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const own = (object: object, key: unknown) => typeof key === 'string' && Object.hasOwn(object, key);
const unit = (x: unknown) => finite(x) && x >= 0 && x <= 1;
const cargo = (x: unknown) => own(CARGO_DEFS, x);
const cargoCounts = (x: unknown) => record(x) && Object.entries(x).every(([k, n]) => cargo(k) && nonnegative(n));
const buildings = ['none','city_hall','house','farm','lumber_camp','quarry','station','wharf','workshop',...INDUSTRY_KINDS];
const projectKinds = ['house','house_upgrade','public_cobble','workshop','public_road','farm','lumber_camp','quarry',...INDUSTRY_KINDS];
/** Extra references and enum validation, beyond the simulation's existing v1
 * validation and migration. Historical lineage may name previously used lot
 * IDs, but carrier IDs must be either active or retired. Routes can legally
 * be blocked by conflict damage; do not require passability to restore. */
function validateReferences(snapshot: SimulationSnapshot) {
  const s = snapshot.state, r = snapshot.runtime;
  const require = (ok: unknown, where: string) => { if (!ok) invalid(where); };
  require(record(s) && record(r) && record(snapshot.options) && Array.isArray(s.tiles) && Array.isArray(s.cities) &&
    Array.isArray(s.vehicles) && Array.isArray(s.expeditions) && Array.isArray(s.cargoHistory), 'snapshot shape');
  const options = snapshot.options;
  require(options.geography === undefined || ['legacy','waterways','waterways-v1','regional-v1','regional-v2'].includes(options.geography), 'world geography option');
  for (const flag of [options.coastal,options.neutralWeights,options.legacyPayout,options.legacySettlement]) require(flag === undefined || typeof flag === 'boolean','simulation option');
  require(options.discovery === undefined || options.discovery === 'all','discovery option');
  if (options.operatingCosts !== undefined) require(record(options.operatingCosts) && Object.entries(options.operatingCosts)
    .every(([kind,rates])=>own(VEHICLE_DEFS,kind) && record(rates) && nonnegative(rates.perHex) && nonnegative(rates.perSecond)), 'operating rates');
  require(record(s.metrics) && cargoCounts(s.metrics.totalUnitsDelivered) &&
    [s.metrics.totalDeliveries,s.metrics.totalRevenue,s.metrics.totalInfrastructureSpent,s.metrics.totalVehicleSpent,
      s.metrics.totalVehicleSales,s.metrics.totalUpkeepSpent,s.metrics.totalOperatingAssessed,s.metrics.totalOperatingPaid,
      s.metrics.totalOperatingUnpaid].every(nonnegative) &&
    // Pre-Section-10 v1 saves can lack this counter. The simulation owns the
    // zero default; explicitly malformed present values still fail validation.
    (s.metrics.totalResearchSpent === undefined || nonnegative(s.metrics.totalResearchSpent)), 'economy metrics');
  require(record(s.populationLedger) && [s.populationLedger.initial,s.populationLedger.births,s.populationLedger.deaths,
    s.populationLedger.settlementCharges,s.populationLedger.settlementRefunds,s.populationLedger.legacyCreated].every(nonnegative),'population ledger');
  const operating = (value: unknown) => record(value) && nonnegative(value.physicalHexes) && nonnegative(value.seconds) &&
    [value.upkeep,value.distance,value.time].every(a=>record(a) && [a.rawAssessed,a.assessed,a.paid,a.unpaid].every(nonnegative));
  const keys = new Set(s.tiles.map(t => hexKey(t)));
  require(keys.size === s.tiles.length, 'duplicate tiles');
  const coord = (p: unknown): boolean => record(p) && Number.isInteger(p.q) && Number.isInteger(p.r) &&
    keys.has(hexKey(p as unknown as {q:number;r:number}));
  const optionalCoord = (p: unknown) => p == null || coord(p);
  const coords = (ps: unknown) => Array.isArray(ps) && ps.every(coord);
  const uniqueIds = (items: {id:string}[], label: string) => {
    const ids = new Set<string>();
    for (const item of items) {
      require(item && typeof item.id === 'string' && item.id.length > 0 && !ids.has(item.id), label);
      ids.add(item.id);
    }
    return ids;
  };
  const cityIds = uniqueIds(s.cities, 'city IDs'), vehicleIds = uniqueIds([...s.vehicles, ...Object.values(s.retiredVehicles)], 'carrier IDs');
  const expeditionIds = uniqueIds(s.expeditions, 'expedition IDs');
  const city = (id: unknown) => typeof id === 'string' && cityIds.has(id);
  const carrier = (id: unknown) => typeof id === 'string' && vehicleIds.has(id);
  const sequence = (id: string, prefix: string, next: number) => id.startsWith(prefix) && /^\d+$/.test(id.slice(prefix.length)) &&
    Number(id.slice(prefix.length)) > 0 && Number(id.slice(prefix.length)) < next;
  require(Number.isSafeInteger(s.nextCargoLotId) && s.nextCargoLotId > 0, 'cargo sequence');
  const lotIds = new Set<string>();
  function lots(items: unknown) {
    require(Array.isArray(items), 'cargo lots');
    for (const l of items as import('@civtransport/sim').CargoLot[]) {
      require(l && typeof l.id === 'string' && sequence(l.id,'lot-',s.nextCargoLotId) && !lotIds.has(l.id) &&
        (l.parentId === null || typeof l.parentId === 'string' && sequence(l.parentId,'lot-',s.nextCargoLotId)) &&
        cargo(l.cargo) && nonnegative(l.units) && l.units > 0 && optionalCoord(l.source) &&
        (l.sourceCityId === null || city(l.sourceCityId)) && optionalCoord(l.finalCity) &&
        (l.pickedUpAt === null || nonnegative(l.pickedUpAt)) &&
        (l.transitAgeSeconds === null || nonnegative(l.transitAgeSeconds)) && record(l.carriedHexes) &&
        Object.entries(l.carriedHexes).every(([id,n]) => carrier(id) && nonnegative(n)) &&
        typeof l.stationUsed === 'boolean' && typeof l.legacyUnknown === 'boolean', 'cargo lot or carrier reference');
      lotIds.add(l.id);
    }
  }
  for (const t of s.tiles) {
    require(coord(t) && buildings.includes(t.building) && (t.roadSurface === 'none' || own(ROAD_DEFS,t.roadSurface)) &&
      ['none','public','player'].includes(t.roadOwner) && (t.cityId === null || city(t.cityId)) &&
      cargoCounts(t.stockpile) && cargoCounts(t.productionRate) &&
      (t.industryInputs === undefined || cargoCounts(t.industryInputs)), 'tile attributes');
    if (t.water) require(['river','lake','sea','shore'].includes(t.water.kind) && Number.isInteger(t.water.mask) &&
      t.water.mask >= 0 && t.water.mask <= 63 && typeof t.water.freshwater === 'boolean' &&
      (t.water.downstream === undefined || Number.isInteger(t.water.downstream) && t.water.downstream >= 0 && t.water.downstream < 6), 'water geometry');
    require(t.bridgeGrade === undefined || ['foot','legacy','reinforced'].includes(t.bridgeGrade), 'bridge grade');
    require(t.deposit === undefined || ['copper','amber','spice','shells'].includes(t.deposit), 'deposit');
  }
  const projectIds = new Set<string>();
  for (const c of s.cities) {
    require(coord(c.center) && coords(c.tiles) && typeof c.name === 'string' &&
      [c.population,c.housingCapacity,c.houseCount,c.workshopCount,c.wealth,c.foodLocalProduction,c.foodDemand,c.foodDeliveredThisMonth,
        c.foodResilienceMonths,c.foodResilienceCap,c.foundedYear,c.totalDeliveriesReceived,c.settlerProgress].every(nonnegative) &&
      finite(c.foodLastSurplus), 'city data');
    const p = c.activeProject;
    if (p !== null) {
      require(p && typeof p.id === 'string' && sequence(p.id,'proj-',r.nextProjectId) && !projectIds.has(p.id) &&
        projectKinds.includes(p.kind) && coord(p.targetCoord) && optionalCoord(p.roadFromCoord) &&
        nonnegative(p.totalMonths) && nonnegative(p.progressMonths) && cargoCounts(p.quota) && cargoCounts(p.delivered), 'construction project');
      projectIds.add(p.id);
    }
  }
  for (const v of s.vehicles) {
    require(sequence(v.id,'v-',r.nextVehicleId) && own(VEHICLE_DEFS,v.kind) && coord(v.pos) &&
      optionalCoord(v.nextPos) && (!v.nextPos || hexDistance(v.pos,v.nextPos)===1) && coords(v.route) &&
      Number.isInteger(v.routeIndex) && v.routeIndex >= 0 && unit(v.edgeProgress) && unit(v.stamina) &&
      ['idle','to_origin','loading','to_destination','unloading','blocked'].includes(v.state) &&
      (v.cargoKind === null || cargo(v.cargoKind)) && optionalCoord(v.cargoOrigin) && nonnegative(v.cargoAmount) &&
      typeof v.paused === 'boolean' && typeof v.recovering === 'boolean' && operating(v.operating) &&
      finite(v.stateTimer) && [v.actualSpeed,v.tripsCompleted,v.totalEarned,v.totalUpkeepPaid,v.purchaseCost].every(nonnegative), 'vehicle data');
    if (v.order) require(coord(v.order.origin) && coord(v.order.destination) && cargo(v.order.cargo) &&
      optionalCoord(v.order.finalCity) && typeof v.order.repeat === 'boolean' && validLoadingPolicy(v.order.loading), 'vehicle order');
    if (v.bargeOrder) require(Array.isArray(v.bargeOrder.stops) && v.bargeOrder.stops.length >= 2 &&
      v.bargeOrder.stops.every(stop => coord(stop.wharf) && Array.isArray(stop.load) && stop.load.every(cargo) &&
        Array.isArray(stop.unload) && stop.unload.every(cargo)) && optionalCoord(v.bargeOrder.finalCity) &&
      typeof v.bargeOrder.repeat === 'boolean' && validLoadingPolicy(v.bargeOrder.loading), 'water order');
    lots(v.cargoLots);
  }
  for (const [id,v] of Object.entries(s.retiredVehicles)) require(id===v.id && sequence(id,'v-',r.nextVehicleId) &&
    own(VEHICLE_DEFS,v.kind) && coord(v.pos) && operating(v.operating), 'retired carrier');
  for (const e of s.expeditions) require(sequence(e.id,'exp-',r.nextExpeditionId) && city(e.homeId) &&
    coord(e.pos) && optionalCoord(e.nextPos) && optionalCoord(e.target) && coords(e.path) && unit(e.progress) &&
    ['adventurer','settler'].includes(e.kind) && ['outbound','returning','stranded'].includes(e.status) &&
    (e.settlementWealthCost===undefined||e.kind==='settler'&&Number.isSafeInteger(e.settlementWealthCost)&&e.settlementWealthCost>=0), 'expedition');
  for (const [key,id] of Object.entries(s.settlementReservations)) require(keys.has(key) && expeditionIds.has(id) &&
    s.expeditions.some(e => e.id === id && e.kind === 'settler' && e.target && hexKey(e.target) === key), 'settlement reservation');
  for (const [key,stock] of Object.entries(s.stationCargoLots)) {
    require(keys.has(key) && record(stock), 'station cargo reference');
    for (const [kind,list] of Object.entries(stock)) {
      require(cargo(kind) && Array.isArray(list) && list.every(l => l?.cargo === kind), 'station cargo kind');
      lots(list);
    }
  }
  for (const d of s.cargoHistory) {
    require(d && coord(d.destination) && carrier(d.vehicleId) && nonnegative(d.units) && nonnegative(d.payout) &&
      nonnegative(d.deliveredAt) && Array.isArray(d.credits) && d.credits.every(c => carrier(c.vehicleId) && nonnegative(c.amount)), 'delivery history');
    lots(d.lots);
  }
  for (const key of Object.keys(s.wharfFlows)) require(keys.has(key), 'wharf flow reference');
  for (const key of Object.keys(r.lastAdventureMonth)) require(city(key), 'adventure cooldown reference');
}

export function validatePlainSaveData(value: unknown): void { walk(value, 'check'); }

export function restoreSimulation(snapshot: SimulationSnapshot): GameSimulation {
  try {
    walk(snapshot, 'check', true);
    validateReferences(snapshot);
    // The established simulation v1 migration is the single owner of new
    // cargo defaults and latent deposits; do not regenerate geography/replay research.
    return GameSimulation.fromSnapshot(snapshot);
  } catch (e) {
    if (e instanceof SaveCodecError) throw e;
    throw new SaveCodecError('invalid', 'Invalid saved simulation: ' + (e instanceof Error ? e.message : 'invalid data'));
  }
}

/** JSON payload contract only. Portable file magic, bounds and UI are 11.06. */
export function encodeSavePayload(value: SavedGame): string {
  checkSaveVersions(value);
  return JSON.stringify(walk(value,'encode'));
}
export function decodeSavePayload(text: string): unknown {
  try { return walk(JSON.parse(text),'decode'); }
  catch (e) { if (e instanceof SaveCodecError) throw e; return invalid('invalid JSON'); }
}

/** Forensic export only; this does not assert that the record is playable. */
export function encodeRaw(value:unknown):string{return JSON.stringify(walk(value,'encode'));}
