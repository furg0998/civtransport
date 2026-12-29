import {GameSimulation, MAP_SIZES, mapTileCount} from '@civtransport/sim';
import {AppController} from './appController.js';
import {FullMapPreview} from './fullMapPreview.js';
import {BrowserGameStore, createSavedGame, parseGameSeed, randomGameSeed, restoreSavedGame, savedGameMetadata, type SavedView} from './gameSave.js';

const artwork=new URL('../../../../docs/evidence/stage-08-feedback/new-settlement.jpg',import.meta.url).href;
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
type Storage=Pick<BrowserGameStore,'read'|'write'>;
function saveLabel(value:unknown):string|null {
  const m=savedGameMetadata(value);if(!m)return null;
  const size=MAP_SIZES.find(s=>s.radius===m.radius)?.label??'Custom';
  return `${size} · Seed ${m.seed} · Y${m.year} ${months[m.month-1]} · ${m.mode==='conflict'?'Conflict':'Peaceful'}`;
}
function errorMessage(error:unknown):string {
  if(error instanceof Error&&error.name==='QuotaExceededError')return 'Browser storage is full. Your previous save was not replaced.';
  return error instanceof Error?error.message:'Browser storage is unavailable.';
}

/** One session and one animation loop; switching games disposes global input
 * listeners. No simulation exists or advances behind the title screen. */
export class GameSession {
  private controller:AppController|null=null;
  private sim:GameSimulation|null=null;
  private dialog:HTMLDialogElement|null=null;
  private mapPreview:FullMapPreview|null=null;
  private generation=0;
  private busy=false;
  constructor(private readonly root:HTMLElement,private readonly store:Storage=new BrowserGameStore(),private readonly coastal=false){
    this.showTitle();
  }
  tick(time:number,dt:number):void {
    if(this.controller&&!this.dialog&&!this.busy)this.controller.tick(time,dt);
  }

  private launch(sim:GameSimulation,view?:SavedView):void {
    this.generation++;this.mapPreview?.dispose();this.mapPreview=null;this.dialog?.remove();this.dialog=null;
    this.controller?.dispose();this.sim=sim;
    this.controller=new AppController(this.root,sim,()=>this.openGameMenu(),view);
    this.busy=false;
  }

  private showTitle():void {
    this.generation++;const generation=this.generation;
    this.mapPreview?.dispose();this.mapPreview=null;this.dialog?.remove();this.dialog=null;
    this.controller?.dispose();this.controller=null;this.sim=null;this.busy=false;
    this.root.removeAttribute('data-map-mode');
    this.root.innerHTML=`
      <main class="start-screen" aria-labelledby="game-title">
        <div class="start-landscape" aria-hidden="true"></div>
        <section class="start-panel">
          <header class="start-header">
            <h1 id="game-title">Civ<span>Transport</span></h1>
            <p>Build routes. Connect settlements. Explore the world.</p>
          </header>
          <section class="saved-game-panel" aria-label="Saved game">
            <div><h2>Continue game</h2><p data-save-info>Checking browser save…</p></div>
            <button type="button" class="start-button secondary" data-continue disabled>Continue</button>
          </section>
          <form class="new-game-form">
            <h2>New game</h2>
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
          <p class="start-status" role="status" aria-live="polite"></p>
          <p class="save-footnote">One local save slot. Starting a new game does not overwrite it.</p>
        </section>
      </main>`;
    const screen=this.root.querySelector<HTMLElement>('.start-screen')!;
    // Existing in-game art, not an external image. Decorative only.
    screen.style.setProperty('--start-landscape',`url("${artwork}")`);
    const form=screen.querySelector<HTMLFormElement>('.new-game-form')!;
    const seed=screen.querySelector<HTMLInputElement>('#world-seed')!;
    const status=screen.querySelector<HTMLElement>('.start-status')!;
    const info=screen.querySelector<HTMLElement>('[data-save-info]')!;
    const cont=screen.querySelector<HTMLButtonElement>('[data-continue]')!;
    const setBusy=(value:boolean)=>{
      this.busy=value;form.querySelectorAll<HTMLInputElement|HTMLButtonElement>('button,input').forEach(e=>e.disabled=value);
      cont.disabled=value||!cont.dataset.available;
    };
    screen.querySelector('[data-random]')?.addEventListener('click',()=>{seed.value=String(randomGameSeed());});
    form.addEventListener('submit',e=>{
      e.preventDefault();if(this.busy)return;
      const data=new FormData(form),n=parseGameSeed(seed.value),radius=Number(data.get('radius')),mode=data.get('mode')==='conflict'?'conflict':'peaceful';
      if(n===null){status.textContent='Enter a whole seed number between 0 and 4,294,967,295.';seed.focus();return;}
      if(!MAP_SIZES.some(s=>s.radius===radius)){status.textContent='Choose a map size.';return;}
      setBusy(true);status.textContent='Generating your world…';
      // Yield a frame so the status is visible before large-map generation.
      requestAnimationFrame(()=>setTimeout(()=>{
        if(generation!==this.generation)return;
        try{this.launch(new GameSimulation(n,radius,{coastal:this.coastal,geography:'regional-v2',mode}));}
        catch(err){status.textContent=errorMessage(err);setBusy(false);}
      },0));
    });
    cont.addEventListener('click',async()=>{
      if(this.busy)return;setBusy(true);status.textContent='Loading saved game…';
      try{
        const value=await this.store.read();if(generation!==this.generation)return;
        if(!value)throw new Error('No saved game was found.');
        const restored=restoreSavedGame(value);this.launch(restored.sim,restored.view);
      }catch(err){if(generation===this.generation){status.textContent=errorMessage(err);setBusy(false);}}
    });
    void this.store.read().then(value=>{
      if(generation!==this.generation)return;
      const label=saveLabel(value);
      info.textContent=label??(value?'Save is incompatible with this version.':'No saved game yet.');
      if(label){cont.dataset.available='true';cont.disabled=this.busy;}
    }).catch(err=>{if(generation===this.generation){info.textContent='Local saves unavailable';status.textContent=errorMessage(err);}});
  }

  private openGameMenu():void {
    if(!this.controller||!this.sim||this.dialog)return;
    const sim=this.sim,controller=this.controller;
    controller.releaseInput();
    const dialog=document.createElement('dialog');
    dialog.className='game-session-dialog';dialog.setAttribute('aria-labelledby','session-title');
    dialog.innerHTML=`
      <header class="session-header"><h2 id="session-title">Game menu</h2><button class="start-button secondary session-close" data-session="resume" aria-label="Resume game">✕</button></header>
      <p class="session-world">${sim.mode==='conflict'?'Conflict (experimental)':'Peaceful'} · Seed ${sim.state.seed} · ${sim.state.tiles.size.toLocaleString('en-AU')} hexes</p>
      <div class="session-actions">
        <button class="start-button primary" data-session="resume">Resume game</button>
        <button class="start-button secondary" data-session="full-map">View full map (testing)</button>
        <button class="start-button secondary" data-session="save">Save game</button>
        <button class="start-button secondary" data-session="save-title">Save and return to title</button>
        <button class="start-button secondary" data-session="load" disabled>Load saved game</button>
        <button class="start-button secondary" data-session="title">Return to title without saving</button>
      </div>
      <p class="session-save-info" data-session-save>Checking browser save…</p>
      <p class="session-status" role="status" aria-live="polite"></p>
      <p class="save-footnote">Saved on this browser and website only. Saving replaces the previous local save.</p>`;
    this.dialog=dialog;this.root.append(dialog);dialog.showModal();
    const status=dialog.querySelector<HTMLElement>('.session-status')!,info=dialog.querySelector<HTMLElement>('[data-session-save]')!;
    const load=dialog.querySelector<HTMLButtonElement>('[data-session="load"]')!;
    let canLoad=false;
    const setBusy=(value:boolean)=>{
      this.busy=value;dialog.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.disabled=value);
      load.disabled=value||!canLoad;
    };
    const close=()=>{
      if(this.busy)return;
      dialog.close();dialog.remove();this.dialog=null;controller.releaseInput();
      this.root.querySelector<HTMLButtonElement>('[data-action="game-menu"]')?.focus();
    };
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.querySelectorAll<HTMLButtonElement>('[data-session]').forEach(btn=>btn.addEventListener('click',async()=>{
      if(this.busy)return;
      const action=btn.dataset.session;
      if(action==='resume'){close();return;}
      if(action==='full-map'){this.openFullMapPreview(dialog);return;}
      if(action==='title'){
        if(window.confirm('Return to title? Changes since the last save will be lost.'))this.showTitle();return;
      }
      if(action==='load'&&!window.confirm('Load the local save? Unsaved changes in this game will be lost.'))return;
      setBusy(true);
      try{
        if(action==='load'){
          status.textContent='Loading…';const value=await this.store.read();
          if(!value)throw new Error('No saved game was found.');
          const restored=restoreSavedGame(value);this.launch(restored.sim,restored.view);return;
        }
        status.textContent='Saving…';const game=createSavedGame(sim,controller.saveView());
        await this.store.write(game);canLoad=true;info.textContent=saveLabel(game)!;
        status.textContent='Game saved in this browser.';
        if(action==='save-title'){this.showTitle();return;}
      }catch(err){status.textContent=errorMessage(err);}
      finally{if(this.dialog===dialog)setBusy(false);}
    }));
    void this.store.read().then(value=>{
      if(this.dialog!==dialog||this.busy)return;
      const label=saveLabel(value);canLoad=!!label;load.disabled=!canLoad;
      info.textContent=label??(value?'Save is incompatible with this version.':'No saved game yet.');
    }).catch(err=>{if(this.dialog===dialog&&!this.busy){info.textContent='Local saves unavailable';status.textContent=errorMessage(err);}});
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
