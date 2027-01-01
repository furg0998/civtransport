import {describe,it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {IDBFactory} from 'fake-indexeddb';
import {decodeSavePayload,encodeSavePayload} from '../src/ui/saveCodec.js';
import {GameSimulation} from '@civtransport/sim';
import {createSavedGame,restoreSavedGame,type SavedGame} from '../src/ui/gameSave.js';
import {NamedGameStore} from '../src/ui/namedGameStore.js';
import {makePortableFile,readPortableFile,portableFilename,recoveryFile,PORTABLE_MAGIC} from '../src/ui/portableSave.js';
const fixture=(name:string)=>decodeSavePayload(gunzipSync(readFileSync(new URL('./fixtures/save-v1/'+name+'.json.gz',import.meta.url))).toString()) as SavedGame;
const file=(game:SavedGame,overrides={})=>new Blob([JSON.stringify({magic:PORTABLE_MAGIC,fileVersion:1,name:'世界',game:JSON.parse(encodeSavePayload(game)),...overrides})]);
describe('portable saves',()=>{
  it.each(['pre10','section10'])('exports and imports %s plain and gzip; deterministic continuation',async name=>{
    const game=fixture(name);
    for(const compress of [false,true]){
      const {blob,filename}=await makePortableFile('世界 🐴',game,compress);
      expect(filename.endsWith(compress?'.json.gz':'.json')).toBe(true);
      const imported=await readPortableFile(blob),a=restoreSavedGame(game),b=restoreSavedGame(imported.game);
      expect(imported.name).toBe('世界 🐴');expect(b.view).toStrictEqual(a.view);expect(b.sim.snapshot()).toStrictEqual(a.sim.snapshot());
      for(const dt of [.012,.17,1,12]){a.sim.step(dt);b.sim.step(dt);expect(b.sim.snapshot()).toStrictEqual(a.sim.snapshot());}
    }
  },30000);
  it('preserves the actual escalated settler charge and quota through a portable round trip',async()=>{
    const sim=new GameSimulation(42,15,{discovery:'all'}),c=sim.state.cities[0];
    c.population=75;c.housingCapacity=100;c.wealth=300;c.foodDeliveredThisMonth=30;c.foodResilienceMonths=6;c.settlerProgress=100;
    sim.step(12);
    const g=sim.state.expeditions.find(e=>e.kind==='settler')!;
    expect(g.settlementWealthCost).toBe(100);
    const game=createSavedGame(sim,fixture('section10').view);
    const {blob}=await makePortableFile('Expansion',game,true);
    const imported=await readPortableFile(blob),restored=restoreSavedGame(imported.game).sim;
    expect(restored.snapshot()).toStrictEqual(sim.snapshot());
    expect(restored.settlementStatus()).toEqual(sim.settlementStatus());
    for(const dt of [.1,5,12,24]){sim.step(dt);restored.step(dt);expect(restored.snapshot()).toStrictEqual(sim.snapshot());}
    const bad=structuredClone(game);bad.simulation.state.expeditions.find(e=>e.kind==='settler')!.settlementWealthCost=-1;
    await expect(readPortableFile(file(bad))).rejects.toThrow(/expedition|incompatible/i);
  });
  it('migrates the missing legacy research counter through portable and named saves, preserving source and exact live research',async()=>{
    const original=fixture('pre10');
    original.simulation.state.playerMoney=5000;
    original.simulation.state.metrics.totalUnitsDelivered.food=500;
    original.simulation.state.playerTechsUnlocked=['pack_saddles'];
    delete (original.simulation.state.metrics as Partial<typeof original.simulation.state.metrics>).totalResearchSpent;
    const copy=structuredClone(original);
    const imported=await readPortableFile(file(original));
    const store=new NamedGameStore(new IDBFactory() as unknown as globalThis.IDBFactory);
    const slot=await store.create(imported.name,imported.game);
    const sim=restoreSavedGame((await store.read(slot.id)).game).sim;
    expect(sim.state.metrics.totalResearchSpent).toBe(0);
    expect(sim.state.metrics.totalUnitsDelivered.food).toBe(500);
    const money=sim.state.playerMoney;
    expect(sim.researchPlayerTech('timber_bridges').ok).toBe(true);
    expect(sim.state.metrics.totalResearchSpent).toBe(140);
    expect(sim.state.playerMoney).toBe(money-140);
    const current=createSavedGame(sim,original.view);
    const updated=await store.save(slot.id,slot.revision,current);
    expect(restoreSavedGame((await store.read(updated.id)).game).sim.snapshot()).toStrictEqual(sim.snapshot());
    expect(original).toStrictEqual(copy);
    for(const bad of [-1,null,'0',NaN,Infinity]){
      const corrupted=structuredClone(original);
      (corrupted.simulation.state.metrics as unknown as Record<string,unknown>).totalResearchSpent=bad;
      expect(()=>restoreSavedGame(corrupted)).toThrow(/invalid/i);
    }
  });
  it('imports identical names as independent new slots',async()=>{
    const f=new IDBFactory() as unknown as globalThis.IDBFactory,store=new NamedGameStore(f);
    const data=await readPortableFile(file(fixture('section10'),{id:'not-trusted'}));
    const a=await store.create(data.name,data.game),b=await store.create(data.name,data.game);
    expect(a.id).not.toBe(b.id);expect(a.id).not.toBe('not-trusted');expect(await store.list()).toHaveLength(2);
  });
  it('rejects malformed, unsafe, unsupported and invalid game data',async()=>{
    const g=fixture('section10');
    for(const blob of [new Blob(['{']),file(g,{magic:'wrong'}),file(g,{fileVersion:2}),file(g,{game:{...g,version:99}}),
      file(g,{game:{...g,simulation:{...g.simulation,version:99}}}),new Blob(['{"__proto__":{"polluted":true}}']),
      recoveryFile({version:999}).blob]){
      await expect(readPortableFile(blob)).rejects.toBeTruthy();
    }
    for(const mutate of [(g:SavedGame)=>{g.simulation.state.cities[0].name='<img src=x onerror=alert(1)>';},
      (g:SavedGame)=>{g.simulation.state.vehicles[0].kind='bad' as never;},
      (g:SavedGame)=>{g.simulation.state.vehicles[0].route=[{q:999,r:999}];},
      (g:SavedGame)=>{g.simulation.runtime.nextVehicleId=-1;}]){
      const changed=structuredClone(g);mutate(changed);await expect(readPortableFile(file(changed))).rejects.toBeTruthy();
    }
  });
  it('rejects oversized plain/gzip, inflated gzip and truncated streams',async()=>{
    const zipped=gzipSync('x'.repeat(50000));
    await expect(readPortableFile(new Blob(['x'.repeat(33)]),{compressed:16,inflated:32})).rejects.toThrow(/size/);
    await expect(readPortableFile(new Blob([zipped]),{compressed:8,inflated:100000})).rejects.toThrow(/size/);
    await expect(readPortableFile(new Blob([zipped]),{compressed:1024,inflated:1024})).rejects.toThrow(/uncompressed/);
    await expect(readPortableFile(new Blob([zipped.subarray(0,zipped.length-5)]))).rejects.toThrow(/truncated|invalid/);
  });
  it('falls back to plain JSON, safe filenames and an explicitly non-playable raw recovery file',async()=>{
    vi.stubGlobal('CompressionStream',undefined);
    try{const {filename,blob}=await makePortableFile('../bad\\name\u0000',fixture('pre10'));expect(filename).toBe('civtransport-bad-name.json');expect(await readPortableFile(blob)).toBeTruthy();}
    finally{vi.unstubAllGlobals();}
    expect(portableFilename('....',true)).toBe('civtransport-game.json.gz');
    expect(JSON.parse(await recoveryFile({version:999,field:undefined}).blob.text()).record.field).toEqual({'$civtransport':'undefined'});
  });
});
