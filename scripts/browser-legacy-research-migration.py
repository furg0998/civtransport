"""Verify the 10.09 repair through Section 11's actual native browser save flow.
Run on a local Vite dev server in a disposable Chromium profile; no real saves touched.
"""
import gzip, json, os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

URL = os.environ.get("CIV_SAVE_TEST_URL", "http://127.0.0.1:5173/")
fixture = Path("packages/web/tests/fixtures/save-v1/pre10.json.gz")
raw = json.loads(gzip.open(fixture, "rt").read())
state = raw["simulation"]["state"]
state["metrics"].pop("totalResearchSpent", None)
state["metrics"]["totalUnitsDelivered"]["food"] = 500
state["playerMoney"] = 5000
state["playerTechsUnlocked"] = ["pack_saddles"]
raw["view"]["paused"] = True
payload = json.dumps(raw)
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH", "/usr/bin/chromium"), args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--single-process"])
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route(URL + "legacy-research-qa", lambda r: r.fulfill(body="<html><title>Legacy research QA</title></html>", content_type="text/html"))
    page.goto(URL + "legacy-research-qa")
    page.evaluate("""async text => {
      const {BrowserGameStore} = await import('/src/ui/gameSave.ts');
      const {decodeSavePayload} = await import('/src/ui/saveCodec.ts');
      await new BrowserGameStore().write(decodeSavePayload(text));
    }""", payload)
    page.goto(URL)
    expect(page.locator("[data-save-id]")).to_have_count(1, timeout=30000)
    before = page.evaluate("""async () => {
      const {NamedGameStore} = await import('/src/ui/namedGameStore.ts');
      const store = new NamedGameStore(), [m] = await store.list(), row = await store.read(m.id);
      return {id:m.id, money:row.game.simulation.state.playerMoney, research:row.game.simulation.state.metrics.totalResearchSpent,
        originalRetained: !Object.hasOwn((await store.legacyRaw()).simulation.state.metrics,'totalResearchSpent')};
    }""")
    assert before["money"] == 5000 and before["research"] == 0 and before["originalRetained"], before
    page.locator("[data-continue]").click()
    expect(page.locator("#game-canvas")).to_be_visible(timeout=30000)
    page.locator("[data-action=tech]").click()
    page.locator("[data-tech-track=player]").click()
    page.locator("[data-tech-node=timber_bridges]").click()
    research = page.locator("[data-ptech=timber_bridges]")
    expect(research).to_be_enabled()
    research.click()
    expect(page.locator("[data-tech-node=timber_bridges]")).to_contain_text("Researched")
    page.locator("[data-tech-close]").click()
    page.locator("[data-action=game-menu]").click()
    page.locator("[data-session=save-title]").click()
    expect(page.locator("[data-save-id]")).to_have_count(1, timeout=30000)
    page.reload()
    expect(page.locator("[data-save-id]")).to_have_count(1, timeout=30000)
    after = page.evaluate("""async id => {
      const {NamedGameStore} = await import('/src/ui/namedGameStore.ts');
      const store = new NamedGameStore(), row = await store.read(id), s=row.game.simulation.state;
      return {money:s.playerMoney, research:s.metrics.totalResearchSpent, unlocked:s.playerTechsUnlocked.includes('timber_bridges'),
        originalRetained:!Object.hasOwn((await store.legacyRaw()).simulation.state.metrics,'totalResearchSpent')};
    }""", before["id"])
    assert after == {"money":4860,"research":140,"unlocked":True,"originalRetained":True}, after
    assert not errors, errors
    print(json.dumps({"before":before,"after":after,"pageErrors":errors}, indent=2))
    browser.close()
