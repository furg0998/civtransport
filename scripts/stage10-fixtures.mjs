// Shared deterministic play policy and fixtures for the Stage 10.09 evidence scripts.
import {
  GameSimulation,
  VEHICLE_DEFS,
  canVehicleEnterTile,
  expeditionRoutes,
  hexKey,
} from '../packages/sim/dist/index.js';

export function connectStarterSupplies(sim, city, cargos) {
  let added = 0;
  for (const cargo of cargos) {
    if (sim.knownVehicles.some((v) => v.order?.cargo === cargo && hexKey(v.order.destination) === hexKey(city.center) && v.state !== 'blocked')) {
      continue;
    }
    const paths = expeditionRoutes(sim.state.tiles, city.center, sim.isDiscovered);
    const candidates = [...paths]
      .filter(([k]) => (sim.state.tiles.get(k)?.productionRate?.[cargo] ?? 0) > 0)
      .sort((a, b) => a[1].cost - b[1].cost);
    for (const [key, route] of candidates) {
      if (route.path.length < 2) continue;
      const tier = 'trail';
      const q = sim.previewRoadRoute(route.path, tier);
      if (!q.ok) continue;
      const usable = (kind) => sim.getCargoCapacity(kind, cargo).units > 0 && [...q.tiles.values()].every((t) => canVehicleEnterTile(t, kind));
      const vType = sim.hasPlayerTech('handcarts') && cargo !== 'stone' && usable('handcart') ? 'handcart' : 'donkey';
      if (!usable(vType) || sim.state.playerMoney < q.cost + VEHICLE_DEFS[vType].cost) continue;
      if (!sim.buildRoadRoute(route.path, tier, q.cost).ok) continue;
      const origin = sim.state.tiles.get(key);
      const v = sim.buyVehicle(vType, origin);
      if (v.ok && sim.assignOrder(v.vehicle.id, { origin, destination: city.center, cargo, repeat: true }).ok) {
        added++;
        break;
      }
      throw new Error(`Supply route setup failed after construction: ${v.reason ?? 'order rejected'}`);
    }
  }
  return added;
}

export function tryOrganicResearch(sim, order) {
  for (const id of order) {
    if (sim.previewPlayerResearch(id).ok) {
      sim.researchPlayerTech(id);
    }
  }
}

export const DEFAULT_TECH_ORDER = [
  'surveying',
  'timber_bridges',
  'warehousing',
  'pack_saddles',
  'cargo_baskets',
  'animal_husbandry',
  'handcarts',
  'cobblestone_roads',
  'structural_carpentry',
  'waystation_network',
  'industrial_enterprise',
  'reinforced_axles',
];

export const isRunning = (v) => Boolean(v.order) && !v.paused && v.state !== 'idle' && v.state !== 'blocked';

/** Assisted ten-year Huge Conflict world, topped up with cash to reach a target fleet of running vehicles. */
export function createHugeConflictFixture(seed = 77, targetVehicles = 28) {
  const sim = new GameSimulation(seed, 90, { mode: 'conflict', geography: 'regional-v2' });
  const cargos = ['food', 'wood', 'stone'];
  for (let m = 0; m < 120; m++) {
    if (m % 6 === 0) for (const city of sim.knownCities.slice(0, 3)) connectStarterSupplies(sim, city, cargos);
    for (const d of sim.knownDamage) if (d.playerOwned) sim.repairInfrastructure(d.id);
    tryOrganicResearch(sim, DEFAULT_TECH_ORDER);
    sim.simulateMonths(1);
  }
  sim.state.playerMoney += 20000;
  for (const city of sim.knownCities) connectStarterSupplies(sim, city, cargos);
  const sources = sim.knownVehicles.filter(isRunning);
  for (let i = 0; sources.length && sim.state.vehicles.filter(isRunning).length < targetVehicles && i < targetVehicles * 2; i++) {
    sim.cloneVehicle(sources[i % sources.length].id);
    sim.simulateMonths(1);
  }
  const running = sim.state.vehicles.filter(isRunning).length;
  if (running < targetVehicles) throw new Error(`Huge fixture has only ${running} running vehicles`);
  return sim;
}

export function describeWorkload(state) {
  return {
    seed: state.seed,
    mode: state.mode,
    tiles: Array.isArray(state.tiles) ? state.tiles.length : state.tiles.size,
    month: state.monthIndex,
    vehicles: state.vehicles.length,
    runningVehicles: state.vehicles.filter(isRunning).length,
    cities: state.cities.length,
    expeditions: state.expeditions.length,
    camps: state.conflict?.camps.length ?? 0,
    scouts: state.conflict?.scouts.length ?? 0,
    infantry: state.conflict?.infantry.length ?? 0,
  };
}
