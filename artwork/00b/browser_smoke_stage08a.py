"""Prompt 08a browser / touch smoke. Run npm run build, then
CHROMIUM_PATH=/path/to/chromium python artwork/00b/browser_smoke_stage08a.py.
Debug hook is used for positioning and controlled unit observation only.
Normal gameplay has no reveal button.
"""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

DIST = Path('packages/web/dist')
OUT = Path(os.environ.get('CIV_STAGE08A_BROWSER_OUT', 'docs/evidence/stage-08a/browser'))
OUT.mkdir(parents=True, exist_ok=True)
def setup(page):
    def asset(route):
        f = DIST / (urlparse(route.request.url).path.lstrip('/') or 'index.html')
        if f.is_file():
            route.fulfill(path=str(f), content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
        else:
            route.fulfill(status=404, body='missing')
    page.route('http://civ.test/**', asset)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('http://civ.test/?debug=1', wait_until='networkidle')
    page.wait_for_function("__civ.renderer.stats.art?.assetState==='ready'")
    assert page.evaluate('Object.keys(__civ.sim.state.discovered).length') == 91
    return errors

def focus(page, q, r, known):
    return page.evaluate('''([q,r,known])=>{
        const c=__civ,t=known?c.sim.getKnownTile({q,r}):null;
        const x=30*Math.sqrt(3)*(q+r/2),y=30*1.5*r*.78-(t?.elevation??0)*9*30/52;
        c.renderer.camera={x,y,zoom:1.3};return c.renderer.worldToScreen(x,y);
    }''', [q, r, known])

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),
        args=['--no-sandbox','--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width':1440,'height':900},device_scale_factor=1)
    errors = setup(page)
    page.locator('[data-action=pause]').click()
    page.screenshot(path=OUT/'01-normal.png')
    page.evaluate("__civ.renderer.camera={x:0,y:0,zoom:.62}")
    page.wait_for_timeout(100)
    page.screenshot(path=OUT/'02-overview.png')
    pt = focus(page, 6, 0, False)
    page.mouse.move(pt['x'], pt['y'])
    page.wait_for_timeout(100)
    assert 'Unexplored territory' in page.locator('.tooltip').inner_text() if page.locator('.tooltip').count() else page.get_by_text('Unexplored territory').is_visible()
    page.mouse.click(pt['x'], pt['y'])
    assert page.locator('.tile-menu').count() == 0
    pt = focus(page, 5, 0, True)
    page.mouse.click(pt['x'], pt['y'])
    page.locator('[data-ctx=build_road]').click()
    before = page.evaluate('({money:__civ.sim.state.playerMoney,draft:__civ.roadPlanner.path})')
    pt = focus(page, 6, 0, False)
    page.mouse.click(pt['x'], pt['y'])
    assert page.evaluate('({money:__civ.sim.state.playerMoney,draft:__civ.roadPlanner.path})') == before
    page.screenshot(path=OUT/'03-fog-blocked.png')
    page.evaluate("__civ.sim.revealFromObservation({q:6,r:0},1)")
    page.wait_for_timeout(100)
    assert page.evaluate('Object.keys(__civ.sim.state.discovered).length') == 97
    assert page.evaluate("__civ.sim.getKnownTile({q:6,r:0})!==undefined")
    page.screenshot(path=OUT/'04-revealed.png')
    assert not errors, errors

    context = browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2)
    mobile = context.new_page()
    errors = setup(mobile)
    mobile.locator('[data-action=pause]').tap()
    pt = focus(mobile, 6, 0, False)
    mobile.touchscreen.tap(pt['x'],pt['y'])
    assert mobile.locator('.tile-menu').count() == 0
    pt = focus(mobile, 0, 0, True)
    mobile.touchscreen.tap(pt['x'],pt['y'])
    assert mobile.locator('.tile-menu').is_visible()
    mobile.locator('[data-map-action=in]').tap()
    cdp = context.new_cdp_session(mobile)
    before=mobile.evaluate("({...__civ.renderer.camera})")
    def touch(kind,points):
        cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[{'id':i,'x':x,'y':y} for i,(x,y) in enumerate(points)]})
    touch('touchStart',[(120,310),(260,310)])
    touch('touchMove',[(90,330),(290,330)])
    touch('touchEnd',[])
    after=mobile.evaluate("({...__civ.renderer.camera})")
    assert before!=after
    mobile.screenshot(path=OUT/'05-mobile.png')
    assert not errors, errors
    browser.close()
print('Desktop and mobile fog interaction smoke passed')
