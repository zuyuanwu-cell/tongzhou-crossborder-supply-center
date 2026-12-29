"""Check route splitting against the disposable launchpad server."""
import json
import re
import shutil
import sys
from playwright.sync_api import sync_playwright

fixture = json.load(sys.stdin)
base = fixture["baseUrl"]
assert re.fullmatch(r"http://127\.0\.0\.1:\d+", base)
routes = {
    "qualification-coverage": ("QualificationCoveragePage", ".qualification-coverage-page"),
    "domestic-inventory": ("DomesticInventoryCenter", ".domestic-inventory-page"),
    "ozon-orders": ("OzonOrderCenter", ".ozon-center"),
    "review-center": ("ReviewCenter", ".review-center-page"),
    "business-chain": ("BusinessChainCenter", ".bc-page"),
    "verification-codes": ("VerificationCodeCenter", ".verification-center"),
    "partner-collaboration": ("WarehouseCollaborationTasks", ".cwt-center"),
    "collaboration-accounts": ("CollaborationIdentityAdmin", ".cia-page"),
    "outsourcing-collaboration": ("PartnerCollaborationWorkspace", ".pcw-page"),
}
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page()
    page.set_default_timeout(15000)
    errors = []
    scripts = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: scripts.append(r.url) if r.resource_type == "script" else None)
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base + "/") else r.abort())
    page.goto(base)
    page.evaluate("token=>localStorage.setItem('tongzhou_auth_token',token)", fixture["tokens"]["admin"])
    page.goto(base + "/?test=modules")
    page.locator(".lp-grid").first.wait_for()
    for name, _ in routes.values():
        assert not any("/" + name + "-" in url for url in scripts), name
    for route, (name, selector) in routes.items():
        page.evaluate("route=>location.hash=route", route)
        page.locator(selector).first.wait_for(state="attached")
        assert any("/" + name + "-" in url for url in scripts), name
        print("Loaded", route)
    assert not errors, errors
    browser.close()
