import {describe,it,expect} from 'vitest';
import {IDBFactory} from 'fake-indexeddb';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {GameSimulation} from '@civtransport/sim';
import {NamedGameStore,SAVE_STORES,SaveStorageError} from '../src/ui/namedGameStore.js';
import {BrowserGameStore,createSavedGame,restoreSavedGame,SAVE_DATABASE,type SavedGame} from '../src/ui/gameSave.js';
import {decodeSavePayload} from '../src/ui/saveCodec.js';
const view={camera:{x:0,y:0,zoom:1},speed:1,paused:false,tooltipsEnabled:true,showTransportBars:false};
const game=(seed=42,at=100)=>createSavedGame(new GameSimulation(seed,15),view,at);
const fixture=(name:string)=>decodeSavePayload(gunzipSync(readFileSync(new URL('./fixtures/save-v1/'+name+'.json.gz',import.meta.url))).toString()) as SavedGame;
const factory=()=>new IDBFactory() as unknown as globalThis.IDBFactory;
function open(f:globalThis.IDBFactory,version:number){return new Promise<IDBDatabase>((resolve,reject)=>{const r=f.open(SAVE_DATABASE,version);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function write(f:globalThis.IDBFactory,store:string,value:unknown,key?:IDBValidKey){
  const db=await open(f,2);try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction(store,'readwrite');tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);if(key===undefined)tx.objectStore(store).put(value);else tx.objectStore(store).put(value,key);});}finally{db.close();}
}
describe('named slots schema upgrade and transactions',()=>{
  it.each(['pre10','section10'])('migrates actual %s v1 once across two connections without modifying the source',async name=>{
    const f=factory(),old=new BrowserGameStore(f),original=fixture(name);await old.write(original);
    const a=new NamedGameStore(f),b=new NamedGameStore(f);
    const results=await Promise.all([a.initialize(),b.initialize()]);
    expect(results.map(x=>x.status).sort()).toEqual(['already','migrated']);
    const [m]=await a.list();expect((await a.list()).length).toBe(1);
    const expected=restoreSavedGame(original);
    expect((await b.read(m.id)).game).toStrictEqual(createSavedGame(expected.sim,expected.view,original.savedAt));
    expect(await a.legacyRaw()).toStrictEqual(original);await expect(old.write(original)).rejects.toBeTruthy();
    await a.delete(m.id,m.revision);expect(await b.initialize()).toEqual({status:'already'});expect(await b.list()).toEqual([]);
  });
  it('separates duplicate names and seeds, preserves rename and guards stale/deleted writes',async()=>{
    const f=factory(),a=new NamedGameStore(f),b=new NamedGameStore(f);
    expect(await a.initialize()).toEqual({status:'none'});
    const x=await a.create('Same',game(42,1)),y=await a.create('Same',game(42,2));
    expect(x.id).not.toBe(y.id);expect((await a.list()).map(m=>m.id)).toEqual([y.id,x.id]);
    await b.rename(x.id,'世界 <test>');
    const newX=await a.save(x.id,x.revision,game(42,3));
    expect(newX.name).toBe('世界 <test>');
    await expect(b.save(x.id,x.revision,game(1,4))).rejects.toMatchObject({code:'stale'});
    const dup=await b.duplicate(x.id,'Same',newX.revision);expect((await b.read(dup.id)).game).toStrictEqual((await a.read(x.id)).game);
    await expect(b.delete(x.id,x.revision)).rejects.toMatchObject({code:'stale'});
    await b.delete(x.id,newX.revision);await expect(a.save(x.id,newX.revision,game())).rejects.toMatchObject({code:'missing'});
    expect((await b.list()).map(m=>m.id).sort()).toEqual([y.id,dup.id].sort());
  });
  it('keeps invalid legacy recoverable and does not mark it migrated',async()=>{
    const f=factory(),old=new BrowserGameStore(f);await old.write({version:999} as SavedGame);
    const a=new NamedGameStore(f);expect(await a.initialize()).toMatchObject({status:'invalid',error:{code:'unsupported'}});
    expect(await a.initialize()).toMatchObject({status:'invalid'});expect(await a.legacyRaw()).toEqual({version:999});expect(await a.list()).toEqual([]);
    await a.create('New',game());expect(await a.list()).toHaveLength(1);
  });
  it('aborts creation atomically when latest record add fails after metadata add',async()=>{
    const f=factory(),a=new NamedGameStore(f,SAVE_DATABASE,()=> 'collision');await a.initialize();
    await write(f,SAVE_STORES.latest,{gameId:'collision',game:game(99)});
    await expect(a.create('Never partially listed',game())).rejects.toBeInstanceOf(SaveStorageError);
    expect(await a.list()).toEqual([]);
  });
  it('reports blocked upgrade, closes cancelled late connection, successfully retries',async()=>{
    const f=factory(),old=new BrowserGameStore(f);await old.write(game());
    const db=await open(f,1),a=new NamedGameStore(f);await expect(a.initialize()).rejects.toMatchObject({code:'blocked'});
    db.close();expect((await a.initialize()).status).toBe('migrated');expect(await a.list()).toHaveLength(1);
  });
});
