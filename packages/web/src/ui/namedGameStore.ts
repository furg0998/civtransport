import { hexKey, researchAge } from '@civtransport/sim';
import { createSavedGame, restoreSavedGame, savedGameMetadata, SAVE_DATABASE, type SavedGame } from './gameSave.js';
import {renderSaveThumbnail,boundedThumbnail} from './saveThumbnail.js';
import { SaveCodecError } from './saveCodec.js';

export const STORAGE_SCHEMA_VERSION=2;
export const SAVE_STORES={legacy:'games',metadata:'gameMetadata',latest:'gameLatest',revisions:'gameRevisions',settings:'saveSettings'} as const;
const S=SAVE_STORES;
const MIGRATION='legacy-current-v1';
export type StorageErrorCode='blocked'|'quota'|'denied'|'missing'|'stale'|'corrupt'|'unsupported'|'unavailable';
export class SaveStorageError extends Error {
  constructor(public readonly code:StorageErrorCode,message:string){super(message);this.name='SaveStorageError';}
}
export function storageError(error:unknown):SaveStorageError {
  if(error instanceof SaveStorageError)return error;
  if(error instanceof SaveCodecError)return new SaveStorageError(error.code==='unsupported'?'unsupported':'corrupt',error.message);
  const name=error instanceof Error||error instanceof DOMException?error.name:'';
  if(name==='QuotaExceededError')return new SaveStorageError('quota','Browser storage is full. Previous saves are unchanged. Export a recovery copy or delete a save you no longer need.');
  if(name==='SecurityError'||name==='NotAllowedError')return new SaveStorageError('denied','Browser storage permission is denied. Check browser settings or play temporarily.');
  if(name==='VersionError')return new SaveStorageError('unsupported','This website has a newer local save database. Reload the latest game version.');
  return new SaveStorageError('unavailable',error instanceof Error?error.message:'Browser storage is unavailable.');
}
export interface GameMetadata extends NonNullable<ReturnType<typeof savedGameMetadata>> {
  id:string;name:string;createdAt:number;updatedAt:number;revision:number;knownCities:number;age?:number;thumbnail?:Blob;backups?:RevisionSummary[];
}
export interface GameRecord {metadata:GameMetadata;game:SavedGame;thumbnail?:Blob}
interface LatestRecord {gameId:string;game:SavedGame;thumbnail?:Blob}
export interface RevisionSummary {revision:number;savedAt:number}
export const MAX_PREVIOUS_REVISIONS=3;
export interface GameRevision extends LatestRecord {revision:number;savedAt:number}
export type MigrationResult={status:'none'|'migrated'|'already'}|{status:'invalid';error:SaveStorageError};
interface Marker {status:'none'|'migrated';id?:string;legacySavedAt?:number;seed?:number}
export function normalizeGameName(name:string):string {
  const n=name.trim();if(!n||Array.from(n).length>80)throw new Error('Enter a game name of 1–80 characters.');return n;
}
function metadata(id:string,name:string,game:SavedGame,revision:number,createdAt:number,thumbnail?:Blob):GameMetadata {
  const m=savedGameMetadata(game);if(!m)throw new SaveStorageError('corrupt','The game snapshot metadata is invalid.');
  const state=game.simulation.state;
  const knownCities=state.cities.filter(c=>game.simulation.options.discovery==='all'||state.discovered[hexKey(c.center)]===true).length;
  return {...m,id,name,createdAt,updatedAt:game.savedAt,revision,knownCities,age:researchAge(state,'player'),thumbnail:boundedThumbnail(thumbnail)};
}
function request<T>(r:IDBRequest<T>):Promise<T>{return new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function checked(m:GameMetadata|undefined,id:string,expected?:number):GameMetadata{
  if(!m)throw new SaveStorageError('missing','This saved game no longer exists.');
  if(m.id!==id)throw new SaveStorageError('corrupt','Saved game index is inconsistent.');
  if(expected!==undefined&&m.revision!==expected)throw new SaveStorageError('stale','Another tab saved this game. Reload it or save your progress as a new game.');
  return m;
}
function record(gameId:string,game:SavedGame,thumbnail?:Blob):LatestRecord{return {gameId,game,thumbnail};}
/** Compare simulation and view exactly, not wall-clock save timestamp.
 * Short-circuit on the clock before comparing large arrays. */
export function sameSavedContent(a:SavedGame,b:SavedGame):boolean {
  if(a.simulation.state.elapsedSeconds!==b.simulation.state.elapsedSeconds)return false;
  function equal(x:unknown,y:unknown):boolean {
    if(Object.is(x,y))return true;
    if(!x||!y||typeof x!=='object'||typeof y!=='object'||Array.isArray(x)!==Array.isArray(y))return false;
    if(Array.isArray(x)&&Array.isArray(y)){if(x.length!==y.length)return false;for(let i=0;i<x.length;i++)if(!equal(x[i],y[i]))return false;return true;}
    const a=x as Record<string,unknown>,b=y as Record<string,unknown>,keys=Object.keys(a);
    return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
  }
  return equal(a.view,b.view)&&equal(a.simulation,b.simulation);
}
export class NamedGameStore {
  constructor(private readonly factory?:IDBFactory,private readonly database=SAVE_DATABASE,private readonly uuid=()=>crypto.randomUUID()){}
  private open():Promise<IDBDatabase>{
    return new Promise((resolve,reject)=>{
      let r:IDBOpenDBRequest;let cancelled=false;
      try{const factory=this.factory??globalThis.indexedDB;if(!factory)throw new SaveStorageError('unavailable','Browser storage is unavailable.');r=factory.open(this.database,STORAGE_SCHEMA_VERSION);}
      catch(e){reject(storageError(e));return;}
      r.onupgradeneeded=()=>{
        const db=r.result;
        if(cancelled){r.transaction?.abort();return;}
        if(!db.objectStoreNames.contains(S.legacy))db.createObjectStore(S.legacy);
        if(!db.objectStoreNames.contains(S.metadata)){const meta=db.createObjectStore(S.metadata,{keyPath:'id'});meta.createIndex('updatedAt','updatedAt');}
        if(!db.objectStoreNames.contains(S.latest))db.createObjectStore(S.latest,{keyPath:'gameId'});
        if(!db.objectStoreNames.contains(S.revisions)){const rev=db.createObjectStore(S.revisions,{keyPath:['gameId','revision']});rev.createIndex('gameId','gameId');}
        if(!db.objectStoreNames.contains(S.settings))db.createObjectStore(S.settings);
      };
      r.onblocked=()=>{cancelled=true;reject(new SaveStorageError('blocked','Another tab has the old save database open. Close other CivTransport tabs and retry.'));};
      r.onerror=()=>reject(storageError(r.error));
      r.onsuccess=()=>{const db=r.result;if(cancelled){db.close();return;}db.onversionchange=()=>db.close();resolve(db);};
    });
  }
  /** Only IDB requests may be awaited in work; no unrelated async operation
   * inside a transaction. A successful request is not a durable commit. */
  private async tx<T>(stores:string[],mode:IDBTransactionMode,work:(tx:IDBTransaction)=>Promise<T>):Promise<T>{
    const db=await this.open();
    try{
      const tx=db.transaction(stores,mode);
      const done=new Promise<void>((resolve,reject)=>{
        tx.oncomplete=()=>resolve();
        tx.onabort=()=>reject(tx.error??new Error('Save transaction interrupted.'));
        tx.onerror=()=>{}; // transaction abort is authoritative
      });
      // Install a rejection handler immediately: work may itself reject first.
      void done.catch(()=>{});
      try{const value=await work(tx);await done;return value;}
      catch(e){try{tx.abort();}catch{}await done.catch(()=>{});throw storageError(e);}
    }catch(e){throw storageError(e);}finally{db.close();}
  }
  /** The original record is immutable after schema 2. Reading it and marker,
   * synchronously restoring, adding both slot records and recording success
   * in one transaction makes migration idempotent across simultaneous tabs.
   * Invalid inputs are never removed or marked successful. */
  async initialize():Promise<MigrationResult>{
    return this.tx([S.legacy,S.metadata,S.latest,S.settings],'readwrite',async tx=>{
      const marker=await request<Marker|undefined>(tx.objectStore(S.settings).get(MIGRATION));
      if(marker)return {status:'already'};
      const original=await request<unknown>(tx.objectStore(S.legacy).get('current'));
      if(original===undefined){await request(tx.objectStore(S.settings).add({status:'none'},MIGRATION));return {status:'none'};}
      let recovered:SavedGame;
      try{const {sim,view}=restoreSavedGame(original);recovered=createSavedGame(sim,view,(original as SavedGame).savedAt);}
      catch(e){return {status:'invalid',error:storageError(e)};}
      const thumbnail=renderSaveThumbnail(recovered),id=this.uuid(),m=metadata(id,'Recovered game · '+recovered.simulation.state.seed,recovered,1,recovered.savedAt,thumbnail);
      await request(tx.objectStore(S.metadata).add(m));
      await request(tx.objectStore(S.latest).add(record(id,recovered,thumbnail)));
      await request(tx.objectStore(S.settings).add({status:'migrated',id,legacySavedAt:recovered.savedAt,seed:m.seed},MIGRATION));
      return {status:'migrated'};
    });
  }
  async legacyRaw():Promise<unknown>{return this.tx([S.legacy],'readonly',tx=>request(tx.objectStore(S.legacy).get('current')));}
  async list():Promise<GameMetadata[]>{
    return this.tx([S.metadata],'readonly',async tx=>(await request<GameMetadata[]>(tx.objectStore(S.metadata).getAll())).sort((a,b)=>b.updatedAt-a.updatedAt||a.id.localeCompare(b.id)));
  }
  async read(id:string):Promise<GameRecord>{
    return this.tx([S.metadata,S.latest],'readonly',async tx=>{
      const m=checked(await request(tx.objectStore(S.metadata).get(id)),id);
      const row=await request<LatestRecord|undefined>(tx.objectStore(S.latest).get(id));
      if(!row||!row.game)throw new SaveStorageError('corrupt','The saved snapshot is missing. Look for an earlier backup.');
      return {metadata:m,game:row.game,thumbnail:row.thumbnail};
    });
  }
  async create(name:string,game:SavedGame,thumbnail?:Blob):Promise<GameMetadata>{
    thumbnail=boundedThumbnail(thumbnail??renderSaveThumbnail(game));
    const id=this.uuid(),m=metadata(id,normalizeGameName(name),game,1,Date.now(),thumbnail);
    return this.tx([S.metadata,S.latest],'readwrite',async tx=>{
      await request(tx.objectStore(S.metadata).add(m));await request(tx.objectStore(S.latest).add(record(id,game,thumbnail)));return m;
    });
  }
  private async rotate(tx:IDBTransaction,old:GameMetadata,row:LatestRecord|undefined,game:SavedGame,thumbnail?:Blob,archive=true):Promise<GameMetadata>{
    const revisions=tx.objectStore(S.revisions);
    if(row&&archive)await request(revisions.add({...row,revision:old.revision,savedAt:row.game.savedAt}));
    const keys=await request<IDBValidKey[]>(revisions.index('gameId').getAllKeys(old.id));
    keys.sort((a,b)=>Number((b as IDBValidKey[])[1])-Number((a as IDBValidKey[])[1]));
    const keep=keys.slice(0,MAX_PREVIOUS_REVISIONS);
    for(const key of keys.slice(MAX_PREVIOUS_REVISIONS))await request(revisions.delete(key));
    const summaries=(old.backups??[]).concat(row&&archive?[{revision:old.revision,savedAt:row.game.savedAt}]:[]);
    const backups=keep.map(k=>summaries.find(x=>x.revision===(k as IDBValidKey[])[1])).filter((v):v is RevisionSummary=>!!v);
    const m={...metadata(old.id,old.name,game,old.revision+1,old.createdAt,thumbnail),backups};
    await request(tx.objectStore(S.latest).put(record(old.id,game,thumbnail)));
    await request(tx.objectStore(S.metadata).put(m));
    return m;
  }
  async save(id:string,expected:number,game:SavedGame,thumbnail?:Blob):Promise<GameMetadata>{
    thumbnail=boundedThumbnail(thumbnail??renderSaveThumbnail(game));
    return this.tx([S.metadata,S.latest,S.revisions],'readwrite',async tx=>{
      const old=checked(await request(tx.objectStore(S.metadata).get(id)),id,expected);
      const incoming=savedGameMetadata(game);if(!incoming||incoming.seed!==old.seed||incoming.radius!==old.radius||incoming.mode!==old.mode)throw new SaveStorageError('corrupt','A different world cannot replace this named game. Save as a new game instead.');
      const row=await request<LatestRecord|undefined>(tx.objectStore(S.latest).get(id));
      if(!row)throw new SaveStorageError('corrupt','The saved snapshot is missing. Restore a backup or save as a new game.');
      if(sameSavedContent(row.game,game))return old;
      return this.rotate(tx,old,row,game,thumbnail);
    });
  }
  async listRevisions(id:string):Promise<RevisionSummary[]>{
    return this.tx([S.metadata],'readonly',async tx=>(checked(await request(tx.objectStore(S.metadata).get(id)),id).backups??[]).slice());
  }
  async restoreRevision(id:string,expected:number,revision:number):Promise<GameMetadata>{
    return this.tx([S.metadata,S.latest,S.revisions],'readwrite',async tx=>{
      const old=checked(await request(tx.objectStore(S.metadata).get(id)),id,expected);
      const backup=await request<GameRevision|undefined>(tx.objectStore(S.revisions).get([id,revision]));
      if(!backup)throw new SaveStorageError('missing','That backup has already been rotated out.');
      const restored=restoreSavedGame(backup.game);
      const source=savedGameMetadata(backup.game);if(!source||source.seed!==old.seed||source.radius!==old.radius||source.mode!==old.mode)throw new SaveStorageError('corrupt','The backup belongs to a different world.');
      const game=createSavedGame(restored.sim,restored.view),thumbnail=boundedThumbnail(backup.thumbnail??renderSaveThumbnail(game));
      const current=await request<LatestRecord|undefined>(tx.objectStore(S.latest).get(id));
      let archive=!!current;
      if(current){try{restoreSavedGame(current.game);}catch{archive=false;}}
      return this.rotate(tx,old,current,game,thumbnail,archive);
    });
  }
  async rename(id:string,name:string):Promise<GameMetadata>{
    name=normalizeGameName(name);
    return this.tx([S.metadata],'readwrite',async tx=>{
      const m=checked(await request(tx.objectStore(S.metadata).get(id)),id),next={...m,name};
      await request(tx.objectStore(S.metadata).put(next));return next;
    });
  }
  async duplicate(id:string,name:string,expected:number):Promise<GameMetadata>{
    const newId=this.uuid();name=normalizeGameName(name);
    return this.tx([S.metadata,S.latest],'readwrite',async tx=>{
      checked(await request(tx.objectStore(S.metadata).get(id)),id,expected);
      const row=await request<LatestRecord|undefined>(tx.objectStore(S.latest).get(id));
      if(!row)throw new SaveStorageError('corrupt','The saved snapshot is missing.');
      const m=metadata(newId,name,row.game,1,Date.now(),row.thumbnail);
      await request(tx.objectStore(S.metadata).add(m));await request(tx.objectStore(S.latest).add({...row,gameId:newId}));return m;
    });
  }
  async delete(id:string,expected:number):Promise<void>{
    return this.tx([S.metadata,S.latest,S.revisions],'readwrite',async tx=>{
      checked(await request(tx.objectStore(S.metadata).get(id)),id,expected);
      const revisions=tx.objectStore(S.revisions),keys=await request(revisions.index('gameId').getAllKeys(id));
      for(const key of keys)await request(revisions.delete(key));
      await request(tx.objectStore(S.latest).delete(id));await request(tx.objectStore(S.metadata).delete(id));
    });
  }
}
