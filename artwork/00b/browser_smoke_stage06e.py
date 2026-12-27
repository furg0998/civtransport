"""Live optional browser evidence, not a mock. Build first.
CHROMIUM_PATH=/path/to/chromium python artwork/00b/browser_smoke_stage06e.py
Set CIV_STAGE06E_BROWSER_OUT to a NEW output path. No claims when Chromium is absent.
"""
import asyncio
import json
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright

OUT=Path(os.getenv('CIV_STAGE06E_BROWSER_OUT','docs/evidence/stage-06extensions/browser'))
DIST=Path('packages/web/dist')

async def main():
    assert (DIST/'index.html').is_file(), 'Run npm run build first'
    OUT.mkdir(parents=True,exist_ok=False)
    async with async_playwright() as p:
        browser=await p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        page=await browser.new_page(viewport={'width':1440,'height':900},device_scale_factor=1)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        async def asset(route):
            f=DIST/(urlparse(route.request.url).path.lstrip('/') or 'index.html')
            await route.fulfill(status=200 if f.is_file() else 404,content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream',body=f.read_bytes() if f.is_file() else b'')
        await page.route('http://civ.test/**',asset)
        await page.goto('http://civ.test/?debug=1&discovery=all',wait_until='networkidle')
        await page.wait_for_function("__civ?.renderer?.stats?.art?.assetState==='ready'")
        await page.evaluate("""()=>{const c=__civ;c.paused=true;c.selectedHex={q:0,r:0};c.selectedVehicleId=null;c.renderContextMenu();}""")
        await page.locator('[data-ctx="open_buy_vehicle"]').click()
        runner=page.locator('[data-buy-vehicle="runner"]')
        assert await runner.locator('.weight-capacities > span').count()==4
        assert [await runner.locator('.weight-capacities strong').nth(i).inner_text() for i in range(4)]==['6','4','2','2']
        assert '🪶' in await runner.inner_text() and '$5/yr' in await runner.inner_text()
        await page.screenshot(path=str(OUT/'purchase-weight-classes.png'))
        # Open while a draft is active; native close must not cancel route mode.
        await page.evaluate("""()=>{const c=__civ;c.mode='pick_origin';}""")
        await page.locator('[data-action="economics"]').click()
        dialog=page.locator('.economics-dialog')
        assert await dialog.is_visible()
        await dialog.locator('[data-econ-road]').select_option('cobble')
        await dialog.locator('[data-econ-cargo]').select_option('mail')
        await dialog.locator('[data-econ-distance]').select_option('2')
        await page.screenshot(path=str(OUT/'mail-short.png'))
        await dialog.locator('[data-econ-supply]').select_option('1')
        assert 'Payback' in await dialog.inner_text()
        await page.screenshot(path=str(OUT/'supply-limited-investment.png'))
        await dialog.locator('[data-econ-supply]').select_option('')
        await dialog.locator('[data-econ-cargo]').select_option('stone')
        await dialog.locator('[data-econ-terrain]').select_option('hills')
        await dialog.locator('[data-econ-distance]').select_option('25')
        await page.screenshot(path=str(OUT/'stone-hills-long.png'))
        await page.evaluate("""()=>{__civ.sim.options.operatingCosts={runner:{perHex:2,perSecond:1}};}""")
        await dialog.locator('[data-econ-kind]').select_option('runner')
        assert 'No payback' in await dialog.inner_text()
        await page.screenshot(path=str(OUT/'negative-profit.png'))
        await page.keyboard.press('Escape')
        assert not await dialog.is_visible()
        assert await page.evaluate("__civ.mode==='pick_origin'")
        assert not errors,errors
        (OUT/'result.json').write_text(json.dumps({'pageErrors':errors,'modePreserved':True},indent=2))
        await browser.close()

asyncio.run(main())
