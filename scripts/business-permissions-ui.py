"""Check the built sidebar with the temporary API fixture, including collapsed sections."""
import json
import re
import sys
from playwright.sync_api import sync_playwright

fixture = json.load(sys.stdin)
base = fixture["baseUrl"]
assert re.fullmatch(r"http://127\.0\.0\.1:\d+", base)
modules = {"产品库", "库存风险", "动销趋势与对账", "订单分析", "仓库信息", "仓库连接与授权", "用户与权限"}
cases = [
    ("north", "movement", {"产品库", "库存风险", "订单分析", "仓库信息", "仓库连接与授权"}),
    ("south", "movement-analysis", {"订单分析", "动销趋势与对账"}),
    ("partner", "products", {"产品库"}),
]
with sync_playwright() as driver:
    browser = driver.chromium.launch()
    for name, route, expected in cases:
        page = browser.new_page()
        page.set_default_timeout(8000)
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base + "/") else r.abort())
        page.add_init_script("if (location.origin === " + json.dumps(base) + ") localStorage.setItem('tongzhou_auth_token'," + json.dumps(fixture[name]) + ")")
        page.goto(f"{base}/?test=access#{route}")
        labels = page.locator(".sidebar-nav-items .nav-label-wrap > span")
        labels.first.wait_for(state="attached")
        actual = set(labels.all_text_contents())
        assert actual & modules == expected, (name, actual)
        assert page.locator(".sidebar-nav-items .active .nav-label-wrap > span").inner_text() in expected
        page.close()
    browser.close()
print("Business sidebar checks passed")
