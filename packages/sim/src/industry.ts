import { hexDistance, type HexCoord } from './hex.js';
import type { HexTile, CivTechId, ResourceKind } from './types.js';
import { buildingIntegrity } from './conflict.js';
export const INDUSTRIES={
  sawmill:{tech:'timber_processing',output:'planks',rate:4,inputs:{wood:2},terrain:['plains','forest'],cost:55,months:8},
  stone_cutter:{tech:'stone_cutting',output:'stone_blocks',rate:3,inputs:{stone:2},terrain:['plains','hills'],cost:65,months:9},
  copper_mine:{tech:'mineral_extraction',output:'copper_ore',rate:6,inputs:{},terrain:['hills','mountain'],deposit:'copper',cost:70,months:9},
  metalworks:{tech:'metalworking',output:'tools',rate:3,inputs:{copper_ore:2,wood:1},terrain:['plains','hills'],cost:90,months:12},
  fishery:{tech:'fishing',output:'food',rate:8,inputs:{},terrain:['plains','forest','marsh'],water:true,cost:40,months:7},
  luxury_gatherer:{tech:'luxury_gathering',output:'luxury',rate:3,inputs:{},terrain:['plains','forest','marsh'],deposit:'luxury',cost:50,months:7},
} as const;
export type IndustryKind=keyof typeof INDUSTRIES;
export type IndustryDefinition={tech:CivTechId;output:ResourceKind;rate:number;inputs:Partial<Record<ResourceKind,number>>;terrain:readonly string[];cost:number;months:number;deposit?:'copper'|'luxury';water?:boolean};
export const INDUSTRY_KINDS=Object.keys(INDUSTRIES) as IndustryKind[];
export function industryDefinition(kind:string):IndustryDefinition|undefined{return Object.hasOwn(INDUSTRIES,kind)?INDUSTRIES[kind as IndustryKind]:undefined;}
export const INPUT_CAPACITY=24, OUTPUT_CAPACITY=80;
export const NEW_CARGOS:readonly ResourceKind[]=['planks','stone_blocks','copper_ore','tools','luxury'];
export function processorInputCapacity(tile:HexTile,cargo:ResourceKind):number {
  const def=industryDefinition(tile.building);
  return def?.inputs[cargo]?Math.max(0,Math.floor(INPUT_CAPACITY*buildingIntegrity(tile)/100)-(tile.industryInputs?.[cargo]??0)):0;
}
export function isProcessor(tile:HexTile|undefined):boolean {
  const d=tile&&industryDefinition(tile.building);return !!d&&Object.keys(d.inputs).length>0;
}
export function processIndustry(tile:HexTile):void {
  const def=industryDefinition(tile.building);
  if(!def||!isProcessor(tile)||buildingIntegrity(tile)<=0)return;
  const inputs=tile.industryInputs??={};
  let batches=Math.min(Math.floor(def.rate*buildingIntegrity(tile)/100),Math.max(0,Math.floor(OUTPUT_CAPACITY-tile.stockpile[def.output])));
  for(const [cargo,units] of Object.entries(def.inputs) as [ResourceKind,number][])batches=Math.min(batches,Math.floor((inputs[cargo]??0)/units));
  if(batches<=0)return;
  for(const [cargo,units] of Object.entries(def.inputs) as [ResourceKind,number][])inputs[cargo]=(inputs[cargo]??0)-batches*units;
  tile.stockpile[def.output]+=batches;
}
/** Seeded latent geology. No new random draw changes worldgen terrain or roads. */
export function populateDeposits(tiles:Map<string,HexTile>,seed:number,origin:HexCoord):void{
  const eligibleCopper:HexTile[]=[],eligibleLuxury:HexTile[]=[];
  for(const t of tiles.values()){
    const h=((Math.imul(t.q+1009,73856093)^Math.imul(t.r+1013,19349663)^Math.imul(seed,83492791))>>>0)%100;
    if(t.terrain==='hills'||t.terrain==='mountain'){if(!t.water&&t.building==='none'){eligibleCopper.push(t);if(h<28)t.deposit='copper';}}
    else if(t.terrain!=='river'&&t.building==='none'&&!t.water){eligibleLuxury.push(t);if(h<16)t.deposit=t.terrain==='forest'?'amber':t.terrain==='marsh'?'shells':'spice';}
  }
  for(const [list,kind] of [[eligibleCopper,'copper'],[eligibleLuxury,'spice']] as const){
    const near=[...list].sort((a,b)=>hexDistance(a,origin)-hexDistance(b,origin)||a.q-b.q||a.r-b.r).slice(0,3);
    for(const t of near)if(!t.deposit)t.deposit=kind;
  }
}
