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
  it('migrates a legacy browser slot with no research counter without rewriting its original record',async()=>{
    const f=factory(),old=new BrowserGameStore(f),original=fixture('pre10');
    delete (original.simulation.state.metrics as Partial<typeof original.simulation.state.metrics>).totalResearchSpent;
    await old.write(original);
    const store=new NamedGameStore(f);
    expect(await store.initialize()).toMatchObject({status:'migrated'});
    const [slot]=await store.list();
    expect((await store.read(slot.id)).game.simulation.state.metrics.totalResearchSpent).toBe(0);
    expect(await store.legacyRaw()).toStrictEqual(original);
    expect(await store.initialize()).toEqual({status:'already'});
  });
  it('separates duplicate names and seeds, preserves rename and guards stale/deleted writes',async()=>{
    const f=factory(),a=new NamedGameStore(f),b=new NamedGameStore(f);
    expect(await a.initialize()).toEqual({status:'none'});
    const x=await a.create('Same',game(42,1)),y=await a.create('Same',game(42,2));
    expect(x.id).not.toBe(y.id);expect((await a.list()).map(m=>m.id)).toEqual([y.id,x.id]);
    await b.rename(x.id,'世界 <test>');
    const changed=game(42,3);changed.view.camera.x=3;const newX=await a.save(x.id,x.revision,changed);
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
describe('rolling revisions',()=>{
  it('retains latest plus three distinct successful revisions; restores as a new revision',async()=>{
    const f=factory(),a=new NamedGameStore(f),b=new NamedGameStore(f),x=await a.create('A',game(1,1)),y=await a.create('B',game(2,1));
    let m=x;
    // Use a changing view to make genuinely different snapshots of the same world.
    for(let i=2;i<=6;i++){const g=game(1,i);g.view.camera.x=i;m=await a.save(x.id,m.revision,g);}
    expect(m.revision).toBe(6);
    expect((await a.listRevisions(x.id)).map(r=>r.revision)).toEqual([5,4,3]);
    expect(await a.listRevisions(y.id)).toEqual([]);
    const unchanged=game(1,999);unchanged.view.camera.x=6;
    expect(await a.save(x.id,m.revision,unchanged)).toStrictEqual(m);
    await expect(b.restoreRevision(x.id,5,4)).rejects.toMatchObject({code:'stale'});
    const restored=await a.restoreRevision(x.id,m.revision,4);
    expect(restored.revision).toBe(7);expect((await a.read(x.id)).game.view.camera.x).toBe(4);
    expect((await a.listRevisions(x.id)).map(r=>r.revision)).toEqual([6,5,4]);
    await expect(b.delete(x.id,m.revision)).rejects.toMatchObject({code:'stale'});
    await a.delete(x.id,restored.revision);expect(await a.list()).toHaveLength(1);
  });
  it('can recover from corrupt latest without archiving corruption; bad backup leaves current intact',async()=>{
    const f=factory(),store=new NamedGameStore(f),x=await store.create('A',game(1,1));
    const g=game(1,2);g.view.camera.x=2;const m=await store.save(x.id,x.revision,g);
    await write(f,SAVE_STORES.latest,{gameId:x.id,game:{version:999}});
    const restored=await store.restoreRevision(x.id,m.revision,1);expect(restored.revision).toBe(3);
    expect((await store.read(x.id)).game.view.camera.x).toBe(0);
    await write(f,SAVE_STORES.revisions,{gameId:x.id,revision:1,savedAt:1,game:{version:999}});
    await expect(store.restoreRevision(x.id,restored.revision,1)).rejects.toMatchObject({code:'unsupported'});
    expect((await store.read(x.id)).metadata.revision).toBe(3);
  });
  it('quota/abort after backup put rolls back all records',async()=>{
    const f=factory(),store=new NamedGameStore(f),x=await store.create('A',game(1,1));
    // Inject a transaction abort on the final metadata update, after latest
    // and backup writes. Uses fake-indexeddb transaction semantics.
    const original=f.open.bind(f);let abort=false;
    f.open=((...args:Parameters<IDBFactory['open']>)=>{
      const r=original(...args);
      r.addEventListener('success',()=>{
        const db=r.result,transaction=db.transaction.bind(db);
        db.transaction=((...a:Parameters<IDBDatabase['transaction']>)=>{
          const tx=transaction(...a),objectStore=tx.objectStore.bind(tx);
          tx.objectStore=((name:string)=>{
            const s=objectStore(name);if(abort&&name===SAVE_STORES.metadata&&tx.mode==='readwrite'){
              const put=s.put.bind(s);s.put=((...p:Parameters<IDBObjectStore['put']>)=>{const req=put(...p);tx.abort();return req;}) as IDBObjectStore['put'];
            }return s;
          }) as IDBTransaction['objectStore'];return tx;
        }) as IDBDatabase['transaction'];
      });return r;
    }) as IDBFactory['open'];
    abort=true;const g=game(1,2);g.view.camera.x=2;
    await expect(store.save(x.id,x.revision,g)).rejects.toBeTruthy();abort=false;
    expect((await store.read(x.id)).metadata.revision).toBe(1);expect(await store.listRevisions(x.id)).toEqual([]);
  });
});
