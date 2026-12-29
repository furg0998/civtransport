import { GameSimulation, isGameSeed, MAP_SIZES, type SimulationSnapshot, type GameMode } from '@civtransport/sim';

import { checkSaveVersions, restoreSimulation, validatePlainSaveData, SaveCodecError, LEGACY_STORAGE_SCHEMA_VERSION, SAVE_ENVELOPE_VERSION } from './saveCodec.js';

export interface SavedView {
  camera:{x:number;y:number;zoom:number};
  speed:number;
  paused:boolean;
  tooltipsEnabled:boolean;
  showTransportBars:boolean;
}
export interface SavedGame {
  version:1;
  savedAt:number;
  simulation:SimulationSnapshot;
  view:SavedView;
}
export const SAVE_DATABASE='civtransport-local-saves';
const STORE='games',KEY='current';

/** An IndexedDB transaction stores one complete versioned save atomically.
 * No network or account; a failed write never replaces the previous save. */
export class BrowserGameStore {
  constructor(private readonly factory?:IDBFactory){}
  private open():Promise<IDBDatabase>{
    return new Promise((resolve,reject)=>{
      let request:IDBOpenDBRequest;
      try{const factory=this.factory??globalThis.indexedDB;if(!factory)throw new Error('Browser storage is not available.');request=factory.open(SAVE_DATABASE,LEGACY_STORAGE_SCHEMA_VERSION);}catch(e){reject(e);return;}
      request.onupgradeneeded=()=>{
        if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE);
      };
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error??new Error('Could not open browser storage.'));
      request.onblocked=()=>reject(new Error('Browser storage is blocked by another tab.'));
    });
  }
  async read():Promise<SavedGame|null>{
    const db=await this.open();
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(STORE,'readonly'),request=tx.objectStore(STORE).get(KEY);
        tx.oncomplete=()=>resolve(request.result??null);
        tx.onerror=()=>reject(tx.error??new Error('Could not read the local save.'));
        tx.onabort=()=>reject(tx.error??new Error('Save read was interrupted.'));
      });
    }finally{db.close();}
  }
  async write(game:SavedGame):Promise<void>{
    const db=await this.open();
    try{
      await new Promise<void>((resolve,reject)=>{
        const tx=db.transaction(STORE,'readwrite');
        tx.objectStore(STORE).put(game,KEY);
        tx.oncomplete=()=>resolve();
        tx.onerror=()=>reject(tx.error??new Error('Could not save this game.'));
        tx.onabort=()=>reject(tx.error??new Error('Save was interrupted.'));
      });
    }finally{db.close();}
  }
}

export function createSavedGame(sim:GameSimulation,view:SavedView,savedAt=Date.now()):SavedGame {
  return {version:SAVE_ENVELOPE_VERSION,savedAt,simulation:sim.snapshot(),view:structuredClone(view)};
}
export function savedGameMetadata(value:unknown):{seed:number;radius:number;year:number;month:number;savedAt:number;mode:GameMode}|null {
  if(!value||typeof value!=='object')return null;
  const game=value as SavedGame,s=game.simulation?.state;
  if(game.version!==1||game.simulation?.version!==1||!s||!isGameSeed(s.seed)||
    !Number.isFinite(game.savedAt)||game.savedAt<0||!Number.isInteger(s.radius)||!MAP_SIZES.some(x=>x.radius===s.radius)||
    !Number.isInteger(s.year)||s.year<1||!Number.isInteger(s.monthOfYear)||s.monthOfYear<1||s.monthOfYear>12)return null;
  return {seed:s.seed,radius:s.radius,year:s.year,month:s.monthOfYear,savedAt:game.savedAt,mode:s.mode??'peaceful'};
}
export function restoreSavedGame(value:unknown):{sim:GameSimulation;view:SavedView}{
  checkSaveVersions(value);
  if(!savedGameMetadata(value))throw new SaveCodecError('invalid','This local save has invalid metadata.');
  const game=value,v=game.view;
  validatePlainSaveData(v);
  if(!v||!v.camera||![v.camera.x,v.camera.y,v.camera.zoom].every(Number.isFinite)||
    v.camera.zoom<.45||v.camera.zoom>4||![1,3,10].includes(v.speed)||typeof v.paused!=='boolean'||
    typeof v.tooltipsEnabled!=='boolean'||typeof v.showTransportBars!=='boolean')throw new SaveCodecError('invalid','The saved camera or controls are invalid.');
  return {sim:restoreSimulation(game.simulation),view:structuredClone(v)};
}

export function parseGameSeed(value:string):number|null {
  const trimmed=value.trim();
  if(!/^\d+$/.test(trimmed))return null;
  const n=Number(trimmed);return isGameSeed(n)?n:null;
}
export function randomGameSeed():number {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
}
