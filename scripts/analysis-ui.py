"""Run via node scripts/launchpad-test.mjs --analysis in an isolated build."""
import json
import re
import shutil
import sys
from playwright.sync_api import sync_playwright

fixture = json.load(sys.stdin)
base = fixture["baseUrl"]
assert re.fullmatch(r"http://127\.0\.0\.1:\d+", base)


def sample_risk(route):
    response = route.fetch()
    data = response.json()
    # Exercise the full table even when the disposable server has no synced orders.
    data.update(orderSyncedAt="2026-12-28T03:00:00Z", orderDataAvailable=True,
                orderDataComplete=True, syncState={"publishReady": True}, orderSyncJob=None)
    for item in data["items"]:
        item.update(sales3=3, sales7=7, sales15=15, sales30=30, sales60=60, sales90=90,
                    avgDaily7=1, avgDaily30=1, trend30=[1]*30)
    route.fulfill(response=response, json=data)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 1440, "height": 930})
    page.set_default_timeout(9000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base + "/") else r.abort())
    page.route(base + "/api/movement?*", sample_risk)
    page.goto(base)
    page.evaluate("token=>localStorage.setItem('tongzhou_auth_token',token)", fixture["tokens"]["admin"])
    for url in ["movement", "movement-analysis", "order-analysis"]:
        page.set_viewport_size({"width": 1440, "height": 930})
        page.goto(base + "/?test=" + url + "#" + url)
        root = page.locator(".analysis-layout")
        root.wait_for()
        root.locator(".analysis-help summary").click()
        assert root.locator(".analysis-help span").inner_text()
        root.locator(".analysis-help summary").click()
        if url == "movement":
            row = root.locator(".risk-full article.movement-row").first
            row.wait_for()
            assert root.locator(".risk-full .movement-head > *").count() == 14
            assert row.locator(".movement-sales-window").count() == 6
            root.get_by_text("精简列", exact=True).click()
            root.locator(".risk-compact").wait_for()
            root.get_by_text("全部列", exact=True).click()
            row.wait_for()
            root.locator(".movement-filter-panel input").fill("SKU")
            root.locator(".movement-filter-panel button").click()
            root.get_by_text("清除筛选", exact=True).click()
            assert not root.locator(".movement-filter-panel input").input_value()
            row.wait_for()
        elif url == "order-analysis":
            toggle = root.locator('[aria-controls="order-dimensions"]')
            toggle.click()
            assert root.locator("#order-dimensions select:visible").count() == 5
            toggle.click()
            assert not root.locator("#order-dimensions").is_visible()
        for width in (1440, 390):
            page.set_viewport_size({"width": width, "height": 930})
            page.wait_for_timeout(350)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            cards = root.locator(".movement-metrics .metric-card")
            assert cards.count() == 4
            assert cards.last.bounding_box()["y"] < 930
            page.screenshot(path=f"analysis-{url}-{width}.png")
        for jump in root.locator(".analysis-jump").all():
            jump.click()
            assert page.evaluate("document.activeElement.id") == jump.get_attribute("aria-controls")
            assert page.url.endswith("#" + url)
    assert not errors, errors
    browser.close()
print("Analysis navigation, filters, metrics and responsive layouts passed")
