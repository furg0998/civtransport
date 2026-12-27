"""Mobile and desktop input smoke against the actual production bundle.

Run: npm run build && python artwork/00b/browser_smoke_mobile.py
Requires Python Playwright and a Chromium browser.
"""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os
import mimetypes
from urllib.parse import urlparse

# Run after npm run build; no web server or external network required.
DIST = Path(__file__).resolve().parents[2] / 'packages/web/dist'
assert (DIST / 'index.html').is_file(), 'Run npm run build first'
BROWSER_OPTIONS = {'args': ['--no-sandbox', '--disable-dev-shm-usage']}
if os.environ.get('CHROMIUM_PATH'):
    BROWSER_OPTIONS['executable_path'] = os.environ['CHROMIUM_PATH']
if os.environ.get('CHROMIUM_SINGLE_PROCESS'):
    BROWSER_OPTIONS['args'] += ['--no-zygote', '--disable-gpu', '--single-process']
def setup(page):
    def route(r):
        path=urlparse(r.request.url).path
        file=DIST / (path.lstrip('/') or 'index.html')
        if file.is_file():
            r.fulfill(path=str(file),content_type=mimetypes.guess_type(str(file))[0] or 'application/octet-stream')
        else: r.fulfill(status=404,body='missing')
    page.route('http://civ.test/**',route)
    errors=[]
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.goto('http://civ.test/?debug=1')
    page.wait_for_function('window.__civ !== undefined')
    page.wait_for_timeout(300)
    return errors

def state(page):
    return page.evaluate('''() => ({camera: {...__civ.renderer.camera}, selected: __civ.selectedHex, mode: __civ.mode, draft: [...__civ.roadPlanner.path], origin: __civ.orderOriginHex, vehicle:__civ.selectedVehicleId, money:__civ.sim.state.playerMoney})''')

def touch(cdp, typ, *pts):
    cdp.send('Input.dispatchTouchEvent',{'type':typ,'touchPoints':[{'x':x,'y':y,'id':i} for i,x,y in pts]})

def drag(cdp, a,b):
    touch(cdp,'touchStart',(1,*a))
    touch(cdp,'touchMove',(1,*b))
    touch(cdp,'touchEnd')

def pinch(cdp, a,b,c,d):
    touch(cdp,'touchStart',(1,*a),(2,*b))
    touch(cdp,'touchMove',(1,*c),(2,*d))
    touch(cdp,'touchEnd')

def at_tile(page,q,r):
    # Camera is repositioned only for test setup to put the intended tile in clear map space.
    pt=page.evaluate('''([q,r]) => {
      const c=__civ;
      const t=c.renderer.sortedTiles.findIndex(t=>t.q===q&&t.r===r);
      const p=c.renderer.tileCenters[t];
      c.renderer.camera.x=p.x; c.renderer.camera.y=p.y;
      return c.renderer.worldToScreen(p.x,p.y);
    }''',[q,r])
    assert page.evaluate('([x,y])=>document.elementFromPoint(x,y)?.id', [pt['x'],pt['y']]) == 'game-canvas',pt
    page.touchscreen.tap(pt['x'],pt['y'])

with sync_playwright() as p:
    b=p.chromium.launch(**BROWSER_OPTIONS)
    context=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2)
    page=context.new_page()
    errors=setup(page)
    cdp=context.new_cdp_session(page)
    assert page.locator('[data-map-action=in]').is_visible()
    assert page.locator('[data-action=more]').is_visible()
    page.locator('[data-action=pause]').tap()
    at_tile(page,3,-2)
    assert state(page)['selected']=={'q':3,'r':-2},state(page)
    m=page.locator('.tile-menu')
    assert m.is_visible()
    page.locator('[data-ctx=build_road]').tap()
    page.locator("[data-road-surface=trail]").tap()
    draft=state(page)
    assert draft['mode']=='build_road'
    drag(cdp,(150,300),(210,340))
    after=state(page)
    assert draft['draft']==after['draft'] and draft['money']==after['money'] and draft['camera']!=after['camera'],after
    pinch(cdp,(120,330),(250,330),(75,330),(295,330))
    pinched=state(page)
    assert pinched['camera']['zoom']>after['camera']['zoom'] and pinched['draft']==draft['draft'],pinched
    page.locator('[data-map-action=in]').tap()
    assert state(page)['camera']['zoom']>pinched['camera']['zoom']
    page.locator('[data-map-action=home]').tap()
    assert state(page)['camera']=={'x':0,'y':0,'zoom':1.3}
    at_tile(page,4,-2)
    assert len(state(page)['draft'])==2,state(page)
    page.locator('[data-banner=undo]').tap()
    assert len(state(page)['draft'])==1
    at_tile(page,4,-2)
    page.locator('[data-banner=confirm]').tap()
    assert state(page)['mode']=='inspect' and state(page)['money']<draft['money'],state(page)
    page.locator('[data-action=more]').tap()
    assert page.locator('[data-action=quickstart]').is_visible()
    page.locator('[data-action=quickstart]').tap()
    assert page.locator('.fleet-strip').count()==0
    page.locator('[data-action=more]').tap()
    page.locator('[data-action=fleet]').tap()
    assert page.locator('[data-fleet-vehicle]').count()>=3
    page.locator('[data-fleet-status]').select_option('Paused')
    assert page.locator('[data-fleet-vehicle]').count()==0
    page.locator('[data-fleet-reset]').tap()
    assert page.locator('[data-fleet-vehicle]').count()>=3
    page.locator('[data-sort=earned]').tap()
    assert page.locator('[data-sort=earned]').locator('..').get_attribute('aria-sort')=='descending'
    page.locator('[data-fleet-vehicle]').first.tap()
    page.locator('[data-vctx=assign]').tap()
    assert state(page)['mode']=='pick_origin'
    before=state(page)
    pinch(cdp,(120,330),(250,330),(95,330),(275,330))
    assert state(page)['origin']==before['origin']
    at_tile(page,-3,1)
    assert state(page)['mode']=='pick_destination'
    before=state(page)
    drag(cdp,(150,300),(200,340))
    assert state(page)['mode']=='pick_destination' and state(page)['origin']==before['origin']
    at_tile(page,0,0)
    assert state(page)['mode']=='inspect', state(page)
    assert not errors, errors
    print('Portrait: road plan, pinch, pan, zoom, Home, Undo, Build and delivery passed')
    page.set_viewport_size({'width':844,'height':390})
    page.wait_for_timeout(300)
    assert page.locator('[data-map-action=home]').is_visible()
    page.locator('[data-map-action=home]').tap()
    at_tile(page,3,-2)
    assert page.locator('.tile-menu').is_visible()
    page.locator('[data-ctx=build_road]').tap()
    assert page.locator('[data-banner=done]').is_visible()
    page.locator('[data-banner=done]').tap()
    assert state(page)['mode']=='inspect'
    print('Landscape: tap, build mode and cancel passed')
    b.close()
    b=p.chromium.launch(**BROWSER_OPTIONS)
    # Desktop can use the same UI through mouse and keyboard.
    context=b.new_context(viewport={'width':1280,'height':800})
    page=context.new_page()
    errors=setup(page)
    page.mouse.click(640,400)
    assert state(page)['selected'] is not None
    before=state(page)
    page.mouse.move(500,450); page.mouse.down(); page.mouse.move(560,480,steps=5); page.mouse.up()
    assert state(page)['selected']==before['selected'] and state(page)['camera']!=before['camera']
    before=state(page)
    page.mouse.wheel(0,-200)
    page.wait_for_timeout(100)
    assert state(page)['camera']['zoom']>before['camera']['zoom']
    page.keyboard.press('Escape')
    assert state(page)['selected'] is None
    assert not errors,errors
    print('Desktop: click, drag, wheel and Escape passed')
    b.close()
