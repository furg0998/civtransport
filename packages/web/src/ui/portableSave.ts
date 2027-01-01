import {createSavedGame,restoreSavedGame,type SavedGame} from './gameSave.js';
import {decodeSavePayload,encodeSavePayload,SaveCodecError} from './saveCodec.js';
import {normalizeGameName} from './namedGameStore.js';

export const PORTABLE_MAGIC='CivTransportSave',PORTABLE_VERSION=1;
export const PORTABLE_LIMITS={compressed:32*1024*1024,inflated:128*1024*1024};
type Limits=typeof PORTABLE_LIMITS;

export interface PortableGame {name:string;game:SavedGame}
function invalid(message:string):never{throw new SaveCodecError('invalid',message);}
export function portableFilename(name:string,gzip:boolean):string{
  const safe=Array.from(name.replace(/[^\p{L}\p{N}._-]+/gu,'-').replace(/^[.-]+|[.-]+$/g,'')).slice(0,60).join('')||'game';
  return 'civtransport-'+safe+'.json'+(gzip?'.gz':'');
}
export async function makePortableFile(name:string,game:SavedGame,compress=true):Promise<{blob:Blob;filename:string}>{
  name=normalizeGameName(name);
  const header=JSON.stringify({magic:PORTABLE_MAGIC,fileVersion:PORTABLE_VERSION,name});
  const plain=new Blob([header.slice(0,-1),',"game":',encodeSavePayload(game),'}'],{type:'application/json'});
  if(plain.size>PORTABLE_LIMITS.inflated)invalid('The save is too large for a portable file.');
  if(compress&&typeof CompressionStream==='function'){
    const zipped=await new Response(plain.stream().pipeThrough(new CompressionStream('gzip'))).blob();
    if(zipped.size<=PORTABLE_LIMITS.compressed)return {blob:new Blob([zipped],{type:'application/gzip'}),filename:portableFilename(name,true)};
  }
  return {blob:plain,filename:portableFilename(name,false)};
}
async function readText(stream:ReadableStream<Uint8Array>,max:number):Promise<string>{
  const reader=stream.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let bytes=0;const parts:string[]=[];
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;
      bytes+=value.byteLength;if(bytes>max)invalid('The uncompressed save exceeds the permitted size.');
      parts.push(decoder.decode(value,{stream:true}));
    }
    parts.push(decoder.decode());return parts.join('');
  }catch(e){await reader.cancel().catch(()=>{});if(e instanceof SaveCodecError)throw e;return invalid('The file is truncated or has invalid encoding.');}
  finally{reader.releaseLock();}
}
export async function readPortableFile(blob:Blob,limits:Limits=PORTABLE_LIMITS):Promise<PortableGame>{
  if(blob.size>limits.inflated)invalid('The file exceeds the permitted size.');
  const prefix=new Uint8Array(await blob.slice(0,2).arrayBuffer());
  const gzip=prefix[0]===0x1f&&prefix[1]===0x8b;
  let stream=blob.stream();
  if(gzip){
    if(blob.size>limits.compressed)invalid('The compressed file exceeds the permitted size.');
    if(typeof DecompressionStream!=='function')invalid('This browser cannot unpack gzip saves. Use a plain JSON export.');
    stream=stream.pipeThrough(new DecompressionStream('gzip'));
  }
  const raw=decodeSavePayload(await readText(stream,limits.inflated)) as {magic?:unknown;fileVersion?:unknown;name?:unknown;game?:unknown}|null;
  if(!raw||typeof raw!=='object'||raw.magic!==PORTABLE_MAGIC)invalid('This is not a CivTransport portable save.');
  if(raw!.fileVersion!==PORTABLE_VERSION)throw new SaveCodecError('unsupported','Unsupported portable save file version.');
  if(typeof raw!.name!=='string')invalid('The portable save name is missing.');
  const name=normalizeGameName(raw!.name as string);
  const {sim,view}=restoreSavedGame(raw!.game);
  return {name,game:createSavedGame(sim,view,(raw!.game as SavedGame).savedAt)};
}
/** A rejected legacy record is forensic data only, never a playable file.
 * Preserve the codec's special values where possible and fail explicitly on
 * unsupported structured-clone types instead of discarding the original. */
export function recoveryFile(raw:unknown):{blob:Blob;filename:string}{
  return {blob:new Blob([encodeRecoveryPayload(raw)],{type:'application/json'}),filename:'civtransport-legacy-recovery.json'};
}
function encodeRecoveryPayload(raw:unknown):string{
  // Recovery can contain data of an unsupported envelope version.
  return JSON.stringify({magic:'CivTransportLegacyRecovery',record:JSON.parse(encodeRaw(raw))});
}
import {encodeRaw} from './saveCodec.js';
export function downloadFile(file:{blob:Blob;filename:string}):void{
  const url=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=url;a.download=file.filename;
  document.body.append(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
