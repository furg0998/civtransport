import type { TechDefinition, TechId, TechTrack, TechAge, TechBranch, SimState } from './types.js';

/** The one nation shares all knowledge. There is no research state on a City. */
export const TECH_AGES = ['Early Settlement', 'Ancient', 'Classical', 'Medieval', 'Industrial', 'Modern'] as const;
export const TECH_BRANCHES = {
  player: ['transport','infrastructure','enterprise'],
  civ: ['agriculture','industry','civilisation'],
} as const;
export const BRANCH_LABELS: Record<TechBranch,string> = {
  transport:'Transport', infrastructure:'Infrastructure', enterprise:'Enterprise',
  agriculture:'Agriculture & resources', industry:'Industry', civilisation:'Civilisation',
};
const CIV_LEGACY: TechDefinition[] = [
  {
    id: 'granaries', age: 1, branch: 'agriculture', minCargo: 0, core: true, availability: 'implemented', effect: 'granaries', icon: 'food',
    track: 'civ',
    name: 'Granaries',
    description: '+6 months food resilience cap & +15% local farm yield.',
    cost: 55,
    prerequisites: [],
  },
  {
    id: 'forestry', age: 1, branch: 'agriculture', minCargo: 0, core: true, availability: 'implemented', effect: 'forestry', icon: 'wood',
    track: 'civ',
    name: 'Managed Forestry',
    description: '+35% wood output from lumber camps.',
    cost: 70,
    prerequisites: [],
  },
  {
    id: 'masonry', age: 1, branch: 'industry', minCargo: 0, core: true, availability: 'implemented', effect: 'masonry', icon: 'stone',
    track: 'civ',
    name: 'Stone Masonry',
    description: '+35% stone output from quarries & +25% city build speed.',
    cost: 95,
    prerequisites: ['forestry'],
  },
  {
    id: 'urban_planning', age: 2, branch: 'civilisation', minCargo: 0, core: true, availability: 'implemented', effect: 'urban_planning', icon: 'house',
    track: 'civ',
    name: 'Urban Planning',
    description: '+3 housing per house & +40% faster new settlement founding.',
    cost: 120,
    prerequisites: ['granaries', 'masonry'],
  },
  {
    id: 'metallurgy', age: 2, branch: 'industry', minCargo: 0, core: true, availability: 'implemented', effect: 'metallurgy', icon: 'stone',
    track: 'civ',
    name: 'Early Metallurgy',
    description: '+25% city wealth generation & unlocks future industrial era.',
    cost: 160,
    prerequisites: ['masonry'],
  },
];

const PLAYER_LEGACY: TechDefinition[] = [
  {
    id: 'pack_saddles', age: 1, branch: 'transport', minCargo: 12, core: true, availability: 'implemented', effect: 'pack_saddles', icon: 'pack',
    track: 'player',
    name: 'Pack Saddles',
    description: '+30% cargo capacity for Donkeys & Pack Horses.',
    cost: 120,
    prerequisites: [],
  },
  {
    id: 'timber_bridges', age: 1, branch: 'infrastructure', minCargo: 20, core: true, availability: 'implemented', effect: 'timber_bridges', icon: 'wood',
    track: 'player',
    name: 'Timber Bridges',
    description: '-40% river bridge cost & +20% speed over bridges.',
    cost: 140,
    prerequisites: [],
  },
  {
    id: 'cobblestone_roads', age: 2, branch: 'infrastructure', minCargo: 60, core: true, availability: 'implemented', effect: 'cobblestone_roads', icon: 'stone',
    track: 'player',
    name: 'Cobblestone Roads',
    description: 'Upgrade dirt roads to cobblestone (+40% speed, carts cross mountains/marsh).',
    cost: 180,
    prerequisites: ['pack_saddles'],
  },
  {
    id: 'reinforced_axles', age: 2, branch: 'transport', minCargo: 100, core: true, availability: 'implemented', effect: 'reinforced_axles', icon: 'cart',
    track: 'player',
    name: 'Reinforced Cart Axles',
    description: '+35% Horse & Cart capacity & -25% cart upkeep.',
    cost: 240,
    prerequisites: ['cobblestone_roads'],
  },
  {
    id: 'waystation_network', age: 2, branch: 'enterprise', minCargo: 80, core: true, availability: 'implemented', effect: 'waystation_network', icon: 'wood',
    track: 'player',
    name: 'Waystation Network',
    description: 'Stations grant +20% delivery payout & 40% faster loading.',
    cost: 260,
    prerequisites: ['timber_bridges'],
  },
];


const additions: TechDefinition[] = [
  { id: "wheelmaking", track: "player", age: 1, branch: "transport", name: "Wheelmaking", description: "Existing carts are available from the start.", prerequisites: [], cost: 0, minCargo: 0, core: false, availability: "starter", icon: "cart" },
  { id: "animal_harnesses", track: "player", age: 1, branch: "transport", name: "Animal Harnesses", description: "Existing pack animals and carts.", prerequisites: [], cost: 0, minCargo: 0, core: false, availability: "starter", icon: "pack" },
  { id: "cargo_baskets", track: "player", age: 1, branch: "transport", name: "Cargo Baskets", description: "+2 capacity for light runner cargo.", prerequisites: [], cost: 95, minCargo: 16, core: true, availability: "implemented", effect: "cargo_baskets", icon: "pack" },
  { id: "animal_husbandry", track: "player", age: 1, branch: "transport", name: "Animal Husbandry", description: "25% less loaded fatigue on pack horses.", prerequisites: [], cost: 125, minCargo: 30, core: true, availability: "implemented", effect: "animal_husbandry", icon: "pack" },
  { id: "road_grading", track: "player", age: 1, branch: "infrastructure", name: "Road Grading", description: "Existing dirt roads.", prerequisites: [], cost: 0, minCargo: 0, core: false, availability: "starter", icon: "stone" },
  { id: "surveying", track: "player", age: 1, branch: "enterprise", name: "Surveying", description: "Paid player exploration.", prerequisites: [], cost: 100, minCargo: 15, core: true, availability: "implemented", effect: "surveying", icon: "mail" },
  { id: "forest_planting", track: "player", age: 1, branch: "enterprise", name: "Forest Planting", description: "Plant and grow forests.", prerequisites: [], cost: 85, minCargo: 25, core: false, availability: "implemented", effect: "forest_planting", icon: "wood" },
  { id: "warehousing", track: "player", age: 1, branch: "enterprise", name: "Warehousing", description: "Expand station storage.", prerequisites: [], cost: 115, minCargo: 25, core: true, availability: "implemented", effect: "warehousing", icon: "house" },
  { id: "handcarts", track: "player", age: 2, branch: "transport", name: "Handcarts", description: "Affordable human-powered handcart.", prerequisites: ["wheelmaking"], cost: 140, minCargo: 50, core: true, availability: "implemented", effect: "handcarts", icon: "cart" },
  { id: "sailmaking", track: "player", age: 2, branch: "transport", name: "Sailmaking", description: "Coastal cargo sailboat.", prerequisites: ["shipcraft"], cost: 200, minCargo: 100, core: false, availability: "implemented", effect: "sailmaking", icon: "wood" },
  { id: "structural_carpentry", track: "player", age: 2, branch: "infrastructure", name: "Structural Carpentry", description: "Reinforce foot bridges for cart traffic.", prerequisites: ["timber_bridges", "timber_processing"], cost: 190, minCargo: 85, core: true, availability: "implemented", effect: "structural_carpentry", icon: "wood" },
  { id: "wharf_construction", track: "player", age: 2, branch: "infrastructure", name: "Wharf Construction", description: "Larger freshwater wharves.", prerequisites: ["timber_bridges"], cost: 180, minCargo: 85, core: false, availability: "implemented", effect: "wharf_construction", icon: "wood" },
  { id: "coastal_ports", track: "player", age: 2, branch: "infrastructure", name: "Coastal Ports", description: "Saltwater docks.", prerequisites: ["wharf_construction", "shipcraft"], cost: 220, minCargo: 100, core: false, availability: "implemented", effect: "coastal_ports", icon: "wood" },
  { id: "industrial_enterprise", track: "player", age: 2, branch: "enterprise", name: "Industrial Enterprise", description: "Fund sawmills.", prerequisites: ["warehousing", "timber_processing"], cost: 190, minCargo: 80, core: true, availability: "implemented", effect: "industrial_enterprise", icon: "house" },
  { id: "prospecting", track: "player", age: 2, branch: "enterprise", name: "Prospecting", description: "Survey known copper deposits.", prerequisites: ["surveying"], cost: 120, minCargo: 60, core: false, availability: "implemented", effect: "prospecting", icon: "stone" },
  { id: "commercial_farming", track: "player", age: 2, branch: "enterprise", name: "Commercial Farming", description: "Fund farms.", prerequisites: ["industrial_enterprise"], cost: 150, minCargo: 90, core: false, availability: "implemented", effect: "commercial_farming", icon: "food" },
  { id: "quarrying_rights", track: "player", age: 2, branch: "enterprise", name: "Quarrying Rights", description: "Fund quarries.", prerequisites: ["industrial_enterprise"], cost: 160, minCargo: 95, core: false, availability: "implemented", effect: "quarrying_rights", icon: "stone" },
  { id: "cultivation", track: "civ", age: 1, branch: "agriculture", name: "Cultivation", description: "Existing farms.", prerequisites: [], cost: 0, minCargo: 0, core: false, availability: "starter", icon: "food" },
  { id: "woodcutting", track: "civ", age: 1, branch: "agriculture", name: "Woodcutting", description: "Existing lumber camps.", prerequisites: [], cost: 0, minCargo: 0, core: false, availability: "starter", icon: "wood" },
  { id: "stone_extraction", track: "civ", age: 1, branch: "agriculture", name: "Stone Extraction", description: "Existing quarries.", prerequisites: [], cost: 0, minCargo: 0, core: false, availability: "starter", icon: "stone" },
  { id: "fishing", track: "civ", age: 1, branch: "agriculture", name: "Fishing", description: "Food-producing fisheries near freshwater.", prerequisites: [], cost: 65, minCargo: 0, core: false, availability: "implemented", effect: "fishing", icon: "food" },
  { id: "craftsmanship", track: "civ", age: 1, branch: "industry", name: "Craftsmanship", description: "Existing workshops.", prerequisites: [], cost: 0, minCargo: 0, core: false, availability: "starter", icon: "house" },
  { id: "settlement_organisation", track: "civ", age: 1, branch: "civilisation", name: "Settlement Organisation", description: "Existing town halls.", prerequisites: [], cost: 0, minCargo: 0, core: false, availability: "starter", icon: "house" },
  { id: "exploration", track: "civ", age: 1, branch: "civilisation", name: "Exploration", description: "Existing city adventurers.", prerequisites: [], cost: 0, minCargo: 0, core: false, availability: "starter", icon: "mail" },
  { id: "settlement_expansion", track: "civ", age: 1, branch: "civilisation", name: "Settlement Expansion", description: "Existing city settlers.", prerequisites: [], cost: 0, minCargo: 0, core: false, availability: "starter", icon: "house" },
  { id: "writing", track: "civ", age: 1, branch: "civilisation", name: "Writing", description: "+15% national research rate.", prerequisites: ["settlement_organisation"], cost: 80, minCargo: 0, core: true, availability: "implemented", effect: "writing", icon: "mail" },
  { id: "irrigation", track: "civ", age: 2, branch: "agriculture", name: "Irrigation", description: "+25% farm output near freshwater.", prerequisites: ["cultivation", "granaries"], cost: 105, minCargo: 0, core: true, availability: "implemented", effect: "irrigation", icon: "food" },
  { id: "mineral_extraction", track: "civ", age: 2, branch: "agriculture", name: "Mineral Extraction", description: "Copper mines on local deposits.", prerequisites: ["stone_extraction"], cost: 100, minCargo: 0, core: true, availability: "implemented", effect: "mineral_extraction", icon: "stone" },
  { id: "luxury_gathering", track: "civ", age: 2, branch: "agriculture", name: "Luxury Gathering", description: "Regional luxury producers.", prerequisites: ["cultivation"], cost: 110, minCargo: 0, core: false, availability: "implemented", effect: "luxury_gathering", icon: "food" },
  { id: "timber_processing", track: "civ", age: 2, branch: "industry", name: "Timber Processing", description: "Sawmills convert 2 wood into 1 plank.", prerequisites: ["craftsmanship"], cost: 105, minCargo: 0, core: true, availability: "implemented", effect: "timber_processing", icon: "wood" },
  { id: "stone_cutting", track: "civ", age: 2, branch: "industry", name: "Stone Cutting", description: "Stone cutters convert 2 stone into 1 block.", prerequisites: ["masonry"], cost: 110, minCargo: 0, core: true, availability: "implemented", effect: "stone_cutting", icon: "stone" },
  { id: "metalworking", track: "civ", age: 2, branch: "industry", name: "Metalworking", description: "Metalworks convert 2 copper ore and 1 wood into 1 tool.", prerequisites: ["metallurgy", "mineral_extraction"], cost: 165, minCargo: 0, core: true, availability: "implemented", effect: "metalworking", icon: "stone" },
  { id: "shipcraft", track: "civ", age: 2, branch: "industry", name: "Shipcraft", description: "National maritime know-how.", prerequisites: ["timber_processing"], cost: 155, minCargo: 0, core: false, availability: "implemented", effect: "shipcraft", icon: "wood" },
  { id: "markets", track: "civ", age: 2, branch: "civilisation", name: "Markets", description: "Finite luxury demand and prosperity bonus.", prerequisites: ["settlement_organisation"], cost: 100, minCargo: 0, core: false, availability: "implemented", effect: "markets", icon: "food" },
  { id: "permanent_housing", track: "civ", age: 2, branch: "civilisation", name: "Permanent Housing", description: "In-place housing improvements.", prerequisites: ["urban_planning", "timber_processing"], cost: 155, minCargo: 0, core: true, availability: "implemented", effect: "permanent_housing", icon: "house" },
  { id: "public_works", track: "civ", age: 2, branch: "civilisation", name: "Public Works", description: "Autonomous public cobblestone streets.", prerequisites: ["urban_planning", "stone_cutting"], cost: 140, minCargo: 0, core: true, availability: "implemented", effect: "public_works", icon: "stone" },
  { id: "improved_hulls", track: "player", age: 3, branch: "transport", name: "Improved Hulls", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "spoked_wheels", track: "player", age: 3, branch: "transport", name: "Spoked Wheels", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "shipbuilding", track: "player", age: 3, branch: "transport", name: "Shipbuilding", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "arch_construction", track: "player", age: 3, branch: "infrastructure", name: "Arch Construction", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "mountain_engineering", track: "player", age: 3, branch: "infrastructure", name: "Mountain Engineering", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "harbour_engineering", track: "player", age: 3, branch: "infrastructure", name: "Harbour Engineering", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "cartography", track: "player", age: 3, branch: "enterprise", name: "Cartography", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "commercial_mining", track: "player", age: 3, branch: "enterprise", name: "Commercial Mining", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "trade_agreements", track: "player", age: 3, branch: "enterprise", name: "Trade Agreements", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "advanced_rigging", track: "player", age: 4, branch: "transport", name: "Advanced Rigging", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "canals", track: "player", age: 4, branch: "infrastructure", name: "Canals", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "long_bridges", track: "player", age: 4, branch: "infrastructure", name: "Long Bridges", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "maritime_exploration", track: "player", age: 4, branch: "enterprise", name: "Maritime Exploration", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "logistics_management", track: "player", age: 4, branch: "enterprise", name: "Logistics Management", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "steam_power", track: "player", age: 5, branch: "transport", name: "Steam Power", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "railway_engineering", track: "player", age: 5, branch: "infrastructure", name: "Railway Engineering", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "steel_construction", track: "player", age: 5, branch: "infrastructure", name: "Steel Construction", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "industrial_investment", track: "player", age: 5, branch: "enterprise", name: "Industrial Investment", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "combustion_engines", track: "player", age: 6, branch: "transport", name: "Combustion Engines", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "highway_engineering", track: "player", age: 6, branch: "infrastructure", name: "Highway Engineering", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "advanced_logistics", track: "player", age: 6, branch: "enterprise", name: "Advanced Logistics", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "livestock", track: "civ", age: 3, branch: "agriculture", name: "Livestock", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "improved_agriculture", track: "civ", age: 3, branch: "agriculture", name: "Improved Agriculture", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "deep_mining", track: "civ", age: 3, branch: "agriculture", name: "Deep Mining", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "pottery", track: "civ", age: 3, branch: "industry", name: "Pottery", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "bronze_working", track: "civ", age: 3, branch: "industry", name: "Bronze Working", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "ironworking", track: "civ", age: 3, branch: "industry", name: "Ironworking", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "textile_production", track: "civ", age: 3, branch: "industry", name: "Textile Production", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "shipyards", track: "civ", age: 3, branch: "industry", name: "Shipyards", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "architecture", track: "civ", age: 3, branch: "civilisation", name: "Architecture", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "education", track: "civ", age: 3, branch: "civilisation", name: "Education", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "military_organisation", track: "civ", age: 3, branch: "civilisation", name: "Military Organisation", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: false, availability: "planned", icon: "stone", conflictOnly: true },
  { id: "crop_rotation", track: "civ", age: 4, branch: "agriculture", name: "Crop Rotation", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "water_power", track: "civ", age: 4, branch: "industry", name: "Water Power", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "papermaking", track: "civ", age: 4, branch: "industry", name: "Papermaking", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "municipal_government", track: "civ", age: 4, branch: "civilisation", name: "Municipal Government", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "universities", track: "civ", age: 4, branch: "civilisation", name: "Universities", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "mechanised_agriculture", track: "civ", age: 5, branch: "agriculture", name: "Mechanised Agriculture", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "industrial_mining", track: "civ", age: 5, branch: "agriculture", name: "Industrial Mining", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "steelmaking", track: "civ", age: 5, branch: "industry", name: "Steelmaking", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "manufacturing", track: "civ", age: 5, branch: "industry", name: "Manufacturing", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "urban_infrastructure", track: "civ", age: 5, branch: "civilisation", name: "Urban Infrastructure", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "geological_survey", track: "civ", age: 6, branch: "agriculture", name: "Geological Survey", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "automated_manufacturing", track: "civ", age: 6, branch: "industry", name: "Automated Manufacturing", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
  { id: "modern_services", track: "civ", age: 6, branch: "civilisation", name: "Modern Services", description: "Future roadmap candidate; not implemented.", prerequisites: [], cost: 0, minCargo: 0, core: true, availability: "planned", icon: "stone" },
 ];
export const TECH_REGISTRY: readonly TechDefinition[] = [...CIV_LEGACY, ...PLAYER_LEGACY, ...additions];
export const CIV_TECHS = TECH_REGISTRY.filter(t => t.track === 'civ' && t.availability === 'implemented');
export const PLAYER_TECHS = TECH_REGISTRY.filter(t => t.track === 'player' && t.availability === 'implemented');
const byId = new Map(TECH_REGISTRY.map(t=>[t.id,t] as const));
export function getTechDef(id: TechId): TechDefinition | undefined { return byId.get(id); }

const supportedEffects = new Set<string>([...CIV_LEGACY,...PLAYER_LEGACY].map(t=>t.id).concat('writing','fishing','irrigation','mineral_extraction','luxury_gathering','timber_processing','stone_cutting','metalworking','markets','cargo_baskets','animal_husbandry','handcarts','structural_carpentry','surveying','forest_planting','warehousing','industrial_enterprise','prospecting','commercial_farming','quarrying_rights','permanent_housing','public_works','shipcraft','wharf_construction','coastal_ports','sailmaking'));
/** Reject malformed catalogues before they ever become game data. */
export function validateTechRegistry(registry: readonly TechDefinition[]): void {
  const ids=new Map<TechId, TechDefinition>();
  for(const t of registry){
    if(ids.has(t.id))throw Error('Duplicate technology: '+t.id);
    if(!TECH_BRANCHES[t.track]?.some(b=>b===t.branch)||!Number.isInteger(t.age)||t.age<1||t.age>6)throw Error('Invalid branch or age: '+t.id);
    if(!Number.isFinite(t.cost)||t.cost<0||!Number.isFinite(t.minCargo)||t.minCargo<0)throw Error('Invalid cost: '+t.id);
    if(t.availability==='implemented'&&(!t.effect||!supportedEffects.has(t.effect)||t.effect!==t.id))throw Error('Unsupported effect: '+t.id);
    ids.set(t.id,t);
  }
  const visiting=new Set<TechId>(), done=new Set<TechId>();
  function visit(id:TechId){
    if(visiting.has(id))throw Error('Technology cycle: '+id);
    if(done.has(id))return;
    visiting.add(id);
    const t=ids.get(id)!;
    for(const p of t.prerequisites){
      const pre=ids.get(p);
      if(!pre)throw Error('Missing prerequisite: '+p);
      if(pre.age>t.age)throw Error('Backwards age prerequisite: '+id);
      if(t.availability!=='planned'&&pre.availability==='planned')throw Error('Active technology depends on planned: '+id);
      visit(p);
    }
    visiting.delete(id);done.add(id);
  }
  for(const id of ids.keys())visit(id);
}
validateTechRegistry(TECH_REGISTRY);

type ResearchState = Pick<SimState,'civTechsUnlocked'|'playerTechsUnlocked'|'metrics'|'mode'>;
export function isTechUnlocked(state:ResearchState,id:TechId):boolean {
  const t=getTechDef(id);
  return !!t&&(t.availability==='starter'||(t.track==='civ'?state.civTechsUnlocked as readonly TechId[]:state.playerTechsUnlocked as readonly TechId[]).includes(id));
}
export function lifetimeCargoDelivered(state:ResearchState):number {
  return Object.values(state.metrics.totalUnitsDelivered).reduce((n,units)=>n+units,0);
}
export function unmetTechPrerequisites(state:ResearchState,t:TechDefinition):TechId[] {
  return t.prerequisites.filter(p=>!isTechUnlocked(state,p));
}
export function branchProgress(state:ResearchState,track:TechTrack,age:TechAge,branch:TechBranch) {
  const core=TECH_REGISTRY.filter(t=>t.track===track&&t.age===age&&t.branch===branch&&t.core&&(!t.conflictOnly||state.mode==='conflict'));
  const completed=core.filter(t=>isTechUnlocked(state,t.id)).length;
  return {completed,total:core.length,complete:core.length>0&&completed===core.length};
}
export function ageProgress(state:ResearchState,track:TechTrack,age:TechAge) {
  const branches=TECH_BRANCHES[track].map(branch=>({branch,...branchProgress(state,track,age,branch)}));
  return {branches,complete:branches.filter(b=>b.complete).length};
}
/** Derived, never copied to towns or separately stored in saves. Not enforced until 10.03. */
export function researchAge(state:ResearchState,track:TechTrack):TechAge {
  let age:TechAge=1;
  while(age<6&&ageProgress(state,track,age).complete>=2)age=(age+1) as TechAge;
  return age;
}

/** The company age gate becomes live when all I core features ship (.06).
 * National I core is already real, so national research respects ages now. */
export const COMPANY_AGE_GATE_LIVE=true;
export function techAgeEligible(state:ResearchState,t:TechDefinition):boolean {
  return (t.track==='player'&&!COMPANY_AGE_GATE_LIVE)||t.age<=researchAge(state,t.track);
}
export function eligibleNationalResearch(state:ResearchState):TechDefinition[] {
  return CIV_TECHS.filter(t=>!isTechUnlocked(state,t.id)&&techAgeEligible(state,t)&&unmetTechPrerequisites(state,t).length===0);
}
