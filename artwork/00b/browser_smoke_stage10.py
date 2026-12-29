"""Run the Section 10.02 real browser smoke using the production bundle."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import mimetypes, os
from urllib.parse import urlparse

root=Path(__file__).resolve().parents[2]
dist=root/'packages/web/dist'
out=root/'docs/evidence/stage-10.02'
out.mkdir(parents=True,exist_ok=True)

def setup(page):
    def route(r):
        file=dist/(urlparse(r.request.url).path.lstrip('/') or 'index.html')
        if file.is_file():
            r.fulfill(path=str(file),content_type=mimetypes.guess_type(str(file))[0] or 'application/octet-stream')
        else:r.fulfill(status=404,body='missing')
    page.route('http://civ.test/**',route)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto('http://civ.test/?debug=1')
    page.wait_for_function('window.__civ !== undefined')
    page.locator('[data-action=pause]').click()
    return errors

def open_tree(page,mobile=False):
    if mobile:page.locator('[data-action=more]').click()
    page.locator('[data-action=tech]').click()
    page.locator('.tech-tree-modal').wait_for()
    assert page.locator('.tech-lane-name').count()==3
    assert page.locator('.tech-age-head').count()==7
    assert page.locator('.tech-links path').count()>0

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
    for mobile in [False,True]:
        context=b.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},has_touch=mobile,is_mobile=mobile,device_scale_factor=1)
        page=context.new_page()
        errors=setup(page)
        page.evaluate('__civ.sim.state.metrics.totalUnitsDelivered.food=12') # test fixture with prior terminal deliveries
        open_tree(page,mobile)
        tree=page.locator('.tech-tree-modal')
        mode='mobile' if mobile else 'desktop'
        assert tree.is_visible()
        page.screenshot(path=str(out/f'company-{mode}.jpg'),type='jpeg',quality=80)
        money=page.evaluate('__civ.sim.state.playerMoney')
        page.locator('[data-ptech=pack_saddles]').click()
        assert page.evaluate('__civ.sim.state.playerMoney')==money-120
        assert page.locator('[data-ptech=pack_saddles]').count()==0
        page.locator('[data-tech-node=handcarts]').click()
        assert 'Planned' in page.locator('.tech-detail').inner_text()
        assert page.locator('[data-ptech]').count()==0
        # With keyboard focus in scroll view, arrow keys must not pan the game.
        scroll=page.locator('.tech-tree-scroll')
        scroll.focus()
        before=page.evaluate('({...__civ.renderer.camera})')
        page.keyboard.press('ArrowRight')
        page.wait_for_timeout(150)
        assert page.evaluate('({...__civ.renderer.camera})')==before
        # Select a node after horizontal scrolling and preserve selection/scroll.
        scroll.evaluate('(e)=>{e.scrollLeft=380}')
        page.locator('[data-tech-node=structural_carpentry]').click()
        assert 'Structural Carpentry' in page.locator('.tech-detail').inner_text()
        assert scroll.evaluate('(e)=>e.scrollLeft')>0
        page.locator('[data-tech-track=civ]').click()
        assert 'One shared nation' in tree.inner_text()
        assert page.locator('[data-tech-node=military_organisation]').count()==0
        page.screenshot(path=str(out/f'nation-{mode}.jpg'),type='jpeg',quality=80)
        page.locator('[data-sponsor]').click()
        assert page.evaluate('__civ.sim.state.civResearchPoints')==45
        page.locator('[data-tech-close]').click()
        # Actual known town hall contextual entry opens the same nation state.
        page.evaluate('''()=>{__civ.selectedHex={q:0,r:0};__civ.selectedVehicleId=null;__civ.renderContextMenu()}''')
        page.locator('[data-ctx=national_tech]').click()
        assert '45 / 55 pts' in page.locator('.tech-national-active').inner_text()
        assert not errors,errors
        print(f'{mode}: actual tree, selection, purchase, planned rejection, keyboard, scroll, national sponsorship and town hall passed')
        context.close()
    b.close()
