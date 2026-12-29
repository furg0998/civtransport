// Stage 10.09 multi-seed 120-month progression/economy audit and comparative transport ROI benchmark.
// Usage: npm run build --workspace=@civtransport/sim && node scripts/audit-stage10.mjs
import fs from 'node:fs';
import path from 'node:path';
import {
  GameSimulation,
  MAP_SIZES,
  VEHICLE_DEFS,
  hexKey,
  expeditionRoutes,
  lifetimeCargoDelivered,
  researchAge,
} from '../packages/sim/dist/index.js';

const OUT_DIR = path.resolve('docs/evidence/stage-10.09');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SEEDS = [0, 42, 77];
const MODES = ['peaceful', 'conflict'];
const STANCES = ['no_aid', 'assisted'];

function connectStarterSupplies(sim, city, cargos) {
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
      if (!q.ok || !sim.buildRoadRoute(route.path, tier, q.cost).ok) continue;
      const vType = sim.hasPlayerTech('handcarts') && cargo !== 'stone' ? 'handcart' : 'donkey';
      const v = sim.buyVehicle(vType, sim.state.tiles.get(key));
      if (v.ok && sim.assignOrder(v.vehicle.id, { origin: sim.state.tiles.get(key), destination: city.center, cargo, repeat: true }).ok) {
        added++;
      }
      break;
    }
  }
  return added;
}

function tryOrganicResearch(sim, order) {
  for (const id of order) {
    if (sim.previewPlayerResearch(id).ok) {
      sim.researchPlayerTech(id);
    }
  }
}

const DEFAULT_TECH_ORDER = [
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

function runScenario(size, seed, mode, stance, months = 120) {
  const t0 = performance.now();
  const sim = new GameSimulation(seed, size.radius, { mode, geography: 'regional-v2' });
  let playerAncientMonth = null;
  let civAncientMonth = null;
  let repairsMade = 0;

  if (stance === 'assisted') {
    connectStarterSupplies(sim, sim.knownCities[0], ['food', 'wood', 'stone']);
  }

  for (let m = 0; m < months; m++) {
    if (stance === 'assisted') {
      if (m % 6 === 0) {
        for (const city of sim.knownCities.slice(0, 3)) {
          connectStarterSupplies(sim, city, ['food', 'wood', 'stone']);
        }
      }
      for (const d of sim.knownDamage) {
        if (d.playerOwned && sim.repairInfrastructure(d.id).ok) repairsMade++;
      }
      tryOrganicResearch(sim, DEFAULT_TECH_ORDER);
    }

    sim.simulateMonths(1);

    if (playerAncientMonth === null && researchAge(sim.state, 'player') >= 2) {
      playerAncientMonth = sim.state.monthIndex;
    }
    if (civAncientMonth === null && researchAge(sim.state, 'civ') >= 2) {
      civAncientMonth = sim.state.monthIndex;
    }
  }

  const s = sim.state;
  const c = s.conflict;
  const l = s.populationLedger;
  const residents = s.cities.reduce((n, x) => n + x.population, 0);
  const housingCap = s.cities.reduce((n, x) => n + x.housingCapacity, 0);
  const cityWealth = Math.round(s.cities.reduce((n, x) => n + x.wealth, 0));
  const travellers = s.expeditions.reduce((n, x) => n + x.people, 0);
  const troops = c?.infantry.filter((x) => x.faction === 'city').length ?? 0;
  const training = Object.values(c?.defence ?? {}).reduce((n, d) => n + d.training.length, 0);
  const populationError = residents + travellers + troops + training - (l.initial + l.births - l.deaths + l.legacyCreated);

  return {
    size: size.id,
    radius: size.radius,
    seed,
    mode,
    stance,
    months: s.monthIndex,
    playerAge: researchAge(s, 'player'),
    playerAncientMonth,
    playerTechCount: s.playerTechsUnlocked.length,
    civAge: researchAge(s, 'civ'),
    civAncientMonth,
    civTechCount: s.civTechsUnlocked.length,
    lifetimeCargo: lifetimeCargoDelivered(s),
    deliveries: s.metrics.totalDeliveries,
    playerMoney: Math.round(s.playerMoney),
    totalRevenue: Math.round(s.metrics.totalRevenue),
    totalOperatingPaid: Math.round(s.metrics.totalOperatingPaid),
    totalResearchSpent: Math.round(s.metrics.totalResearchSpent),
    netOperatingProfit: Math.round(s.metrics.totalRevenue - s.metrics.totalOperatingPaid),
    cities: s.cities.length,
    totalPopulation: residents,
    totalHousingCapacity: housingCap,
    densityPct: housingCap > 0 ? Number(((residents / housingCap) * 100).toFixed(1)) : 0,
    cityWealthTotal: cityWealth,
    activeVehicles: s.vehicles.length,
    expeditions: s.expeditions.length,
    conflictCamps: c?.camps.length ?? 0,
    conflictInfantry: c?.infantry.length ?? 0,
    repairsMade,
    populationError,
    elapsedMs: Math.round(performance.now() - t0),
  };
}

function runMultipleAncientPaths() {
  const paths = [
    { name: 'Infrastructure + Enterprise', order: ['timber_bridges', 'surveying', 'warehousing'] },
    { name: 'Transport + Infrastructure', order: ['pack_saddles', 'cargo_baskets', 'animal_husbandry', 'timber_bridges'] },
    { name: 'Transport + Enterprise', order: ['pack_saddles', 'cargo_baskets', 'animal_husbandry', 'surveying', 'warehousing'] },
  ];
  const results = [];
  for (const p of paths) {
    const sim = new GameSimulation(42, 15, { mode: 'peaceful', geography: 'regional-v2' });
    connectStarterSupplies(sim, sim.knownCities[0], ['food', 'wood']);
    let ancientMonth = null;
    for (let m = 0; m < 60 && ancientMonth === null; m++) {
      sim.simulateMonths(1);
      tryOrganicResearch(sim, p.order);
      if (researchAge(sim.state, 'player') >= 2) ancientMonth = sim.state.monthIndex;
    }
    results.push({
      path: p.name,
      reachedAncient: ancientMonth !== null,
      ancientMonth,
      lifetimeCargo: lifetimeCargoDelivered(sim.state),
      researchSpent: Math.round(sim.state.metrics.totalResearchSpent),
      cashRemaining: Math.round(sim.state.playerMoney),
      unlocked: [...sim.state.playerTechsUnlocked],
    });
  }
  return results;
}

function runTransportRoiComparison() {
  const landTypes = ['runner', 'donkey', 'handcart', 'horse', 'horse_cart', 'ox_cart'];
  const cargos = ['food', 'stone'];
  const results = [];

  for (const terrainKind of ['flat_dirt', 'flat_cobble', 'rough_trail']) {
    for (const cargo of cargos) {
      for (const vType of landTypes) {
        const sim = new GameSimulation(42, 15, { mode: 'peaceful', discovery: 'all', geography: 'legacy' });
        sim.state.playerMoney = 10000;
        sim.state.playerTechsUnlocked.push('handcarts', 'cobblestone_roads');
        const city = sim.state.cities[0];
        const coords = [];
        for (let i = 0; i <= 6; i++) coords.push({ q: city.center.q + i, r: city.center.r });
        for (let i = 1; i < coords.length; i++) {
          const t = sim.getTile(coords[i]);
          t.water = undefined;
          t.terrain = terrainKind === 'rough_trail' ? (i % 2 === 1 ? 'hills' : 'forest') : 'plains';
          t.elevation = terrainKind === 'rough_trail' ? 2 : 1;
          t.roadMask = 0;
          t.roadTier = undefined;
        }
        const origin = sim.getTile(coords[6]);
        origin.building = cargo === 'food' ? 'farm' : 'quarry';
        origin.productionRate = { [cargo]: 60 };
        origin.stockpile[cargo] = 200;

        const tier = terrainKind === 'flat_cobble' ? 'cobble' : (terrainKind === 'flat_dirt' ? 'dirt' : 'trail');
        if (terrainKind === 'flat_cobble') sim.getTile(coords[0]).roadSurface = 'cobble';
        const q = sim.previewRoadRoute(coords, tier);
        if (!q.ok || !sim.buildRoadRoute(coords, tier, q.cost).ok) {
          results.push({ scenario: terrainKind, cargo, vType, legal: false, reason: q.reason ?? 'build_failed' });
          continue;
        }
        const bought = sim.buyVehicle(vType, origin);
        if (!bought.ok) {
          results.push({ scenario: terrainKind, cargo, vType, legal: false, reason: bought.reason });
          continue;
        }
        const v = bought.vehicle;
        const assigned = sim.assignOrder(v.id, { origin, destination: city.center, cargo, repeat: true });
        if (!assigned.ok) {
          results.push({ scenario: terrainKind, cargo, vType, legal: false, reason: assigned.reason });
          continue;
        }

        const revBefore = sim.state.metrics.totalRevenue;
        const opBefore = sim.state.metrics.totalOperatingPaid;
        let staminaSamples = 0;
        let staminaSum = 0;
        for (let m = 0; m < 24; m++) {
          origin.stockpile[cargo] = 200;
          sim.simulateMonths(1);
          staminaSum += v.stamina ?? 0;
          staminaSamples++;
        }
        const gross = sim.state.metrics.totalRevenue - revBefore;
        const upkeep = sim.state.metrics.totalOperatingPaid - opBefore;
        const net = gross - upkeep;
        const def = VEHICLE_DEFS[vType];
        const monthlyNet = net / 24;
        results.push({
          scenario: terrainKind,
          cargo,
          vType,
          legal: true,
          purchaseCost: def.cost,
          monthlyUpkeep: def.monthlyUpkeep,
          deliveries: sim.state.metrics.totalDeliveries,
          unitsDelivered: sim.state.metrics.totalUnitsDelivered[cargo] ?? 0,
          grossRevenue24m: Number(gross.toFixed(1)),
          upkeepPaid24m: Number(upkeep.toFixed(1)),
          netProfit24m: Number(net.toFixed(1)),
          monthlyNetProfit: Number(monthlyNet.toFixed(2)),
          paybackMonths: monthlyNet > 0 ? Number((def.cost / monthlyNet).toFixed(1)) : null,
          avgStamina: Number((staminaSum / staminaSamples).toFixed(2)),
        });
      }
    }
  }

  // Water roles: barge on 6-hex freshwater river, sailboat on 6-hex saltwater sea
  for (const waterCfg of [
    { vType: 'barge', waterKind: 'river', freshwater: true, cargo: 'food' },
    { vType: 'barge', waterKind: 'river', freshwater: true, cargo: 'stone' },
    { vType: 'sailboat', waterKind: 'sea', freshwater: false, cargo: 'food' },
    { vType: 'sailboat', waterKind: 'sea', freshwater: false, cargo: 'stone' },
  ]) {
    const sim = new GameSimulation(42, 15, { mode: 'peaceful', discovery: 'all', geography: 'legacy' });
    sim.state.playerMoney = 20000;
    sim.state.civTechsUnlocked.push('timber_processing', 'shipcraft');
    sim.state.playerTechsUnlocked.push('timber_bridges', 'wharf_construction', 'coastal_ports', 'sailmaking');
    const city = sim.state.cities[0];
    // Free bank tiles at r=2 (clear of city_hall at (0,0)), connected to city by 2-hex road or direct city delivery via feeder
    const destDock = { q: 0, r: 3 };
    const origDock = { q: 7, r: 3 };
    for (const c of [destDock, origDock]) {
      const t = sim.getTile(c);
      t.water = undefined;
      t.terrain = 'plains';
      t.elevation = 1;
      t.building = 'none';
      t.cityId = undefined;
      t.roadMask = 0;
      t.roadSurface = 'none';
      t.dockEdge = undefined;
      t.dockType = undefined;
    }
    for (let i = 1; i <= 6; i++) {
      const t = sim.getTile({ q: i, r: 3 });
      t.terrain = 'river';
      t.elevation = 0;
      t.building = 'none';
      t.cityId = undefined;
      t.roadMask = 0;
      t.roadSurface = 'none';
      t.dockEdge = undefined;
      t.dockType = undefined;
      t.water = { kind: waterCfg.waterKind, freshwater: waterCfg.freshwater, mask: (i < 6 ? 1 : 0) | (i > 1 ? 8 : 0) };
    }
    sim.invalidateWaterRoutes();

    const buildDock = waterCfg.freshwater
      ? (c, dir) => sim.buildWharf(c, dir)
      : (c, dir) => sim.buildCoastalPort(c, dir);
    const d1 = buildDock(destDock, 0);
    const d2 = buildDock(origDock, 3);
    if (!d1.ok || !d2.ok) {
      results.push({ scenario: waterCfg.waterKind, cargo: waterCfg.cargo, vType: waterCfg.vType, legal: false, reason: `dock:${d1.reason ?? d2.reason}` });
      continue;
    }
    // Add 3-hex cobble feeder from destDock (0,3) -> (0,2) -> (0,1) -> (0,0) city with horse_cart so final terminal payout fires
    const feederPath = [destDock, { q: 0, r: 2 }, { q: 0, r: 1 }, city.center];
    for (const c of feederPath) {
      const t = sim.getTile(c);
      if (t.water) { t.water = undefined; t.terrain = 'plains'; t.elevation = 1; }
    }
    sim.state.playerTechsUnlocked.push('cobblestone_roads');
    const fq = sim.previewRoadRoute(feederPath, 'cobble');
    sim.buildRoadRoute(feederPath, 'cobble', fq.cost);
    const feeder = sim.buyVehicle('horse_cart', destDock).vehicle;
    sim.assignOrder(feeder.id, { origin: destDock, destination: city.center, cargo: waterCfg.cargo, repeat: true });

    const bought = sim.buyVehicle(waterCfg.vType, origDock);
    if (!bought.ok) {
      results.push({ scenario: waterCfg.waterKind, cargo: waterCfg.cargo, vType: waterCfg.vType, legal: false, reason: bought.reason });
      continue;
    }
    const v = bought.vehicle;
    const assigned = sim.assignBargeOrder(v.id, {
      repeat: true,
      stops: [
        { wharf: origDock, load: [waterCfg.cargo], unload: [] },
        { wharf: destDock, load: [], unload: [waterCfg.cargo] },
      ],
    });
    if (!assigned.ok) {
      results.push({ scenario: waterCfg.waterKind, cargo: waterCfg.cargo, vType: waterCfg.vType, legal: false, reason: assigned.reason });
      continue;
    }
    const origTile = sim.getTile(origDock);
    const revBefore = sim.state.metrics.totalRevenue;
    const opBefore = sim.state.metrics.totalOperatingPaid;
    for (let m = 0; m < 24; m++) {
      origTile.stockpile[waterCfg.cargo] = 200;
      sim.simulateMonths(1);
    }
    const gross = v.totalEarned;
    const def = VEHICLE_DEFS[waterCfg.vType];
    const upkeep = v.totalUpkeepPaid;
    const net = gross - upkeep;
    const monthlyNet = net / 24;
    results.push({
      scenario: waterCfg.waterKind,
      cargo: waterCfg.cargo,
      vType: waterCfg.vType,
      legal: true,
      purchaseCost: def.cost,
      monthlyUpkeep: def.monthlyUpkeep,
      deliveries: sim.state.metrics.totalDeliveries,
      unitsDelivered: sim.state.metrics.totalUnitsDelivered[waterCfg.cargo] ?? 0,
      grossRevenue24m: Number(gross.toFixed(1)),
      upkeepPaid24m: Number(upkeep.toFixed(1)),
      netProfit24m: Number(net.toFixed(1)),
      monthlyNetProfit: Number(monthlyNet.toFixed(2)),
      paybackMonths: monthlyNet > 0 ? Number((def.cost / monthlyNet).toFixed(1)) : null,
      avgStamina: 100,
    });
  }

  return results;
}

const roiOnly = process.argv.includes('--roi-only');
const scenarios = [];
let ancientPaths = [];
if (!roiOnly) {
  console.log('Running Stage 10.09 48-scenario 120-month progression & economy audit...');
  for (const size of MAP_SIZES) {
    for (const seed of SEEDS) {
      for (const mode of MODES) {
        for (const stance of STANCES) {
          const row = runScenario(size, seed, mode, stance, 120);
          scenarios.push(row);
          console.log(
            `${row.size.padEnd(6)} seed=${String(row.seed).padEnd(2)} ${row.mode.padEnd(8)} ${row.stance.padEnd(8)} ` +
            `pAge=${row.playerAge}(m${row.playerAncientMonth ?? '-'}) cAge=${row.civAge}(m${row.civAncientMonth ?? '-'}) ` +
            `cargo=${row.lifetimeCargo} cash=${row.playerMoney} net=${row.netOperatingProfit} cities=${row.cities} pop=${row.totalPopulation} err=${row.populationError} (${row.elapsedMs}ms)`
          );
        }
      }
    }
  }

  console.log('\nRunning multiple paths to Ancient on seed 42...');
  ancientPaths = runMultipleAncientPaths();
  for (const p of ancientPaths) {
    console.log(`${p.path}: reached=${p.reachedAncient} month=${p.ancientMonth} cargo=${p.lifetimeCargo} spent=$${p.researchSpent} cash=$${p.cashRemaining}`);
  }
}

console.log('\nRunning comparative transport role & ROI benchmark (24 months)...');
const roi = runTransportRoiComparison();
for (const r of roi) {
  if (!r.legal) {
    console.log(`${r.scenario.padEnd(11)} ${r.cargo.padEnd(5)} ${r.vType.padEnd(10)} ILLEGAL (${r.reason})`);
  } else {
    console.log(
      `${r.scenario.padEnd(11)} ${r.cargo.padEnd(5)} ${r.vType.padEnd(10)} cost=$${String(r.purchaseCost).padEnd(4)} ` +
      `units=${String(r.unitsDelivered).padEnd(4)} gross=$${String(r.grossRevenue24m).padEnd(6)} upkeep=$${String(r.upkeepPaid24m).padEnd(5)} ` +
      `net24m=$${String(r.netProfit24m).padEnd(6)} payback=${r.paybackMonths ?? 'inf'}m stamina=${r.avgStamina}`
    );
  }
}

if (!roiOnly) {
  fs.writeFileSync(
    path.join(OUT_DIR, 'multi-seed-120m.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), seeds: SEEDS, scenarios, ancientPaths }, null, 2)
  );
}
fs.writeFileSync(
  path.join(OUT_DIR, 'transport-roi-24m.json'),
  JSON.stringify({ generatedAt: new Date().toISOString(), roi }, null, 2)
);

const popErrors = scenarios.filter((s) => Math.abs(s.populationError) > 1e-9);
const assistedRuns = scenarios.filter((s) => s.stance === 'assisted');
const assistedAncient = assistedRuns.filter((s) => s.playerAge >= 2);
console.log(`\nSummary: ${scenarios.length} scenarios complete; popErrors=${popErrors.length}; assisted reaching Ancient=${assistedAncient.length}/${assistedRuns.length}`);
