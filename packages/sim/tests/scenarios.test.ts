import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAP_RADIUS,
  FIXED_PLACEMENTS,
  generateWorld,
  edgeTraversalCost,
  GameSimulation,
  hexDistance,
  hexKey,
  riverCorridor,
  hasEdge,
  hexNeighbor,
  oppositeDir,
  type HexCoord,
  type VehicleKind,
} from '../src/index.js';

function buildPath(sim: GameSimulation, coords: HexCoord[]): number {
  let totalCost = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    const res = sim.connectHexes(coords[i], coords[i + 1]);
    expect(res.ok, `Failed connecting ${JSON.stringify(coords[i])} -> ${JSON.stringify(coords[i + 1])}: ${res.reason}`).toBe(true);
    totalCost += res.cost ?? 0;
  }
  return totalCost;
}

describe('Branch 2: Simulation Variables, Economy & Tech Tree Scenarios', () => {
  it('Scenario A: Civilisation develops independently without any player input', () => {
    const sim = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy',legacySettlement:true});
    const startPop = sim.state.cities[0].population;
    const startHouses = sim.state.cities[0].houseCount;

    // Simulate 12 game years (144 months) with zero player intervention
    sim.simulateMonths(144);

    const capital = sim.state.cities[0];
    expect(capital.population).toBeGreaterThan(startPop);
    expect(capital.houseCount).toBeGreaterThanOrEqual(startHouses);
    expect(sim.state.civTechsUnlocked.length).toBeGreaterThanOrEqual(1);
    expect(sim.state.playerMoney).toBe(420); // Untouched
    expect(sim.state.metrics.totalDeliveries).toBe(0);
  });

  it('Scenario B: Player delivering Food, Wood & Stone accelerates city growth, triggers new settlements, and turns a healthy profit', () => {
    // Baseline without player
    const baseline = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy',legacySettlement:true});
    baseline.simulateMonths(120); // 10 game years

    // Player-assisted run
    const assisted = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy',legacySettlement:true});

    // Connect Capital (0,0) -> Farm (-3,1)
    buildPath(assisted, [
      { q: 0, r: 0 },
      { q: -1, r: 0 },
      { q: -2, r: 1 },
      { q: -3, r: 1 },
    ]);

    // Connect Capital (0,0) -> Lumber Camp (-1,-3)
    buildPath(assisted, [
      { q: 0, r: 0 },
      { q: 0, r: -1 },
      { q: 0, r: -2 },
      { q: -1, r: -2 },
      { q: -1, r: -3 },
    ]);

    // Connect Capital (0,0) -> Quarry (3,-2)
    buildPath(assisted, [
      { q: 0, r: 0 },
      { q: 1, r: 0 },
      { q: 2, r: -1 },
      { q: 3, r: -2 },
    ]);

    // Buy 3 pack donkeys for food, wood, stone
    const dFood = assisted.buyVehicle('donkey', { q: 0, r: 0 });
    const dWood = assisted.buyVehicle('donkey', { q: 0, r: 0 });
    expect(dFood.ok && dFood.vehicle).toBeTruthy();
    expect(dWood.ok && dWood.vehicle).toBeTruthy();

    expect(
      assisted.assignOrder(dFood.vehicle!.id, {
        origin: { q: -3, r: 1 },
        destination: { q: 0, r: 0 },
        cargo: 'food',
        repeat: true,
      }).ok
    ).toBe(true);

    expect(
      assisted.assignOrder(dWood.vehicle!.id, {
        origin: { q: -1, r: -3 },
        destination: { q: 0, r: 0 },
        cargo: 'wood',
        repeat: true,
      }).ok
    ).toBe(true);

    // Run 12 months to earn initial revenue, then add stone donkey
    assisted.simulateMonths(12);
    const dStone = assisted.buyVehicle('donkey', { q: 0, r: 0 });
    expect(dStone.ok && dStone.vehicle).toBeTruthy();
    expect(
      assisted.assignOrder(dStone.vehicle!.id, {
        origin: { q: 3, r: -2 },
        destination: { q: 0, r: 0 },
        cargo: 'stone',
        repeat: true,
      }).ok
    ).toBe(true);

    // Finish 10 game years total
    assisted.simulateMonths(108);

    const basePop = baseline.state.cities.reduce((s, c) => s + c.population, 0);
    const assistedPop = assisted.state.cities.reduce((s, c) => s + c.population, 0);

    expect(assistedPop).toBeGreaterThan(basePop);
    expect(assisted.getProsperityScore()).toBeGreaterThan(baseline.getProsperityScore());
    expect(assisted.state.cities.length).toBeGreaterThanOrEqual(2); // New settlement founded!
    expect(assisted.state.metrics.totalUnitsDelivered.food).toBeGreaterThan(0);
    expect(assisted.state.metrics.totalUnitsDelivered.wood).toBeGreaterThan(0);
    expect(assisted.state.metrics.totalUnitsDelivered.stone).toBeGreaterThan(0);
    // Player should be solidly profitable over 10 years
    expect(assisted.state.playerMoney).toBeGreaterThan(1000);
  });

  it('Scenario C: neutral-weight legacy comparison (Runner, Donkey, Horse, Horse & Cart) pays back profitably', () => {
    const kinds: VehicleKind[] = ['runner', 'donkey', 'horse', 'horse_cart'];
    const results: Record<string, { trips: number; revenue: number; net: number }> = {};

    for (const kind of kinds) {
      const sim = new GameSimulation(42,DEFAULT_MAP_RADIUS,{discovery:'all',geography:'legacy',legacySettlement:true,neutralWeights:true,legacyPayout:true});
      // Connect Capital (0,0) -> Farm (-3,1) over plains
      buildPath(sim, [
        { q: 0, r: 0 },
        { q: -1, r: 0 },
        { q: -2, r: 1 },
        { q: -3, r: 1 },
      ]);

      const buy = sim.buyVehicle(kind, { q: 0, r: 0 });
      expect(buy.ok && buy.vehicle).toBeTruthy();

      const assign = sim.assignOrder(buy.vehicle!.id, {
        origin: { q: -3, r: 1 },
        destination: { q: 0, r: 0 },
        cargo: 'food',
        repeat: true,
      });
      expect(assign.ok).toBe(true);

      // Run 24 game months (2 years)
      sim.simulateMonths(24);
      const v = buy.vehicle!;
      const net = v.totalEarned - v.purchaseCost - v.totalUpkeepPaid;
      results[kind] = { trips: v.tripsCompleted, revenue: v.totalEarned, net };

      expect(v.tripsCompleted).toBeGreaterThan(0);
      expect(net).toBeGreaterThan(0);
    }

    // Carts should earn more total revenue on flat plains than a single runner
    expect(results.horse_cart.revenue).toBeGreaterThan(results.runner.revenue);
  });

  it('Scenario D: Tech tree effects (Pack Saddles, Cobblestone Roads on mountains, Granaries resilience cap)', () => {
    const sim = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy',legacySettlement:true});
    sim.state.playerMoney = 1200;

    // Build a mountain road to (4,-2) which is guaranteed mountain in worldgen
    buildPath(sim, [
      { q: 0, r: 0 },
      { q: 1, r: 0 },
      { q: 2, r: -1 },
      { q: 3, r: -2 },
      { q: 4, r: -2 },
    ]);

    // Donkey can route over dirt mountain road; Horse & Cart cannot yet
    const donkeyRoute = sim.previewRoute({ q: 0, r: 0 }, { q: 4, r: -2 }, 'donkey');
    const cartRouteBefore = sim.previewRoute({ q: 0, r: 0 }, { q: 4, r: -2 }, 'horse_cart');
    expect(donkeyRoute).not.toBeNull();
    expect(cartRouteBefore).toBeNull();

    // Research Pack Saddles -> Donkey capacity increases by 30%
    const capBefore = sim.getVehicleCapacity('donkey');
    sim.state.metrics.totalUnitsDelivered.wood=100; // prior terminal deliveries for research fixture
    expect(sim.researchPlayerTech('pack_saddles').ok).toBe(true);
    expect(sim.getVehicleCapacity('donkey')).toBeGreaterThan(capBefore);

    // Research Cobblestone Roads & upgrade the mountain tile -> Cart can now traverse it!
    sim.state.playerTechsUnlocked.push('timber_bridges','surveying','warehousing');
    expect(sim.researchPlayerTech('cobblestone_roads').ok).toBe(true);
    expect(sim.upgradeRoadToCobble({ q: 4, r: -2 }).ok).toBe(true);
    const cartRouteAfter = sim.previewRoute({ q: 0, r: 0 }, { q: 4, r: -2 }, 'horse_cart');
    expect(cartRouteAfter).not.toBeNull();

    // Sponsor Civ Tech until Granaries unlocks -> resilience cap jumps from 6 to 12
    expect(sim.state.cities[0].foodResilienceCap).toBe(6);
    sim.sponsorCivTech();
    sim.sponsorCivTech();
    sim.simulateMonths(1);
    expect(sim.hasCivTech('granaries')).toBe(true);
    expect(sim.state.cities[0].foodResilienceCap).toBe(12);
  });

  it('Scenario E: 6-bit hex road connectivity always agrees across neighboring tiles', () => {
    const sim = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy',legacySettlement:true});
    buildPath(sim, [
      { q: 0, r: 0 },
      { q: 1, r: 0 },
      { q: 2, r: -1 },
      { q: 3, r: -2 },
    ]);
    sim.simulateMonths(36);

    for (const tile of sim.state.tiles.values()) {
      for (let dir = 0; dir < 6; dir++) {
        if (hasEdge(tile.roadMask, dir)) {
          const neighbor = sim.getTile(hexNeighbor(tile, dir));
          expect(neighbor).toBeDefined();
          expect(hasEdge(neighbor!.roadMask, oppositeDir(dir))).toBe(true);
        }
      }
    }
  });

  it('Scenario F: Terrain road restrictions and speed tiers (Donkey Trail vs Dirt Road vs Cobblestone Road)', () => {
    const sim = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy',legacySettlement:true});
    sim.state.playerMoney = 1500;

    // Build Dirt Road up to quarry (3,-2)
    buildPath(sim, [
      { q: 0, r: 0 },
      { q: 1, r: 0 },
      { q: 2, r: -1 },
      { q: 3, r: -2 },
    ]);

    // Mountain (4,-2) blocks Dirt Road, but allows Donkey Trail
    const dirtOnMountain = sim.connectHexes({ q: 3, r: -2 }, { q: 4, r: -2 }, false, 'dirt');
    expect(dirtOnMountain.ok).toBe(false);

    const trailOnMountain = sim.connectHexes({ q: 3, r: -2 }, { q: 4, r: -2 }, false, 'trail');
    expect(trailOnMountain.ok).toBe(true);
    expect(sim.getTile({ q: 4, r: -2 })!.roadSurface).toBe('trail');

    // Upgrading mountain trail to Dirt Road is blocked
    expect(sim.upgradeRoad({ q: 4, r: -2 }, 'dirt').ok).toBe(false);

    // Donkey Trail on plains blocks Horse & Cart but allows Donkey
    expect(sim.connectHexes({ q: 0, r: 0 }, { q: 0, r: 1 }, false, 'trail').ok).toBe(true);
    expect(sim.getTile({ q: 0, r: 1 })!.roadSurface).toBe('trail');
    expect(sim.previewRoute({ q: 0, r: 0 }, { q: 0, r: 1 }, 'donkey')).not.toBeNull();
    expect(sim.previewRoute({ q: 0, r: 0 }, { q: 0, r: 1 }, 'horse_cart')).toBeNull();

    // Speed hierarchy on same plains tile: trail (slowest) -> dirt -> cobble (fastest)
    const fromTile = sim.getTile({ q: 0, r: 0 })!;
    const plainsTile = sim.getTile({ q: 0, r: 1 })!;
    const trailCost = edgeTraversalCost(fromTile, plainsTile, 'donkey', sim.state.playerTechsUnlocked);

    expect(sim.upgradeRoad({ q: 0, r: 1 }, 'dirt').ok).toBe(true);
    expect(sim.previewRoute({ q: 0, r: 0 }, { q: 0, r: 1 }, 'horse_cart')).not.toBeNull();
    const dirtCost = edgeTraversalCost(fromTile, plainsTile, 'donkey', sim.state.playerTechsUnlocked);

    sim.state.metrics.totalUnitsDelivered.wood=100; // prior terminal deliveries for research fixture
    expect(sim.researchPlayerTech('pack_saddles').ok).toBe(true);
    sim.state.playerTechsUnlocked.push('timber_bridges','surveying','warehousing');
    expect(sim.researchPlayerTech('cobblestone_roads').ok).toBe(true);
    expect(sim.upgradeRoad({ q: 0, r: 1 }, 'cobble').ok).toBe(true);
    const cobbleCost = edgeTraversalCost(fromTile, plainsTile, 'donkey', sim.state.playerTechsUnlocked);

    expect(trailCost).toBeGreaterThan(dirtCost);
    expect(dirtCost).toBeGreaterThan(cobbleCost);

    // Chaining across an already-connected mountain trail link in Dirt Road mode succeeds at $0
    const chainExisting = sim.connectHexes({ q: 3, r: -2 }, { q: 4, r: -2 }, false, 'dirt');
    expect(chainExisting.ok).toBe(true);
    expect(chainExisting.cost).toBe(0);

    // Connecting into an existing Cobblestone Road on a mountain from an adjacent plains tile works symmetrically
    expect(sim.upgradeRoad({ q: 4, r: -2 }, 'cobble').ok).toBe(true);
    const dirtIntoWidePass = sim.connectHexes({ q: 4, r: -1 }, { q: 4, r: -2 }, false, 'dirt');
    expect(dirtIntoWidePass.ok).toBe(true);
    expect(sim.getTile({ q: 4, r: -2 })!.roadSurface).toBe('cobble');
    expect(sim.getTile({ q: 4, r: -1 })!.roadSurface).toBe('dirt');

    // Extending from an existing trail with a higher grade does not upgrade the starting tile for free
    expect(sim.connectHexes({ q: 0, r: 1 }, { q: 0, r: 2 }, false, 'trail').ok).toBe(true);
    expect(sim.getTile({ q: 0, r: 2 })!.roadSurface).toBe('trail');
    expect(sim.connectHexes({ q: 0, r: 2 }, { q: 1, r: 2 }, false, 'dirt').ok).toBe(true);
    expect(sim.getTile({ q: 0, r: 2 })!.roadSurface).toBe('trail');
    expect(sim.getTile({ q: 1, r: 2 })!.roadSurface).toBe('dirt');

    // Cart orders reject pickups located on a Donkey Trail beside a cart road
    expect(sim.buildStation({ q: 0, r: 2 }).ok).toBe(true);
    const cart = sim.buyVehicle('horse_cart', { q: 0, r: 0 });
    expect(cart.ok).toBe(true);
    expect(
      sim.assignOrder(cart.vehicle!.id, {
        origin: { q: 0, r: 2 },
        destination: { q: 0, r: 0 },
        cargo: 'wood',
      }).ok
    ).toBe(false);

    // Station on marsh uses terrain default ('trail') and unroaded plains station accepts first trail
    expect(sim.buildStation({ q: -1, r: 3 }).ok).toBe(true);
    expect(sim.getTile({ q: -1, r: 3 })!.roadSurface).toBe('trail');
    expect(sim.buildStation({ q: 1, r: 1 }).ok).toBe(true);
    expect(sim.connectHexes({ q: 0, r: 1 }, { q: 1, r: 1 }, false, 'trail').ok).toBe(true);
    expect(sim.getTile({ q: 1, r: 1 })!.roadSurface).toBe('trail');
  });

  it('World scale: default radius-15 map is deterministic with a continuous one-hex river channel', () => {
    const sim = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy',legacySettlement:true});
    const R = DEFAULT_MAP_RADIUS;
    expect(R).toBe(15);
    expect(sim.state.radius).toBe(R);
    expect(sim.state.tiles.size).toBe(3 * R * (R + 1) + 1);

    const river = riverCorridor().filter((c) => hexDistance(c, { q: 0, r: 0 }) <= R);
    expect(river.length).toBeGreaterThanOrEqual(2 * R);
    for (let i = 0; i < river.length; i++) {
      expect(sim.getTile(river[i])!.terrain).toBe('river');
      if (i > 0) expect(hexDistance(river[i - 1], river[i])).toBe(1);
    }
    // River spans the map edge to edge
    expect(hexDistance(river[0], { q: 0, r: 0 })).toBe(R);
    expect(hexDistance(river[river.length - 1], { q: 0, r: 0 })).toBe(R);
    // Capital surroundings stay dry
    for (const c of river) expect(hexDistance(c, { q: 0, r: 0 })).toBeGreaterThan(3);

    const again = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy',legacySettlement:true});
    for (const [key, tile] of sim.state.tiles) {
      const other = again.state.tiles.get(key)!;
      expect(other.terrain).toBe(tile.terrain);
      expect(other.building).toBe(tile.building);
      expect(other.decorSeed).toBe(tile.decorSeed);
    }
    expect(again.state.tiles.get(hexKey({ q: 0, r: 0 }))!.building).toBe('city_hall');
  });

  it('World scale: every fixed resource site and terrain feature survives the river carve', () => {
    const sim = new GameSimulation(42,undefined,{discovery:'all',geography:'legacy',legacySettlement:true});
    const riverKeys = new Set(riverCorridor().map(hexKey));
    const expectedProduction = { farm: 'food', lumber_camp: 'wood', quarry: 'stone' } as const;

    for (const p of FIXED_PLACEMENTS) {
      expect(riverKeys.has(hexKey(p.coord)), `${hexKey(p.coord)} overlaps the river`).toBe(false);
      const tile = sim.getTile(p.coord);
      expect(tile, `${hexKey(p.coord)} missing`).toBeDefined();
      expect(tile!.terrain, hexKey(p.coord)).toBe(p.terrain);
      expect(tile!.building, hexKey(p.coord)).toBe(p.building);
      if (p.building === 'farm' || p.building === 'lumber_camp' || p.building === 'quarry') {
        const res = expectedProduction[p.building];
        expect(tile!.productionRate[res] ?? 0, hexKey(p.coord)).toBeGreaterThan(0);
        expect(tile!.stockpile[res], hexKey(p.coord)).toBeGreaterThan(0);
      }
    }

    // Relocated sites from the 00b review: riverside lumber camp and southern reed marsh
    const lumber = sim.getTile({ q: 10, r: -8 })!;
    expect(lumber.terrain).toBe('forest');
    expect(lumber.building).toBe('lumber_camp');
    expect(lumber.productionRate.wood).toBeGreaterThan(0);
    expect(lumber.stockpile.wood).toBeGreaterThan(0);
    expect(sim.getTile({ q: 0, r: 9 })!.terrain).toBe('marsh');
    expect(sim.getTile({ q: 9, r: -8 })!.terrain).toBe('river');
    expect(sim.getTile({ q: 0, r: 8 })!.terrain).toBe('river');

    const counts = { farm: 0, lumber_camp: 0, quarry: 0, marsh: 0 };
    for (const p of FIXED_PLACEMENTS) {
      if (p.building in counts) counts[p.building as keyof typeof counts]++;
      if (p.terrain === 'marsh') counts.marsh++;
    }
    expect(counts).toEqual({ farm: 7, lumber_camp: 6, quarry: 5, marsh: 6 });

    // Smaller maps drop out-of-range placements but never throw on river overlap
    expect(() => generateWorld(42, 8)).not.toThrow();
  });
});
