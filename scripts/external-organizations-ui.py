"""Exercise the temporary server started by external-organizations-test.mjs --ui."""
import json
import re
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

fixture = json.load(sys.stdin)
base = fixture["baseUrl"]
assert re.fullmatch(r"http://127\.0\.0\.1:\d+", base)
shots = Path("partner-screens")
shots.mkdir(exist_ok=True)
with sync_playwright() as driver:
    browser = driver.chromium.launch()
    def visit(key, route, width):
        page = browser.new_page(viewport={"width": width, "height": 970})
        page.set_default_timeout(9000)
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base + "/") else r.abort())
        page.add_init_script("if (location.origin === " + json.dumps(base) + ") localStorage.setItem('tongzhou_auth_token'," + json.dumps(fixture[key]) + ")")
        page.goto(base + "/?test=partners#" + route)
        if route == "users":
            page.get_by_role("button", name="外部组织", exact=True).click()
            page.locator(".pt-counts").wait_for()
        return page

    page = visit("token", "users", 1520)
    page.locator(".pt").evaluate("e=>e.scrollIntoView({block:'start'})")
    page.wait_for_timeout(350)
    page.screenshot(path=shots / "desktop.png")
    panel = page.locator(".pt")
    panel.locator("aside button").filter(has_text="海港分销").click()
    panel.get_by_text("编辑资料与成员").click()
    panel.get_by_text("组织权限上限与业务范围", exact=True).click()
    panel.get_by_role("checkbox", name="东南亚组", exact=True).check()
    panel.get_by_placeholder("店铺名称、国家、平台或项目组").fill("雅加达")
    panel.get_by_role("checkbox", name=re.compile("雅加达示例店")).check()
    panel.get_by_text("项目组与店铺", exact=False).first.evaluate("e=>e.scrollIntoView({block:'center'})")
    page.wait_for_timeout(350)
    page.screenshot(path=shots / "scope.png")
    panel.get_by_label("联系人及联系方式").fill("演示联系人")
    panel.get_by_placeholder("填写原因，保存到操作记录").fill("核对资料")
    panel.get_by_text("确认保存", exact=True).click()
    panel.get_by_text("保存资料成功，已记录操作原因。").wait_for()
    panel.get_by_text("业务范围与禁用权限", exact=False).first.click()
    panel.get_by_text(re.compile("^店铺.*雅加达示例店")).first.wait_for()
    panel.get_by_text("新建组织", exact=True).click()
    panel.get_by_label("组织名称").fill("合作伙伴示例")
    panel.get_by_label("合作类型").select_option(label="分销商")
    panel.get_by_label("内部对接人").select_option(index=1)
    panel.locator(".pt-options label").filter(has_text="otherpartner").first.click()
    panel.get_by_label("外部负责人").select_option(index=1)
    panel.get_by_placeholder("填写原因，保存到操作记录").fill("核对合作合同")
    panel.get_by_text("确认保存", exact=True).click()
    panel.locator("h3").filter(has_text="合作伙伴示例").wait_for()
    page.close()
    mobile = visit("token", "users", 390)
    mobile.locator(".pt").scroll_into_view_if_needed()
    mobile.screenshot(path=shots / "mobile.png")
    assert mobile.locator(".pt").evaluate("e=>e.scrollWidth<=e.clientWidth+2")
    mobile.close()
    lead = visit("lead", "products", 1380)
    lead.get_by_role("button", name="合作成员").click()
    lead.locator("dialog.pt-modal[open] .pt-person").first.wait_for()
    assert lead.locator("dialog.pt-modal[open] .pt-person").count()==2
    assert "otherpartner" not in lead.locator("dialog.pt-modal[open]").inner_text()
    assert not lead.locator("dialog.pt-modal[open] .pt-counts").count()
    lead.screenshot(path=shots / "leader.png")
    browser.close()
print("Partner organization desktop, mobile and team checks passed")
