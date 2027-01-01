import {GameSimulation, MAP_SIZES, mapTileCount} from '@civtransport/sim';
import {AppController} from './appController.js';
import {FullMapPreview} from './fullMapPreview.js';
import {createSavedGame, parseGameSeed, randomGameSeed, restoreSavedGame, type SavedView} from './gameSave.js';
import {NamedGameStore, normalizeGameName, storageError, type GameMetadata} from './namedGameStore.js';
import {downloadFile,makePortableFile,readPortableFile,recoveryFile} from './portableSave.js';
import {browserStorage,getStorageHealth,requestSaveProtection,storageHealthLabel} from './storageHealth.js';
import {SaveScheduler} from './saveScheduler.js';
import {DEFAULT_ZOOM} from '../renderer/canvasRenderer.js';

const artwork=new URL('../../../../docs/evidence/stage-08-feedback/new-settlement.jpg',import.meta.url).href;
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const initialView:SavedView={camera:{x:0,y:0,zoom:DEFAULT_ZOOM},speed:1,paused:false,tooltipsEnabled:true,showTransportBars:false};
function saveLabel(m:GameMetadata):string {
  const size=MAP_SIZES.find(s=>s.radius===m.radius)?.label??'Custom';
  return `${size} · Seed ${m.seed} · Y${m.year} ${months[m.month-1]} · ${m.mode==='conflict'?'Conflict':'Peaceful'} · ${m.knownCities} known cities`;
}
const date=(at:number)=>new Date(at).toLocaleString();
function errorMessage(error:unknown):string{return storageError(error).message;}
function button(label:string,action:()=>void|Promise<void>,primary=false):HTMLButtonElement{
  const b=document.createElement('button');b.type='button';b.className='start-button '+(primary?'primary':'secondary');b.textContent=label;
  b.addEventListener('click',()=>{void action();});return b;
}

/** One simulation/controller/animation loop per tab, with explicit slot
 * identity and generation checks across every asynchronous navigation. */
export class GameSession {
  private controller:AppController|null=null;
  private sim:GameSimulation|null=null;
  private dialog:HTMLDialogElement|null=null;
  private mapPreview:FullMapPreview|null=null;
  private generation=0;
  private busy=false;
  private active:GameMetadata|null=null;
  private scheduler:SaveScheduler<GameMetadata>|null=null;
  private saveStatus='';
  private gameName='';
  private refreshTitle:(()=>Promise<void>)|null=null;
  private thumbnailUrls:string[]=[];
  private clearThumbnails(){for(const url of this.thumbnailUrls)URL.revokeObjectURL(url);this.thumbnailUrls=[];}
  constructor(private readonly root:HTMLElement,private readonly store:NamedGameStore=new NamedGameStore(),private readonly coastal=false){
    window.addEventListener('focus',()=>{if(!this.busy)void this.refreshTitle?.();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.active)this.scheduler?.hidden();});
    for(const event of ['pointerup','keydown','change'])this.root.addEventListener(event,()=>{if(this.controller&&!this.dialog)this.scheduler?.markDirty();},true);
    this.showTitle();
  }
  tick(time:number,dt:number):void {
    if(this.controller&&!this.dialog&&!this.busy)this.controller.tick(time,dt);
    this.scheduler?.tick(time,!!this.active&&!!this.controller?.simulationRunning&&!this.dialog&&!this.busy&&!document.hidden);
  }

  private launch(sim:GameSimulation,view:SavedView,active:GameMetadata|null,name:string):void {
    this.generation++;this.scheduler?.dispose();this.refreshTitle=null;this.clearThumbnails();this.mapPreview?.dispose();this.mapPreview=null;this.dialog?.remove();this.dialog=null;
    this.controller?.dispose();this.sim=sim;this.active=active;this.gameName=name;
    this.controller=new AppController(this.root,sim,()=>this.openGameMenu(),view);
    const indicator=document.createElement('div');indicator.className='local-save-indicator';indicator.dataset.localSaveStatus='';indicator.setAttribute('role','status');this.root.append(indicator);
    this.saveStatus='';const generation=this.generation;
    this.scheduler=new SaveScheduler(copy=>this.commitActive(copy),error=>{if(this.generation===generation){this.saveStatus=errorMessage(error);this.updateSaveInfo();}},()=>{if(this.generation===generation){this.saveStatus='Game saved in this browser.';this.updateSaveInfo();}});
    this.busy=false;this.updateSaveInfo();
  }

  private showTitle():void {
    this.generation++;this.scheduler?.dispose();this.scheduler=null;this.clearThumbnails();const generation=this.generation;
    this.mapPreview?.dispose();this.mapPreview=null;this.dialog?.remove();this.dialog=null;
    this.controller?.dispose();this.controller=null;this.sim=null;this.active=null;this.busy=false;
    this.root.removeAttribute('data-map-mode');
    this.root.innerHTML=`
      <main class="start-screen" aria-labelledby="game-title">
        <div class="start-landscape" aria-hidden="true"></div>
        <section class="start-panel">
          <header class="start-header">
            <h1 id="game-title">Civ<span>Transport</span></h1>
            <p>Build routes. Connect settlements. Explore the world.</p>
          </header>
          <div class="start-columns">
          <section class="saved-games" aria-label="Saved games">
            <div class="save-heading"><h2>Saved games</h2><button class="start-button secondary" data-refresh type="button">Refresh</button></div>
            <p data-save-info role="status">Checking browser saves…</p>
            <div data-saves class="save-card-list"></div>
            <div class="save-heading"><button class="start-button secondary" data-import type="button">Import save file</button><input type="file" data-import-file accept=".json,.gz,application/json,application/gzip" hidden><button class="start-button secondary" data-legacy-recovery type="button" hidden>Export original legacy record (recovery only)</button></div>
          </section>
          <form class="new-game-form">
            <h2>New game</h2>
            <div class="seed-field game-name-field"><label for="game-name">Game name</label><div class="seed-input-row"><input id="game-name" name="name" maxlength="80" value="New world" autocomplete="off" required></div></div>
            <fieldset class="size-fieldset">
              <legend>Map size</legend>
              <div class="size-grid">
                ${MAP_SIZES.map(s=>`<label class="size-option"><input type="radio" name="radius" value="${s.radius}" ${s.id==='medium'?'checked':''}><span><strong>${s.label}</strong><small>${mapTileCount(s.radius).toLocaleString('en-AU')} hexes · up to ${s.cityLimit} cities</small></span></label>`).join('')}
              </div>
            </fieldset>
            <fieldset class="size-fieldset"><legend>Game mode</legend><div class="size-grid">
              <label class="size-option"><input type="radio" name="mode" value="peaceful" checked><span><strong>Peaceful</strong><small>Trade and development without raids</small></span></label>
              <label class="size-option"><input type="radio" name="mode" value="conflict"><span><strong>Conflict (experimental)</strong><small>Supply independent cities against rebels</small></span></label>
            </div></fieldset>
            <div class="seed-field">
              <label for="world-seed">World seed</label>
              <div class="seed-input-row"><input id="world-seed" name="seed" type="text" inputmode="numeric" autocomplete="off" maxlength="10" value="${randomGameSeed()}" required><button type="button" class="start-button secondary" data-random>Random</button></div>
              <p>Same seed and map size generates the same world.</p>
            </div>
            <button class="start-button primary" type="submit" data-start>Start new game</button>
          </form>
          </div>
          <p class="start-status" role="status" aria-live="polite"></p>
          <section class="save-storage-health" aria-labelledby="storage-title">
            <div class="save-heading"><h2 id="storage-title">Local storage</h2><button class="start-button secondary" data-protect type="button">Protect local saves</button></div>
            <p data-storage-health role="status">Checking browser storage…</p>
            <p class="save-footnote">Estimates cover this entire website. Saves stay in this browser profile, website and device. Clearing site data, private browsing, or browser removal can erase progress even with persistence. Export copies to keep elsewhere. Each game keeps up to three earlier successful saves.</p>
          </section>
        </section>
      </main>`;
    const screen=this.root.querySelector<HTMLElement>('.start-screen')!;
    screen.style.setProperty('--start-landscape',`url("${artwork}")`);
    const form=screen.querySelector<HTMLFormElement>('.new-game-form')!;
    const seed=screen.querySelector<HTMLInputElement>('#world-seed')!;
    const name=screen.querySelector<HTMLInputElement>('#game-name')!;
    const status=screen.querySelector<HTMLElement>('.start-status')!;
    const info=screen.querySelector<HTMLElement>('[data-save-info]')!;
    const list=screen.querySelector<HTMLElement>('[data-saves]')!;
    let refreshVersion=0;
    const valid=()=>generation===this.generation;
    const setBusy=(value:boolean)=>{
      if(!valid())return;this.busy=value;
      screen.querySelectorAll<HTMLInputElement|HTMLButtonElement>('button,input').forEach(e=>e.disabled=value);
    };
    const run=async(action:()=>Promise<void>,message:string)=>{
      if(this.busy||!valid())return;
      setBusy(true);status.textContent=message;
      try{await action();}catch(e){if(valid())status.textContent=errorMessage(e);}
      finally{if(valid())setBusy(false);}
    };
    const card=(m:GameMetadata)=>{
      const wrapper=document.createElement('article');wrapper.className='save-card';wrapper.dataset.saveId=m.id;
      const title=document.createElement('h3');title.textContent=m.name;
      const details=document.createElement('p');details.textContent=saveLabel(m);
      const saved=document.createElement('p');saved.textContent='Saved '+date(m.savedAt);
      const actions=document.createElement('div');actions.className='save-card-actions';
      const open=button('Continue',()=>run(async()=>{
        const row=await this.store.read(m.id);if(!valid())return;
        const {sim,view}=restoreSavedGame(row.game);this.launch(sim,view,row.metadata,row.metadata.name);
      },'Loading saved game…'),true);open.dataset.continue=m.id;
      actions.append(open,
        button('Rename',async()=>{const n=window.prompt('Rename this game',m.name);if(n===null)return;await run(async()=>{await this.store.rename(m.id,n);await refresh();if(valid())status.textContent='Game renamed.';},'Renaming…');}),
        button('Duplicate',async()=>{const n=window.prompt('Name for the copy',Array.from(m.name+' copy').slice(0,80).join(''));if(n===null)return;await run(async()=>{await this.store.duplicate(m.id,n,m.revision);await refresh();if(valid())status.textContent='Game duplicated.';},'Duplicating…');}),
        button('Export',()=>run(async()=>{const row=await this.store.read(m.id);restoreSavedGame(row.game);downloadFile(await makePortableFile(row.metadata.name,row.game));if(valid())status.textContent='Save file exported.';},'Preparing export…')),
        button('Backups',()=>run(async()=>{await this.backupDialog(m);await refresh();},'Opening backups…')),
        button('Delete',async()=>{if(!window.confirm('Delete “'+m.name+'” and its backups? This cannot be undone.'))return;await run(async()=>{await this.store.delete(m.id,m.revision);await refresh();if(valid())status.textContent='Game deleted.';},'Deleting…');}));
      const thumbnail=document.createElement('div');thumbnail.className='save-thumbnail';thumbnail.textContent='Map preview unavailable';
      if(m.thumbnail instanceof Blob){
        const img=document.createElement('img');img.alt='Discovered map of '+m.name;img.loading='lazy';
        const url=URL.createObjectURL(m.thumbnail);this.thumbnailUrls.push(url);img.src=url;
        img.addEventListener('error',()=>{thumbnail.textContent='Map preview unavailable';URL.revokeObjectURL(url);},{once:true});
        thumbnail.replaceChildren(img);
      }
      const content=document.createElement('div');content.className='save-card-content';content.append(title,details,saved);
      wrapper.append(thumbnail,content,actions);return wrapper;
    };
    const storageLabel=screen.querySelector<HTMLElement>('[data-storage-health]')!;
    const protect=screen.querySelector<HTMLButtonElement>('[data-protect]')!;
    const updateHealth=async()=>{const h=await getStorageHealth(browserStorage());if(!valid())return;storageLabel.textContent=storageHealthLabel(h);protect.hidden=h.persistence==='granted'||typeof browserStorage()?.persist!=='function';};
    protect.addEventListener('click',()=>{void run(async()=>{
      const result=await requestSaveProtection(browserStorage());await updateHealth();if(!valid())return;
      status.textContent=result==='granted'?'The browser granted persistence. Keep exported copies for recovery.':result==='not-granted'?'The browser did not grant persistence. Saving still works if storage is available.':'Browser persistence is unavailable. Export copies for recovery.';
    },'Requesting storage protection…');});
    const refresh=async()=>{
      if(!valid())return;const version=++refreshVersion;
      info.textContent='Checking browser saves…';void updateHealth();
      try{
        const migration=await this.store.initialize();const games=await this.store.list();if(!valid()||version!==refreshVersion)return;
        this.clearThumbnails();list.replaceChildren(...games.map(card));
        info.textContent=games.length?games.length+' local saved game'+(games.length===1?'':'s'):'No saved games yet.';
        screen.querySelector<HTMLButtonElement>('[data-legacy-recovery]')!.hidden=migration.status!=='invalid';
        if(migration.status==='invalid')info.textContent+=' Previous single-slot save could not be migrated: '+migration.error.message+' Original retained.';
        if(migration.status==='migrated')status.textContent='Your previous game was recovered into a named save.';
        if(this.busy)list.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.disabled=true);
      }catch(e){if(valid()&&version===refreshVersion){info.textContent='Local saves unavailable';status.textContent=errorMessage(e);}}
    };
    const file=screen.querySelector<HTMLInputElement>('[data-import-file]')!;
    screen.querySelector('[data-import]')?.addEventListener('click',()=>file.click());
    file.addEventListener('change',()=>{
      const selected=file.files?.[0];file.value='';if(!selected)return;
      void run(async()=>{
        const imported=await readPortableFile(selected);if(!valid())return;
        const s=imported.game.simulation.state;
        const size=MAP_SIZES.find(x=>x.radius===s.radius)?.label??'Custom';
        if(!window.confirm('Import as a new saved game?\n'+imported.name+'\n'+size+' · Seed '+s.seed+' · '+(s.mode??'peaceful')+'\nSaved '+date(imported.game.savedAt))){status.textContent='Import cancelled.';return;}
        await this.store.initialize();await this.store.create(imported.name,imported.game);await refresh();if(valid())status.textContent='Imported as a new saved game.';
      },'Validating file…');
    });
    screen.querySelector('[data-legacy-recovery]')?.addEventListener('click',()=>{void run(async()=>{downloadFile(recoveryFile(await this.store.legacyRaw()));status.textContent='Original exported for recovery (not a playable save).';},'Preparing recovery file…');});
    this.refreshTitle=refresh;
    screen.querySelector('[data-refresh]')?.addEventListener('click',()=>{void refresh();});
    screen.querySelector('[data-random]')?.addEventListener('click',()=>{seed.value=String(randomGameSeed());});
    form.addEventListener('submit',e=>{
      e.preventDefault();if(this.busy)return;
      const data=new FormData(form),n=parseGameSeed(seed.value),radius=Number(data.get('radius')),mode=data.get('mode')==='conflict'?'conflict':'peaceful';
      if(n===null){status.textContent='Enter a whole seed number between 0 and 4,294,967,295.';seed.focus();return;}
      if(!MAP_SIZES.some(s=>s.radius===radius)){status.textContent='Choose a map size.';return;}
      let named:string;try{named=normalizeGameName(name.value);}catch(e){status.textContent=errorMessage(e);name.focus();return;}
      void run(async()=>{
        // Let the browser paint progress before synchronous world generation.
        await new Promise<void>(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));if(!valid())return;
        const sim=new GameSimulation(n,radius,{coastal:this.coastal,geography:'regional-v2',mode});
        try{
          await this.store.initialize();
          const m=await this.store.create(named,createSavedGame(sim,initialView));if(valid())this.launch(sim,initialView,m,named);
        }catch(e){
          if(!valid())return;
          status.textContent=errorMessage(e);
          if(window.confirm(errorMessage(e)+'\nPlay temporarily without a durable save? Progress may be lost.'))this.launch(sim,initialView,null,named);
        }
      },'Generating and saving your world…');
    });
    void refresh();
  }

  private async commitActive(copyName?:string):Promise<GameMetadata>{
    if(!this.sim||!this.controller)throw new Error('No active game.');
    const generation=this.generation;this.saveStatus='Saving…';this.updateSaveInfo();
    const game=createSavedGame(this.sim,this.controller.saveView());
    try{const m=copyName!==undefined||!this.active?await this.store.create(copyName??this.gameName,game):
      await this.store.save(this.active.id,this.active.revision,game);
    if(generation===this.generation){this.active=m;this.gameName=m.name;}
    return m;}catch(e){if(generation===this.generation){this.saveStatus=errorMessage(e);this.updateSaveInfo();}throw e;}
  }
  private openGameMenu():void {
    if(!this.controller||!this.sim||this.dialog)return;
    const sim=this.sim,controller=this.controller,generation=this.generation;
    controller.releaseInput();this.scheduler?.tick(performance.now()/1000,false);
    const dialog=document.createElement('dialog');
    dialog.className='game-session-dialog';dialog.setAttribute('aria-labelledby','session-title');
    dialog.innerHTML=`
      <header class="session-header"><h2 id="session-title">Game menu</h2><button class="start-button secondary session-close" data-session="resume" aria-label="Resume game">✕</button></header>
      <h3 data-game-name></h3>
      <p class="session-world">${sim.mode==='conflict'?'Conflict (experimental)':'Peaceful'} · Seed ${sim.state.seed} · ${sim.state.tiles.size.toLocaleString('en-AU')} hexes</p>
      <div class="session-actions">
        <button class="start-button primary" data-session="resume">Resume game</button>
        <button class="start-button secondary" data-session="full-map">View full map (testing)</button>
        <button class="start-button secondary" data-session="save">Save game</button>
        <button class="start-button secondary" data-session="save-title">Save and return to title</button>
        <button class="start-button secondary" data-session="save-copy">Save as new game</button>
        <button class="start-button secondary" data-session="export-live">Export live recovery copy</button>
        <button class="start-button secondary" data-session="backups">Restore earlier backup</button>
        <button class="start-button secondary" data-session="load">Reload this game's save</button>
        <button class="start-button secondary" data-session="title">Return to title without saving</button>
      </div>
      <p class="session-save-info" data-session-save></p>
      <p class="session-status" role="status" aria-live="polite"></p>
      <p class="save-footnote">Saved on this browser and website only. Export a recovery copy if storage fails. Other named saves are not replaced.</p>`;
    this.dialog=dialog;this.root.append(dialog);dialog.showModal();
    const status=dialog.querySelector<HTMLElement>('.session-status')!,info=dialog.querySelector<HTMLElement>('[data-session-save]')!;
    const load=dialog.querySelector<HTMLButtonElement>('[data-session="load"]')!;
    const refreshInfo=()=>{this.updateSaveInfo();load.disabled=this.busy||!this.active;dialog.querySelector<HTMLButtonElement>('[data-session=backups]')!.disabled=this.busy||!this.active;};
    const setBusy=(value:boolean)=>{this.busy=value;dialog.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.disabled=value);refreshInfo();};
    const close=()=>{
      if(this.busy)return;dialog.close();dialog.remove();this.dialog=null;controller.releaseInput();
      this.root.querySelector<HTMLButtonElement>('[data-action="game-menu"]')?.focus();
    };
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.querySelectorAll<HTMLButtonElement>('[data-session]').forEach(btn=>btn.addEventListener('click',async()=>{
      if(this.busy)return;
      const action=btn.dataset.session;
      if(action==='resume'){close();return;}
      if(action==='full-map'){this.openFullMapPreview(dialog);return;}
      if(action==='title'){if(this.scheduler?.saving){status.textContent='A save is in progress. Please wait before leaving.';return;}if(window.confirm('Return to title? Changes since the last successful save will be lost.'))this.showTitle();return;}
      if(action==='load'&&!window.confirm('Reload this saved game? Unsaved changes will be lost.'))return;
      let copy:string|undefined;
      if(action==='save-copy'){const n=window.prompt('Name for the new save',Array.from(this.gameName+' copy').slice(0,80).join(''));if(n===null)return;copy=n;}
      setBusy(true);
      try{
        if(action==='export-live'){
          status.textContent='Preparing recovery file…';downloadFile(await makePortableFile(this.gameName,createSavedGame(sim,controller.saveView())));
          if(generation===this.generation)status.textContent='Live recovery exported, including unsaved progress. Your local save has not changed.';return;
        }
        if(action==='backups'){
          if(!this.active)return;
          if(!window.confirm('Restore an earlier save? Any unsaved progress will be lost.'))return;
          if(this.scheduler?.saving){status.textContent='Wait for the current save to finish.';return;}
          const m=await this.backupDialog(this.active);
          if(m&&generation===this.generation){const row=await this.store.read(m.id);if(generation!==this.generation)return;const restored=restoreSavedGame(row.game);this.launch(restored.sim,restored.view,row.metadata,row.metadata.name);}
          return;
        }
        if(action==='load'){
          if(this.scheduler?.saving){status.textContent='Wait for the current save to finish.';return;}
          if(!this.active)throw new Error('No durable save for this game.');
          status.textContent='Loading…';const row=await this.store.read(this.active.id);if(generation!==this.generation)return;
          const restored=restoreSavedGame(row.game);this.launch(restored.sim,restored.view,row.metadata,row.metadata.name);return;
        }
        status.textContent='Saving…';await this.scheduler?.request(true,copy);if(generation!==this.generation)return;
        refreshInfo();status.textContent='Game saved in this browser.';
        if(action==='save-title')this.showTitle();
      }catch(e){if(generation===this.generation)status.textContent=errorMessage(e);}
      finally{if(this.dialog===dialog)setBusy(false);}
    }));
    refreshInfo();if(this.saveStatus)status.textContent=this.saveStatus;
  }
  private updateSaveInfo():void {
    const indicator=this.root.querySelector<HTMLElement>('[data-local-save-status]');
    if(indicator){indicator.textContent=this.active?(this.saveStatus||'Saved '+date(this.active.savedAt)):(this.saveStatus||'Temporary game — not saved');indicator.title=this.active?'Last saved '+date(this.active.savedAt):'Save manually to create a durable game';}
    const info=this.dialog?.querySelector<HTMLElement>('[data-session-save]');if(!info)return;
    this.dialog?.querySelector('[data-game-name]')?.replaceChildren(this.gameName);
    info.textContent=this.active?'Last saved '+date(this.active.savedAt):'Temporary game — no durable save.';
    if(this.saveStatus)info.textContent+=' · '+this.saveStatus;
  }
  private async backupDialog(m:GameMetadata):Promise<GameMetadata|null>{
    const backups=await this.store.listRevisions(m.id);
    const dialog=document.createElement('dialog');dialog.className='game-session-dialog';dialog.setAttribute('aria-label','Saved game backups');
    const heading=document.createElement('h2');heading.textContent='Backups · '+m.name;
    const body=document.createElement('div');body.className='session-actions';
    const status=document.createElement('p');status.className='session-status';status.setAttribute('role','status');
    if(!backups.length)status.textContent='No earlier successful saves yet.';
    dialog.append(heading,body,status);this.root.append(dialog);
    return new Promise(resolve=>{
      let working=false;
      const close=(value:GameMetadata|null)=>{dialog.close();dialog.remove();resolve(value);};
      for(const rev of backups)body.append(button('Restore '+date(rev.savedAt)+' (revision '+rev.revision+')',async()=>{
        if(working||!window.confirm('Restore this backup as the current saved game?'))return;
        working=true;body.querySelectorAll('button').forEach(b=>b.disabled=true);status.textContent='Restoring…';
        try{close(await this.store.restoreRevision(m.id,m.revision,rev.revision));}
        catch(e){status.textContent=errorMessage(e);working=false;body.querySelectorAll('button').forEach(b=>b.disabled=false);}
      }));
      body.append(button('Cancel',()=>{if(!working)close(null);},true));
      dialog.addEventListener('cancel',e=>{e.preventDefault();if(!working)close(null);});dialog.showModal();
    });
  }

  private openFullMapPreview(previous:HTMLDialogElement):void {
    const sim=this.sim;if(!sim||this.dialog!==previous||this.busy)return;
    // Replace, rather than stack modal dialogs. tick() stays paused as long
    // as the session has either dialog. Normal fog/knowledge is untouched.
    const dialog=document.createElement('dialog');
    dialog.className='game-session-dialog full-map-dialog';
    dialog.setAttribute('aria-labelledby','preview-title');
    dialog.innerHTML=`
      <header class="session-header"><h2 id="preview-title">Full map preview</h2><button class="start-button secondary session-close" data-preview-back aria-label="Back to game menu">Back</button></header>
      <div class="preview-toolbar"><p class="session-world">${sim.mode==='conflict'?'Conflict (experimental)':'Peaceful'} · Seed ${sim.state.seed} · ${sim.state.tiles.size.toLocaleString('en-AU')} hexes · Read-only testing view</p>
        <div class="preview-controls" role="group" aria-label="Preview map controls">
          <button class="start-button secondary" data-preview-out aria-label="Zoom out">−</button><button class="start-button secondary" data-preview-in aria-label="Zoom in">+</button><button class="start-button secondary" data-preview-fit>Fit map</button>
        </div>
      </div>
      <div class="preview-canvas-wrap"><canvas data-map-preview tabindex="0" aria-label="Full generated terrain map. Drag or pinch to navigate; select a hex to inspect it."></canvas></div>
      <p class="preview-detail" data-preview-detail role="status">Select a tile to see terrain and production.</p>
      <div class="preview-legend" data-preview-legend aria-label="Map legend"></div>
    `;
    previous.close();previous.remove();
    this.dialog=dialog;this.root.append(dialog);dialog.showModal();
    const back=()=>{
      if(this.dialog!==dialog)return;
      this.mapPreview?.dispose();this.mapPreview=null;dialog.close();dialog.remove();this.dialog=null;
      this.openGameMenu();
    };
    dialog.querySelector('[data-preview-back]')?.addEventListener('click',back);
    dialog.addEventListener('cancel',e=>{e.preventDefault();back();});
    try {this.mapPreview=new FullMapPreview(dialog,sim.state.tiles,sim.state.radius);}
    catch(err){dialog.querySelector('[data-preview-detail]')!.textContent=errorMessage(err);}
  }

}
