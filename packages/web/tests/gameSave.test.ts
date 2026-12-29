import {describe,it,expect} from 'vitest';
import {GameSimulation} from '@civtransport/sim';
import {BrowserGameStore,createSavedGame,parseGameSeed,restoreSavedGame,savedGameMetadata,type SavedView} from '../src/ui/gameSave.js';

const view:SavedView={camera:{x:120,y:44,zoom:.62},speed:3,paused:true,tooltipsEnabled:false,showTransportBars:true};

// Structural IDB test double, with asynchronous completion/abort semantics.
// A real browser smoke script also exercises native IndexedDB when available.
function fakeDatabase(){
  let current:unknown,fail=false;
  const db={
    objectStoreNames:{contains:()=>true},close:()=>{},
    transaction:()=>{
      const tx:any={error:null};
      tx.objectStore=()=>({
        get:()=>{const request={result:current===undefined?undefined:structuredClone(current)};queueMicrotask(()=>tx.oncomplete?.());return request;},
        put:(value:unknown)=>{const copy=structuredClone(value);queueMicrotask(()=>{
          if(fail){tx.error=new Error('quota failure');tx.onabort?.();}
          else{current=copy;tx.oncomplete?.();}
        });}
      });
      return tx;
    }
  };
  const factory={open:()=>{const request:any={result:db};queueMicrotask(()=>request.onsuccess?.());return request;}} as unknown as IDBFactory;
  return {factory,failNextWrite:()=>{fail=true;}};
}
describe('browser local save slot',()=>{
  it('parses numeric seeds exactly and rejects invalid or out-of-range input',()=>{
    for(const s of ['0','42','4294967295',' 123 '])expect(parseGameSeed(s)).toBe(Number(s));
    for(const s of ['','-1','1.3','1e2','4294967296','hi','Infinity'])expect(parseGameSeed(s)).toBeNull();
  });
  it('restores snapshot and camera/settings and supplies title-screen metadata',()=>{
    const sim=new GameSimulation(456,30);sim.step(23.413);
    const saved=createSavedGame(sim,view,12345);
    expect(savedGameMetadata(saved)).toEqual({seed:456,radius:30,year:1,month:2,savedAt:12345,mode:'peaceful'});
    const restored=restoreSavedGame(saved);
    expect(restored.sim.snapshot()).toEqual(sim.snapshot());expect(restored.view).toEqual(view);
    expect(()=>restoreSavedGame({...saved,view:{...view,speed:99}})).toThrow(/invalid/i);
    expect(savedGameMetadata({...saved,version:2})).toBeNull();
  });
  it('commits one replaceable slot across store instances, leaves old save unchanged on failure',async()=>{
    const db=fakeDatabase(),a=new BrowserGameStore(db.factory),b=new BrowserGameStore(db.factory);
    expect(await a.read()).toBeNull();
    const first=createSavedGame(new GameSimulation(42),view),second=createSavedGame(new GameSimulation(123,30),view);
    await a.write(first);expect(await b.read()).toEqual(first);
    await b.write(second);expect(await a.read()).toEqual(second);
    db.failNextWrite();await expect(a.write(first)).rejects.toThrow('quota failure');
    expect(await b.read()).toEqual(second);
  });
});
