"""Browser interaction evidence for optional conflict, including controlled renderer fixture.
Run npm run build; python scripts/browser-conflict-smoke.py. Uses production assets via local route fulfillment."""
import mimetypes, os, json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

DIST=Path('packages/web/dist')
OUT=Path('docs/evidence/stage-09g/browser');OUT.mkdir(parents=True,exist_ok=True)

def setup(page, query=''):
    errors=[]
    def asset(route):
        f=DIST/(urlparse(route.request.url).path.lstrip('/') or 'index.html')
        route.fulfill(path=str(f),content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream') if f.is_file() else route.fulfill(status=404)
    page.route('http://civ.test/**',asset);page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto('http://civ.test/'+query,wait_until='networkidle')
    return errors

def shot(page,name):page.screenshot(path=OUT/(name+'.jpg'),type='jpeg',quality=77)

def start(page,mode='conflict'):
    page.locator('input[name=radius][value="15"]').check()
    page.locator(f'input[name=mode][value="{mode}"]').check()
    page.locator('#world-seed').fill('42')
    page.locator('[data-start]').click()
    expect(page.locator('#game-canvas')).to_be_visible(timeout=15000)

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1440,'height':900},device_scale_factor=1)
    errors=setup(page)
    expect(page.locator('input[name=mode][value=peaceful]')).to_be_checked()
    shot(page,'01-title-desktop')
    start(page)
    page.locator('[data-action=game-menu]').click()
    expect(page.locator('.session-world')).to_contain_text('Conflict (experimental)')
    page.locator('[data-session=save-title]').click()
    expect(page.locator('[data-save-info]')).to_contain_text('Conflict')
    expect(page.locator('input[name=mode][value=peaceful]')).to_be_checked()
    page.reload(wait_until='networkidle')
    page.locator('[data-continue]').click()
    expect(page.locator('#game-canvas')).to_be_visible()
    page.locator('[data-action=game-menu]').click()
    expect(page.locator('.session-world')).to_contain_text('Conflict (experimental)')
    shot(page,'02-restore-conflict')
    page.locator('[data-session=title]').click()
    start(page,'peaceful')
    expect(page.locator('[data-action=defence-alert]')).to_have_count(0)
    assert not errors,errors

    mobile=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2)
    errors=setup(mobile)
    shot(mobile,'03-title-mobile')
    start(mobile)
    mobile.locator('[data-action=game-menu]').tap()
    expect(mobile.locator('.session-world')).to_contain_text('Conflict')
    mobile.locator('[data-session=save-title]').tap()
    expect(mobile.locator('[data-save-info]')).to_contain_text('Conflict')
    assert not errors,errors

    # Explicit controlled art/picking fixture, not fabricated natural trajectory.
    debug=browser.new_page(viewport={'width':1440,'height':900},device_scale_factor=1)
    errors=setup(debug,'?debug=1&conflict=1&geography=regional-v2')
    debug.wait_for_function('window.__civ && window.__civ.renderer.transportArt.ready')
    fixture=debug.evaluate('''() => {
      const ctrl=window.__civ,s=ctrl.sim.state,c=s.conflict,city=s.cities[0];
      ctrl.paused=true;
      const center=city.center;
      const candidates=[...s.tiles.values()].filter(t=>s.discovered[t.q+','+t.r]&&t.building==='none'&&t.terrain!=='river'&&t.terrain!=='mountain'&&Math.max(Math.abs(t.q-center.q),Math.abs(t.r-center.r),Math.abs(t.q-center.q+t.r-center.r))===2);
      const positions=candidates.slice(0,4).map(t=>({q:t.q,r:t.r}));
      if(positions.length<4)throw Error('fixture lacks four observed tiles');
      const [site,scout,cityUnit,rebelUnit]=positions;
      c.camps=[{id:'camp-1',pos:site,eligibleCityId:city.id,foundedMonth:12,phase:'scouting',nextAction:999}];
      c.sightings=[{id:'camp-1',pos:site,seenAt:0}];
      c.scouts=[{id:'scout-2',campId:'camp-1',pos:scout,progress:0,entry:0,path:[],known:{},visited:{},deadline:999,returning:false,health:60}];
      c.alerts=[{id:'alert-3',cityId:city.id,campId:'camp-1',observed:scout,reported:false,at:0}];
      c.infantry=[['city',city.id,cityUnit],['rebel','camp-1',rebelUnit]].map(([faction,homeId,pos],i)=>({id:'infantry-'+(i+4),kind:'infantry',faction,homeId,pos,health:100,progress:0,entry:0,path:[],nextPlan:0,status:'garrison',known:{}}));
      c.nextId=6;
      ctrl.refreshUI();
      return {positions,visible:ctrl.sim.knownConflictPeople.map(g=>g.role)};
    }''')
    assert set(fixture['visible'])=={'scout','city','rebel'},fixture
    debug.wait_for_timeout(300)
    expect(debug.locator('[data-action=defence-alert]')).to_be_visible()
    shot(debug,'04-conflict-overview')
    debug.locator('[data-action=defence-alert]').click()
    expect(debug.get_by_text('Defence training needs wood',exact=False).first).to_be_visible()
    shot(debug,'05-defence-tasks')
    debug.keyboard.press('Escape')
    debug.evaluate('''() => {const c=window.__civ;c.renderer.camera.zoom=2.5;c.refreshUI()}''')
    debug.wait_for_timeout(250)
    pt=debug.evaluate('''() => {const r=window.__civ.renderer,p=r.conflictPositions.get('infantry-4');return r.worldToScreen(p.x,p.y-8)}''')
    debug.mouse.click(pt['x'],pt['y'])
    expect(debug.get_by_text('City infantry',exact=True).first).to_be_visible()
    expect(debug.get_by_text('Autonomous · inspect only',exact=True)).to_be_visible()
    shot(debug,'06-inspect-infantry')
    # Remove friendly observation by moving hostile beyond actual city vision, even though explored.
    filtered=debug.evaluate('''() => {
      const c=window.__civ,s=c.sim.state,g=s.conflict.scouts[0],city=s.cities[0];
      const t=[...s.tiles.values()].find(t=>s.discovered[t.q+','+t.r]&&Math.max(Math.abs(t.q-city.center.q),Math.abs(t.r-city.center.r),Math.abs(t.q-city.center.q+t.r-city.center.r))>=5);
      if(!t)return null;g.pos={q:t.q,r:t.r};return c.sim.knownConflictPeople.some(x=>x.id===g.id);
    }''')
    assert filtered is False,filtered
    assert not errors,errors
    browser.close()
print(json.dumps({'title_mode_save_restore_desktop':'PASS','touch_title_mode_save':'PASS','controlled_conflict_canvas_picking_and_tasks':'PASS','known_terrain_unobserved_hostile':'PASS','viewport':'1440x900 DPR1 / 390x844 DPR2'}))
