"""Real browser title, save, reload and mobile smoke; run npm run build first.
CHROMIUM_PATH=/path/to/chromium python artwork/00b/browser_smoke_game_session.py
"""
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

DIST = Path('packages/web/dist')
OUT = Path(os.environ.get('CIV_GAME_SESSION_BROWSER_OUT', 'docs/evidence/stage-08-game-session/browser'))
OUT.mkdir(parents=True, exist_ok=True)

def setup(page):
    def asset(route):
        f = DIST / (urlparse(route.request.url).path.lstrip('/') or 'index.html')
        route.fulfill(path=str(f), content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream') if f.is_file() else route.fulfill(status=404)
    page.route('http://civ.test/**', asset)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda d: d.accept())
    page.goto('http://civ.test/', wait_until='networkidle')
    return errors

def start(page, radius, seed):
    page.locator(f'.size-option:has(input[name=radius][value="{radius}"])').click()
    page.locator('#world-seed').fill(str(seed))
    page.locator('[data-start]').click()
    expect(page.locator('#game-canvas')).to_be_visible(timeout=15000)
    page.locator('[data-action=game-menu]').click()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'), args=['--no-sandbox','--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width':1440,'height':900},device_scale_factor=1)
    errors = setup(page)
    expect(page.locator('[data-save-info]')).to_have_text('No saved game yet.')
    expect(page.locator('[data-continue]')).to_be_disabled()
    page.screenshot(path=OUT/'01-title.png')
    start(page, 90, 42)
    expect(page.locator('.session-world')).to_have_text('Seed 42 · 24,571 hexes')
    page.locator('[data-session=save]').click()
    expect(page.locator('.session-status')).to_have_text('Game saved in this browser.')
    page.screenshot(path=OUT/'02-save.png')
    page.reload(wait_until='networkidle')
    expect(page.locator('[data-save-info]')).to_contain_text('Huge · Seed 42')
    page.locator('[data-continue]').click()
    expect(page.locator('#game-canvas')).to_be_visible(timeout=15000)
    page.locator('[data-action=game-menu]').click()
    expect(page.locator('.session-world')).to_have_text('Seed 42 · 24,571 hexes')
    page.locator('[data-session=title]').click()
    start(page, 15, 77)
    expect(page.locator('.session-world')).to_have_text('Seed 77 · 721 hexes')
    expect(page.locator('[data-session-save]')).to_contain_text('Huge · Seed 42')
    page.locator('[data-session=load]').click()
    expect(page.locator('.game-session-dialog')).to_have_count(0)
    page.locator('[data-action=game-menu]').click()
    expect(page.locator('.session-world')).to_have_text('Seed 42 · 24,571 hexes')
    page.locator('[data-session=save-title]').click()
    expect(page.locator('[data-save-info]')).to_contain_text('Huge · Seed 42')
    assert not errors, errors

    mobile = browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2)
    errors = setup(mobile)
    mobile.screenshot(path=OUT/'03-mobile-title.png')
    start(mobile, 30, 123)
    expect(mobile.locator('.session-world')).to_have_text('Seed 123 · 2,791 hexes')
    mobile.locator('[data-session=save-title]').tap()
    expect(mobile.locator('[data-save-info]')).to_contain_text('Medium · Seed 123')
    assert not errors, errors
    browser.close()
print('Desktop and mobile browser game-session smoke passed')
