"""Native IndexedDB + UI evidence. Install Playwright Python and Chromium;
start npm run dev, then CHROMIUM_PATH=/path/to/chromium python scripts/browser-save-smoke.py.
Uses a disposable origin/profile, never a user's actual saves."""
import gzip, json, os, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

URL=os.environ.get('CIV_SAVE_TEST_URL','http://127.0.0.1:5173/')
OUT=Path('docs/evidence/stage-11.08'); OUT.mkdir(parents=True,exist_ok=True)
FIX=Path('packages/web/tests/fixtures/save-v1')
results={}
accept_dialogs=True
prompt_override=None
def handle_dialog(d):
    if not accept_dialogs:d.dismiss()
    else:d.accept((prompt_override if prompt_override is not None else d.default_value) if d.type=='prompt' else None)
def shot(page,name):page.screenshot(path=OUT/(name+'.jpg'),type='jpeg',quality=72)
def inert(page):
    page.route(URL+'save-qa',lambda r:r.fulfill(body='<html><title>Save QA</title></html>',content_type='text/html'))
    page.goto(URL+'save-qa')
def list_games(page):
    return page.evaluate("""async()=>{const {NamedGameStore}=await import('/src/ui/namedGameStore.ts');return (await new NamedGameStore().list()).map(({thumbnail,...m})=>({...m,thumbnailBytes:thumbnail?.size??0}));}""")
def card(page,id):return page.locator('[data-save-id="'+id+'"]')
def wait_count(page,count):expect(page.locator('[data-save-id]')).to_have_count(count,timeout=30000)
def game_menu(page):page.locator('[data-action=game-menu]').click();expect(page.locator('[data-session=save]')).to_be_visible()
def initialize(page,fixture):
    payload=gzip.open(FIX/(fixture+'.json.gz'),'rt').read()
    inert(page)
    page.evaluate("""async text=>{const {BrowserGameStore}=await import('/src/ui/gameSave.ts');const {decodeSavePayload}=await import('/src/ui/saveCodec.ts');await new BrowserGameStore().write(decodeSavePayload(text));}""",payload)
    page.goto(URL)
    wait_count(page,1)
    eq=page.evaluate("""async text=>{const {NamedGameStore}=await import('/src/ui/namedGameStore.ts');const {decodeSavePayload,encodeSavePayload}=await import('/src/ui/saveCodec.ts');const {restoreSavedGame,createSavedGame}=await import('/src/ui/gameSave.ts');const s=new NamedGameStore(),original=decodeSavePayload(text),[m]=await s.list(),row=await s.read(m.id),expected=restoreSavedGame(original);return {originalRetained:encodeSavePayload(await s.legacyRaw())===encodeSavePayload(original),migrationExact:encodeSavePayload(row.game)===encodeSavePayload(createSavedGame(expected.sim,expected.view,original.savedAt)),thumbnail:m.thumbnail?.size??0};}""",payload)
    assert eq['originalRetained'] and eq['migrationExact'] and 0<eq['thumbnail']<=98304,eq
    page.reload();wait_count(page,1)
    return eq

def launch(p):
    return p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
with sync_playwright() as p:
    # Separate process/profile for historical pre-10 versus Section 10.
    b=launch(p);page=b.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',handle_dialog)
    print('pre10',flush=True);results['pre10']=initialize(page,'pre10');assert not errors,errors
    b.close()
    b=launch(p);context=b.new_context(viewport={'width':1440,'height':900},accept_downloads=True);page=context.new_page()
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',handle_dialog)
    print('section10',flush=True);results['section10']=initialize(page,'section10')
    migrated=list_games(page)[0];mid=migrated['id']
    card(page,mid).locator('[data-continue]').click();expect(page.locator('#game-canvas')).to_be_visible(timeout=30000)
    game_menu(page);shot(page,'01-recovered-game-menu')
    page.locator('[data-session=save-title]').click();wait_count(page,1)
    print('fresh game',flush=True)
    # Fresh game via the actual title form, then independently duplicate.
    page.locator('#game-name').fill('Coastal railway')
    page.locator('input[name=radius][value="15"]').evaluate('(el)=>el.click()')
    page.locator('#world-seed').fill('12345')
    page.locator('[data-start]').click();expect(page.locator('#game-canvas')).to_be_visible(timeout=30000)
    page.wait_for_timeout(350);game_menu(page)
    with page.expect_download() as download:
        page.locator('[data-session=export-live]').click()
    live=download.value
    assert live.suggested_filename.endswith('.json.gz')
    page.locator('[data-session=save-title]').click();wait_count(page,2)
    fresh=next(m for m in list_games(page) if m['name']=='Coastal railway')
    assert fresh['revision']>=2
    card(page,fresh['id']).get_by_role('button',name='Duplicate').click();wait_count(page,3)
    prompt_override='Coastal railway renamed'
    card(page,fresh['id']).get_by_role('button',name='Rename').click()
    expect(card(page,fresh['id']).get_by_role('heading')).to_have_text(prompt_override);prompt_override=None
    print('import/export',flush=True)
    # Import actual committed export into an independent slot.
    with page.expect_download() as download:
        card(page,mid).get_by_role('button',name='Export').click()
    exported=download.value
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/exported.suggested_filename;exported.save_as(path);portable_bytes=path.read_bytes()
        accept_dialogs=False
        page.locator('[data-import-file]').set_input_files(str(path));expect(page.locator('.start-status')).to_contain_text('Import cancelled');wait_count(page,3)
        accept_dialogs=True
        with page.expect_file_chooser() as chooser:page.locator('[data-import]').click()
        chooser.value.set_files(str(path));wait_count(page,4)
        after=list_games(page)
        imported=next(m for m in after if m['name']==migrated['name'] and m['id']!=mid)
        assert imported['seed']==migrated['seed']
        page.locator('[data-import-file]').set_input_files({'name':'invalid.json','mimeType':'application/json','buffer':b'{"magic":"invalid"}'})
        expect(page.locator('.start-status')).to_contain_text('not a CivTransport');wait_count(page,4)
    print('backup',flush=True)
    # Inspect real browser health, native thumbnails, then backup recovery.
    expect(page.locator('[data-storage-health]')).to_contain_text('Browser persistence')
    page.locator('[data-refresh]').click();wait_count(page,4)
    page.wait_for_function("Array.from(document.querySelectorAll('.save-thumbnail img')).every(img=>img.complete&&img.naturalWidth===256)")
    page.locator('[data-saves]').evaluate('(el)=>el.scrollTop=0')
    page.locator('.start-screen').evaluate('(el)=>el.scrollTop=0')
    shot(page,'02-library-desktop')
    page.locator('[data-storage-health]').scroll_into_view_if_needed();shot(page,'06-storage-desktop')
    protect=page.locator('[data-protect]')
    if protect.is_visible():
        protect.focus();page.keyboard.press('Enter');expect(page.locator('.start-status')).to_contain_text('persistence',timeout=15000)
    card(page,fresh['id']).get_by_role('button',name='Backups').click()
    expect(page.get_by_role('dialog',name='Saved game backups')).to_be_visible()
    shot(page,'03-backup-preview')
    page.get_by_role('dialog',name='Saved game backups').get_by_role('button',name='Restore',exact=False).first.click()
    wait_count(page,4)
    expect(page.get_by_role('dialog',name='Saved game backups')).to_have_count(0)
    print('two tabs',flush=True)
    # Real second tab and optimistic revision conflict.
    other=context.new_page();inert(other)
    m=next(x for x in list_games(page) if x['id']==fresh['id'])
    changes=other.evaluate("""async m=>{const {NamedGameStore}=await import('/src/ui/namedGameStore.ts');const s=new NamedGameStore(),row=await s.read(m.id);row.game.view.camera.x+=7;row.game.savedAt=Date.now();return (await s.save(m.id,m.revision,row.game)).revision;}""",m)
    stale=page.evaluate("""async m=>{const {NamedGameStore}=await import('/src/ui/namedGameStore.ts');const s=new NamedGameStore(),row=await s.read(m.id);try{await s.save(m.id,m.revision,row.game);return 'unexpected';}catch(e){return e.code;}}""",m)
    assert changes==m['revision']+1 and stale=='stale'
    print('native blocked',flush=True)
    # Native blocked upgrade on a fresh database held open from another tab.
    other.evaluate("""async()=>{window.heldDb=await new Promise((resolve,reject)=>{const r=indexedDB.open('save-qa-blocked',1);r.onupgradeneeded=()=>r.result.createObjectStore('games');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}""")
    blocked=page.evaluate("""async()=>{const {NamedGameStore}=await import('/src/ui/namedGameStore.ts');try{await new NamedGameStore(indexedDB,'save-qa-blocked').initialize();return 'unexpected';}catch(e){return e.code;}}""")
    assert blocked=='blocked',blocked
    other.evaluate("window.heldDb.close()")
    assert page.evaluate("""async()=>{const {NamedGameStore}=await import('/src/ui/namedGameStore.ts');return (await new NamedGameStore(indexedDB,'save-qa-blocked').initialize()).status;}""")=='none'
    other.close();page.bring_to_front()
    print('delete',flush=True)
    # Delete a single independent slot, not other games.
    page.locator('[data-refresh]').click();wait_count(page,4)
    card(page,imported['id']).get_by_role('button',name='Delete').click();wait_count(page,3)
    assert mid in [x['id'] for x in list_games(page)]
    results['desktop']={'actual_file_download_import':True,'cancelled_import_no_slots':True,'rename':True,'native_stale':stale,'native_blocked':blocked,'backup_restore':True,'delete_independent':True,'errors':errors}
    assert not errors,errors
    b.close()
    b=launch(p);mobile=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True)
    errors=[];mobile.on('pageerror',lambda e:errors.append(str(e)));mobile.on('dialog',handle_dialog)
    mobile.goto(URL);wait_count(mobile,0)
    expect(mobile.get_by_text('No saved games yet.')).to_be_visible()
    mobile.locator('[data-import-file]').set_input_files({'name':'cross-profile.json.gz','mimeType':'application/gzip','buffer':portable_bytes});wait_count(mobile,1)
    imported_exact=mobile.evaluate("""async bytes=>{const {readPortableFile}=await import('/src/ui/portableSave.ts');const {NamedGameStore}=await import('/src/ui/namedGameStore.ts');const {encodeSavePayload}=await import('/src/ui/saveCodec.ts');const expected=await readPortableFile(new Blob([Uint8Array.from(bytes)])),store=new NamedGameStore(),[m]=await store.list();return m.name===expected.name&&encodeSavePayload((await store.read(m.id)).game)===encodeSavePayload(expected.game);}""",list(portable_bytes))
    assert imported_exact
    assert mobile.locator('.start-screen').evaluate('(el)=>el.scrollWidth<=el.clientWidth+1'), 'mobile horizontal overflow'
    shot(mobile,'04-library-mobile')
    mobile.locator('[data-continue]').tap();expect(mobile.locator('#game-canvas')).to_be_visible(timeout=30000)
    mobile.locator('[data-action=game-menu]').tap();expect(mobile.locator('[data-session=save]')).to_be_visible()
    shot(mobile,'05-menu-mobile')
    mobile.locator('[data-session=save-title]').tap();wait_count(mobile,1)
    assert not errors,errors
    mobile.locator('[data-storage-health]').scroll_into_view_if_needed();shot(mobile,'07-storage-mobile')
    results['mobile']={'viewport':'390x844 DPR2 touch emulation','save_and_load':True,'clean_profile_import_exact':imported_exact,'errors':errors}
    b.close()
(OUT/'browser-results.json').write_text(json.dumps(results,indent=2)+'\n')
print(json.dumps(results,indent=2))
