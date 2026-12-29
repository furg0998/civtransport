import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { GameSimulation } from '@civtransport/sim';
import { createSavedGame, restoreSavedGame, type SavedGame, type SavedView } from '../src/ui/gameSave.js';
import { decodeSavePayload, encodeSavePayload, SaveCodecError } from '../src/ui/saveCodec.js';

const view:SavedView={camera:{x:120,y:-0,zoom:.62},speed:3,paused:true,tooltipsEnabled:false,showTransportBars:true};
function fixture(name:string):SavedGame{
  return decodeSavePayload(gunzipSync(readFileSync(new URL('./fixtures/save-v1/'+name+'.json.gz',import.meta.url))).toString()) as SavedGame;
}
function continueExactly(a:GameSimulation,b:GameSimulation){
  expect(a.snapshot()).toStrictEqual(b.snapshot());
  for(const dt of [.012,.01,.13,1,12.34,33]){
    a.step(dt);b.step(dt);expect(a.snapshot()).toStrictEqual(b.snapshot());
  }
}
function code(callback:()=>unknown,expected:SaveCodecError['code']){
  try{callback();throw Error('expected rejection');}catch(e){
    expect(e).toBeInstanceOf(SaveCodecError);expect((e as SaveCodecError).code).toBe(expected);
  }
}
describe('Section 11.01 versioned codec',()=>{
  it('reads actual pre-10 v1, preserves map, fog, old unlocks, accounting and source data',()=>{
    const original=fixture('pre10'),copy=structuredClone(original);
    const {sim,view:restoredView}=restoreSavedGame(original);
    expect(original).toStrictEqual(copy);
    expect(restoredView).toStrictEqual(original.view);
    const migrated=sim.snapshot();
    expect(migrated.state.tiles.map(({q,r,terrain,roadMask,roadSurface,building,water})=>({q,r,terrain,roadMask,roadSurface,building,water})))
      .toStrictEqual(original.simulation.state.tiles.map(({q,r,terrain,roadMask,roadSurface,building,water})=>({q,r,terrain,roadMask,roadSurface,building,water})));
    expect(migrated.state.discovered).toStrictEqual(original.simulation.state.discovered);
    expect(migrated.state.playerTechsUnlocked).toStrictEqual(original.simulation.state.playerTechsUnlocked);
    expect(migrated.state.civTechsUnlocked).toStrictEqual(original.simulation.state.civTechsUnlocked);
    expect(migrated.state.playerMoney).toBe(original.simulation.state.playerMoney);
    expect(migrated.state.cargoHistory).toStrictEqual(original.simulation.state.cargoHistory);
    expect(migrated.runtime).toStrictEqual(original.simulation.runtime);
    expect(migrated.state.tiles[0].stockpile.planks).toBe(0);
    expect(migrated.state.tiles.some(t=>t.deposit)).toBe(true);
    continueExactly(sim,restoreSavedGame(decodeSavePayload(encodeSavePayload(createSavedGame(sim,restoredView)))).sim);
  });
  it('round-trips actual Section 10 moving mixed freight and national/company tech, projects and conflict mode',()=>{
    const original=fixture('section10');
    expect(original.simulation.state.vehicles.some(v=>v.cargoLots.length===2&&v.nextPos)).toBe(true);
    expect(original.simulation.state.cities.some(c=>c.activeProject)).toBe(true);
    expect(original.simulation.state.conflict?.camps.length).toBeGreaterThan(0);
    expect(original.simulation.state.playerTechsUnlocked).toContain('surveying');
    const decoded=decodeSavePayload(encodeSavePayload(original));
    expect(decoded).toStrictEqual(original);
    const restored=restoreSavedGame(decoded);
    expect(restored.sim.snapshot()).toStrictEqual(original.simulation);
    continueExactly(restored.sim,restoreSavedGame(original).sim);
  });
  it('preserves undefined properties, negative zero, fog and huge map state',()=>{
    const sim=new GameSimulation(987654321,90,{mode:'peaceful',geography:'regional-v2'});
    sim.step(12.013);
    const original=createSavedGame(sim,view);
    const decoded=decodeSavePayload(encodeSavePayload(original)) as SavedGame;
    expect(decoded).toStrictEqual(original);
    expect(Object.is(decoded.view.camera.y,-0)).toBe(true);
    expect(restoreSavedGame(decoded).sim.snapshot()).toStrictEqual(original.simulation);
    expect(Object.keys(decoded.simulation.state.discovered).length).toBeLessThan(decoded.simulation.state.tiles.length);
    const restored=restoreSavedGame(decoded).sim;
    sim.step(.13);restored.step(.13);
    expect(restored.snapshot()).toStrictEqual(sim.snapshot());
  },30000);
  it('distinguishes malformed and unsupported versions and rejects invalid references',()=>{
    const base=fixture('section10');
    code(()=>restoreSavedGame({...base,version:2}),'unsupported');
    code(()=>restoreSavedGame({...base,version:'1'}),'invalid');
    code(()=>restoreSavedGame({...base,simulation:{...base.simulation,version:2}}),'unsupported');
    code(()=>restoreSavedGame({...base,view:{...base.view,speed:99}}),'invalid');
    for(const mutate of [
      (x:SavedGame)=>{x.simulation.state.tiles[1]={...x.simulation.state.tiles[0]};},
      (x:SavedGame)=>{x.simulation.state.vehicles[0].route=[{q:999,r:999}];},
      (x:SavedGame)=>{x.simulation.state.tiles[0].cityId='imaginary-city';},
      (x:SavedGame)=>{x.simulation.state.vehicles[0].order!.destination={q:999,r:0};},
      (x:SavedGame)=>{x.simulation.state.vehicles[0].kind='bogus' as never;},
      (x:SavedGame)=>{x.simulation.state.cargoHistory[0].credits[0].vehicleId='missing';},
      (x:SavedGame)=>{x.simulation.state.vehicles[0].id=x.simulation.state.vehicles[1].id;},
    ]){
      const value=structuredClone(base);mutate(value);const copy=structuredClone(value);
      code(()=>restoreSavedGame(value),'invalid');expect(value).toStrictEqual(copy);
    }
  });
  it('rejects unsafe or lossy JSON data instead of silently dropping it',()=>{
    for(const json of ['{','{"__proto__":{"polluted":true}}','{"constructor":{}}','{"$civtransport":"other"}','1e999']){
      code(()=>decodeSavePayload(json),'invalid');
    }
    const saved=fixture('section10');
    code(()=>encodeSavePayload({...saved,extra:new Map()} as SavedGame),'invalid');
    code(()=>encodeSavePayload({...saved,savedAt:Infinity}),'invalid');
    const cycle:any={...saved};cycle.self=cycle;
    code(()=>encodeSavePayload(cycle),'invalid');
  });
});
