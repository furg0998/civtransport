/** Cargo identity and intrinsic properties. Add ordinary freight here once.
 * See docs/adding-cargo.md for production, destinations, art and tests. */
interface CargoProperties {
  label: string;
  icon: string;
  color: string;
  weight: number;
  basePayPerUnit: number;
  distancePayPerUnitPerHex: number;
  timeProfile: { grace: number; halfLife: number; floor: number };
}

const catalog = {
  food: {
    label: 'Food', icon: '🌾', color: '#d9a441', weight: 2,
    basePayPerUnit: 1.7, distancePayPerUnitPerHex: 0.35,
    timeProfile: { grace: 12, halfLife: 24, floor: .10 },
  },
  wood: {
    label: 'Wood', icon: '🪵', color: '#8f5d38', weight: 3,
    basePayPerUnit: 2.0, distancePayPerUnitPerHex: 0.42,
    timeProfile: { grace: 36, halfLife: 120, floor: .70 },
  },
  stone: {
    label: 'Stone', icon: '🪨', color: '#7d8892', weight: 4,
    basePayPerUnit: 2.5, distancePayPerUnitPerHex: 0.5,
    timeProfile: { grace: 60, halfLife: 240, floor: .85 },
  },
  mail: {
    label: 'Mail', icon: '✉️', color: '#e9dfc8', weight: 1,
    basePayPerUnit: 6.0, distancePayPerUnitPerHex: 0.8,
    timeProfile: { grace: 6, halfLife: 12, floor: .05 },
  },
  planks: { label:'Planks', icon:'🪚', color:'#c79f64', weight:2, basePayPerUnit:3.4, distancePayPerUnitPerHex:.62, timeProfile:{grace:50,halfLife:180,floor:.8} },
  stone_blocks: { label:'Stone Blocks', icon:'🧱', color:'#a3a8a1', weight:4, basePayPerUnit:4.3, distancePayPerUnitPerHex:.7, timeProfile:{grace:60,halfLife:260,floor:.88} },
  copper_ore: { label:'Copper Ore', icon:'🔶', color:'#ae673b', weight:4, basePayPerUnit:3.1, distancePayPerUnitPerHex:.6, timeProfile:{grace:60,halfLife:240,floor:.85} },
  tools: { label:'Tools', icon:'⚒️', color:'#9cacaf', weight:3, basePayPerUnit:5.4, distancePayPerUnitPerHex:.85, timeProfile:{grace:40,halfLife:180,floor:.75} },
  luxury: { label:'Luxury Goods', icon:'💎', color:'#b35fa6', weight:1, basePayPerUnit:7.0, distancePayPerUnitPerHex:1.15, timeProfile:{grace:45,halfLife:160,floor:.7} },
} satisfies Record<string, CargoProperties>;

/** These IDs are persisted in saves. Do not rename or remove without migration. */
export type ResourceKind = keyof typeof catalog;
export type CargoDef = CargoProperties & { kind: ResourceKind };
export const CARGO_KINDS: readonly ResourceKind[] = Object.freeze(Object.keys(catalog) as ResourceKind[]);

/** Mail has destination/provenance restrictions and cannot use ordinary stations. */
export const BULK_CARGO_KINDS = Object.freeze(CARGO_KINDS.filter(c => c !== 'mail'));

/** Fresh, exhaustive record; factory runs separately for each cargo. */
export function cargoRecord<T>(create: (cargo: ResourceKind) => T): Record<ResourceKind, T> {
  const record = {} as Record<ResourceKind, T>;
  for (const cargo of CARGO_KINDS) record[cargo] = create(cargo);
  return record;
}

export function emptyCargoStock(initial: Partial<Record<ResourceKind, number>> = {}): Record<ResourceKind, number> {
  return cargoRecord(c => initial[c] ?? 0);
}

/** Keep historical exports so simulation and UI callers need no parallel edits. */
export const CARGO_DEFS: Record<ResourceKind, CargoDef> = cargoRecord(c => ({ kind: c, ...catalog[c] }));
export const CARGO_WEIGHTS = cargoRecord(c => catalog[c].weight);
export const CARGO_TIME_PROFILES = cargoRecord(c => catalog[c].timeProfile);
export const CARGO_ICONS = cargoRecord(c => catalog[c].icon);

export function producedCargoKinds(tile: { productionRate: Partial<Record<ResourceKind, number>> }): ResourceKind[] {
  return CARGO_KINDS.filter(c => (tile.productionRate[c] ?? 0) > 0);
}

/** Adding freight must not turn missing keys in an old version-1 save into NaN.
 * Do not silently discard unknown cargo IDs from a newer/incompatible save. */
export function restoreCargoStock(value: unknown): Record<ResourceKind, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid saved cargo stock');
  const stock = value as Partial<Record<ResourceKind, number>>;
  for (const [key, amount] of Object.entries(stock)) {
    if (!Object.prototype.hasOwnProperty.call(catalog, key) || typeof amount !== 'number' ||
        !Number.isFinite(amount) || amount < 0) throw new Error('Invalid saved cargo stock: ' + key);
  }
  return emptyCargoStock(stock);
}
