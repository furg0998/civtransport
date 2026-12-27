"""Prompt 02 live-app interaction evidence. Run npm run build, then
CHROMIUM_PATH=/path/to/chromium python artwork/00b/browser_smoke_stage02.py.
All road actions are real canvas/button clicks; debug hook only freezes the
clock, frames fixtures, sets funds for the failure case and reads state.
"""
import asyncio
import json
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.async_api import async_playwright

OUT = Path(os.environ.get('CIV_STAGE02_BROWSER_OUT', 'docs/evidence/stage-02'))
DIST = Path('packages/web/dist')
ROUTE = [{'q': 3, 'r': -2}, {'q': 4, 'r': -2}, {'q': 5, 'r': -2}]
SNAPSHOT = """() => {
    const s = __civ.sim.state;
    return {money:s.playerMoney, infrastructure:s.metrics.totalInfrastructureSpent,
        roads:[...s.tiles.values()].map(t=>[t.q,t.r,t.roadMask,t.roadSurface,t.roadOwner])};
}"""
SCREEN = """coord => {
    const c=__civ, t=c.sim.getTile(coord);
    const p=c.renderer.worldToScreen(30*Math.sqrt(3)*(t.q+t.r/2),30*1.5*t.r*.78-t.elevation*9*30/52);
    const picked=c.renderer.pickHexAtScreen(p.x,p.y);
    if (picked?.q!==coord.q || picked?.r!==coord.r) throw Error('Wrong picked tile: '+JSON.stringify({coord,picked}));
    const rect=document.querySelector('canvas').getBoundingClientRect();
    return {x:p.x+rect.left,y:p.y+rect.top};
}"""
FRAME = """coord => {
    const c=__civ,t=c.sim.getTile(coord);
    c.renderer.camera={x:30*Math.sqrt(3)*(t.q+t.r/2),y:30*1.5*t.r*.78-t.elevation*9*30/52,zoom:3.2};
}"""

async def run():
    OUT.mkdir(parents=True, exist_ok=True)
    assert (DIST/'index.html').is_file(), 'Run npm run build first'
    async with async_playwright() as p:
        browser = await p.chromium.launch(
            executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,
            args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
        page = await browser.new_page(viewport={'width':1440,'height':900},device_scale_factor=1)
        errors=[]
        page.on('pageerror', lambda e: errors.append(str(e)))

        async def asset(route):
            f=DIST/(urlparse(route.request.url).path.lstrip('/') or 'index.html')
            if f.is_file():
                await route.fulfill(status=200,content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream',body=f.read_bytes())
            else:
                await route.fulfill(status=404,body='')

        await page.route('http://civ.test/**',asset)
        await page.goto('http://civ.test/?debug=1&discovery=all',wait_until='networkidle')
        await page.wait_for_function("__civ?.renderer?.stats?.art?.assetState==='ready'")
        # Pause via the normal HUD and check the expected deterministic route.
        await page.locator('[data-action="pause"]').click()
        assert await page.evaluate("__civ.paused")
        assert await page.evaluate("r=>__civ.sim.getTile(r[1]).terrain==='mountain'",ROUTE)

        async def shot(name):
            await page.wait_for_timeout(120)
            await page.screenshot(path=str(OUT/(name+'.jpg')),type='jpeg',quality=87)

        async def hover(coord):
            pos=await page.evaluate(SCREEN,coord)
            await page.mouse.move(pos['x'],pos['y'])
            await page.wait_for_timeout(100)

        async def click(coord):
            await hover(coord)
            pos=await page.evaluate(SCREEN,coord)
            await page.mouse.click(pos['x'],pos['y'])

        async def start(path):
            await page.evaluate(FRAME,path[1])
            await click(path[0])
            await page.locator('[data-ctx="build_road"]').click()
            await page.locator('[data-road-surface="trail"]').click()

        before=await page.evaluate(SNAPSHOT)
        await start(ROUTE)
        await shot('01-select-start')
        await click(ROUTE[1])
        await hover(ROUTE[2])
        await shot('02-hover-mountain-exit')
        await click(ROUTE[2])
        assert await page.evaluate("__civ.roadPlanner.path.length") == 3
        total=await page.evaluate("__civ.roadPlanner.quote().cost")
        assert f'${total}' in await page.locator('[data-road-total]').inner_text()
        assert await page.evaluate(SNAPSHOT)==before
        await shot('03-full-preview')
        await page.locator('[data-banner="confirm"]').click()
        after=await page.evaluate(SNAPSHOT)
        assert after['money']==before['money']-total
        assert after['infrastructure']==before['infrastructure']+total
        assert await page.evaluate("r=>__civ.sim.getTile(r[1]).roadMask===9",ROUTE)
        await shot('04-built')
        # Repeating the same route is free.
        await start(ROUTE)
        await click(ROUTE[1])
        await click(ROUTE[2])
        assert await page.evaluate("__civ.roadPlanner.quote().cost") == 0
        await page.locator('[data-banner="confirm"]').click()
        assert await page.evaluate(SNAPSHOT)==after

        # Locate a clean second fixture; no roads are built by the debug setup.
        second=await page.evaluate("""() => {
            const s=__civ.sim, clean=t=>t?.terrain==='plains'&&t.roadMask===0&&t.building==='none';
            for(const b of s.state.tiles.values()){
                const a=s.getTile({q:b.q-1,r:b.r}),c=s.getTile({q:b.q+1,r:b.r});
                if([a,b,c].every(clean))return [a,b,c].map(({q,r})=>({q,r}));
            }
            throw Error('No clean fixture');
        }""")
        await start(second)
        await click(second[1])
        await click(second[2])
        await shot('05-second-draft')
        await page.keyboard.press('Escape')
        assert await page.evaluate(SNAPSHOT)==after
        await shot('06-cancelled')
        # Insufficient funds: can inspect the draft, cannot confirm any link.
        await page.evaluate("__civ.sim.state.playerMoney=1")
        poor=await page.evaluate(SNAPSHOT)
        await start(second)
        await click(second[1])
        await click(second[2])
        await shot('07-insufficient-funds')
        btn=page.locator('[data-banner="confirm"]')
        assert await btn.is_disabled()
        box=await btn.bounding_box()
        await page.mouse.click(box['x']+box['width']/2,box['y']+box['height']/2)
        assert await page.evaluate(SNAPSHOT)==poor
        await page.locator('[data-banner="done"]').click()
        assert await page.evaluate(SNAPSHOT)==poor
        assert not errors, errors
        (OUT/'trace.json').write_text(json.dumps({
            'total':total,'beforeFunds':before['money'],'afterFunds':after['money'],
            'route':ROUTE,'cancelFixture':second,'duplicateFree':True,'cancelUnchanged':True,
            'insufficientFundsUnchanged':True,'pageErrors':errors
        },indent=2))
        print(f'PASS: cost {total}, exact deduction, duplicate free, cancel and insufficient funds unchanged')
        await browser.close()

if __name__=='__main__':
    asyncio.run(run())
