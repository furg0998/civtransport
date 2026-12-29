export type PersistenceStatus='granted'|'not-granted'|'unavailable';
export interface StorageHealth {persistence:PersistenceStatus;usage?:number;quota?:number}
type StorageAPI=Pick<StorageManager,'estimate'|'persisted'|'persist'>;
function supportedNumber(value:unknown):value is number{return typeof value==='number'&&Number.isFinite(value)&&value>=0;}
export async function getStorageHealth(api?:Partial<StorageAPI>):Promise<StorageHealth>{
  const health:StorageHealth={persistence:'unavailable'};
  await Promise.all([
    (async()=>{try{if(typeof api?.persisted==='function'){const value=await api.persisted();if(typeof value==='boolean')health.persistence=value?'granted':'not-granted';}}catch{}})(),
    (async()=>{try{if(typeof api?.estimate==='function'){const e=await api.estimate();if(supportedNumber(e.usage))health.usage=e.usage;if(supportedNumber(e.quota))health.quota=e.quota;}}catch{}})(),
  ]);
  return health;
}
export async function requestSaveProtection(api?:Partial<StorageAPI>):Promise<PersistenceStatus>{
  try{
    if(typeof api?.persisted==='function'&&await api.persisted())return 'granted';
    if(typeof api?.persist==='function')return await api.persist()?'granted':'not-granted';
  }catch{}
  return 'unavailable';
}
export function browserStorage():Partial<StorageAPI>|undefined{try{return navigator.storage;}catch{return undefined;}}
export function storageHealthLabel(h:StorageHealth):string{
  const mib=(n:number)=>(n/1024/1024).toLocaleString(undefined,{maximumFractionDigits:1})+' MiB';
  const estimate=h.usage===undefined||h.quota===undefined?'Storage estimate unavailable.':'Website storage estimate: '+mib(h.usage)+' used / '+mib(h.quota)+' estimated quota.';
  const persistence=h.persistence==='granted'?'Browser persistence granted.':h.persistence==='not-granted'?'Browser persistence not granted.':'Browser persistence status unavailable.';
  return estimate+' '+persistence;
}
