import {
  directionBetween, hexEquals, type ActionResult, type BuildableRoadSurface,
  type GameSimulation, type HexCoord, type RoadRoutePreview,
} from '@civtransport/sim';

/** The only mutable state during planning is this list of selected hexes.
 * Nothing is purchased until confirm() successfully commits the whole route. */
export class RoadPlanner {
  public path: HexCoord[] = [];
  public surface: BuildableRoadSurface = 'dirt';

  constructor(private readonly sim: GameSimulation) {}

  get anchor(): HexCoord | null { return this.path.at(-1) ?? null; }

  start(coord: HexCoord): void { if(this.sim.isDiscovered(coord))this.path = [{ ...coord }]; }

  quote(): RoadRoutePreview { return this.sim.previewRoadRoute(this.path, this.surface); }

  candidate(coord: HexCoord | null): RoadRoutePreview | null {
    if (!coord || !this.anchor || hexEquals(coord, this.anchor)) return null;
    return this.sim.previewRoadRoute([...this.path, coord], this.surface);
  }

  append(coord: HexCoord): ActionResult {
    if(!this.sim.isDiscovered(coord))return {ok:false,reason:'Undiscovered terrain'};
    if (!this.anchor) {
      if (!this.sim.getTile(coord)) return { ok: false, reason: 'Tile out of bounds' };
      this.start(coord);
      return { ok: true, cost: 0 };
    }
    if (directionBetween(this.anchor, coord) < 0) return { ok: false, reason: 'Select an adjacent hex' };
    const quote = this.candidate(coord)!;
    if (!quote.valid) return quote;
    // An unaffordable draft may still be examined, but cannot be confirmed.
    this.path.push({ ...coord });
    return { ok: true, cost: quote.cost };
  }

  setSurface(surface: BuildableRoadSurface): ActionResult {
    if (this.path.length > 1) {
      const quote = this.sim.previewRoadRoute(this.path, surface);
      if (!quote.valid) return quote;
    }
    this.surface = surface;
    return { ok: true };
  }

  undo(): void { if (this.path.length > 1) this.path.pop(); }
  cancel(): void { this.path = []; }

  confirm(expectedCost: number): ActionResult {
    const result = this.sim.buildRoadRoute(this.path, this.surface, expectedCost);
    if (result.ok) this.cancel();
    return result;
  }
}
