"""Render new city-hall policy in desktop and mobile debug sessions.
Start npm run dev; CHROMIUM_PATH=/path/to/chromium python scripts/browser-settlement-growth.py."""
import json, os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
URL=os.environ.get('CIV_SAVE_TEST_URL','http://127.0.0.1:5173/')
OUT=Path('docs/evidence/settlement-growth');OUT.mkdir(parents=True,exist_ok=True)
results={}
with sync_playwright() as p:
    for label,options,fallback in [('desktop',{'viewport':{'width':1440,'height':900}},False),
                                   ('mobile',{'viewport':{'width':390,'height':844},'device_scale_factor':2,'has_touch':True,'is_mobile':True},False),
                                   ('fallback',{'viewport':{'width':1440,'height':900}},True)]:
        b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process'])
        page=b.new_page(**options)
        if fallback:page.route('**/*.png',lambda r:r.abort())
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(URL+'?debug=1&geography=regional-v2')
        page.wait_for_function('window.__civ && window.__civ.renderer')
        page.evaluate("""()=>{const c=window.__civ;c.paused=true;c.selectedHex={...c.sim.state.cities[0].center};c.refreshUI();}""")
        expect(page.get_by_text('Settled / 12 mo',exact=True)).to_be_visible()
        expect(page.get_by_text('54 pop · 140 wealth',exact=True)).to_be_visible()
        expect(page.get_by_text('0/2 · 0 reserved',exact=True)).to_be_visible()
        page.get_by_text('54 pop · 140 wealth',exact=True).scroll_into_view_if_needed()
        page.screenshot(path=OUT/(label+'.jpg'),type='jpeg',quality=70)
        results[label]={'national_summary':True,'next_requirement':True,'errors':errors,'atlas_blocked':fallback}
        assert not errors,errors
        b.close()
(OUT/'browser.json').write_text(json.dumps(results,indent=2)+'\n')
print(json.dumps(results,indent=2))
