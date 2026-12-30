"""Run with node scripts/shop-auth-http-test.mjs --ui against an isolated build."""
import json, os, re, shutil, sys
from playwright.sync_api import sync_playwright, expect

fixture = json.load(sys.stdin)
base = fixture["baseUrl"]
assert re.fullmatch(r"http://127\.0\.0\.1:\d+", base)
images = os.environ.get("SHOP_AUTH_SCREENSHOTS")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for role, width in [("root", 1440), ("root", 390), ("scoped", 1280)]:
        page = browser.new_page(viewport={"width": width, "height": 960})
        page.set_default_timeout(8000)
        failures = []
        page.on("pageerror", lambda e: failures.append(str(e)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base + "/") else r.abort())
        page.goto(base)
        page.evaluate("token => localStorage.setItem('tongzhou_auth_token', token)",fixture[role])
        if role=="root" and width==1440:
            page.goto(base+"/?test=home#home")
            tasks=page.locator("#lp-tasks")
            tasks.get_by_text("店铺授权将在 24 小时内到期",exact=False).first.wait_for()
            tasks.locator("a[href*='tab=auth&filter=expiring']").first.click()
            expect(page.locator(".sa-list tbody tr")).to_have_count(3)
        page.goto(base+"/?test=auth#shop-center?tab=auth")
        if role == "scoped":
            page.locator(".sa-reminders").wait_for()
            assert not page.locator(".sa-page").count()
            assert "ads@example.test" not in page.locator("body").inner_text()
            page.close()
            continue
        def button(text):
            return page.get_by_role("button", name=text, exact=True)
        def check(tag):
            if images:
                page.screenshot(path=f"{images}/auth-{tag}-{width}.png", full_page=True)
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth+1")
            assert not failures, failures
        page.locator(".sa-page").wait_for()
        expect(page.locator(".sa-list tbody tr")).to_have_count(4 if width == 1440 else 5)
        check("list")
        button("新增授权").click()
        dialog = page.locator(".sa-dialog")
        button("WB").click()
        assert dialog.locator("[name=token]").get_attribute("type") == "password"
        check("new")
        dialog.get_by_text("仅登记店铺").click()
        dialog.locator("[name=code]").fill("DEMO-"+str(width))
        button("预览登记").click()
        button("确认保存").click()
        dialog.wait_for(state="detached")
        page.get_by_text("DEMO-"+str(width),exact=True).first.wait_for()
        button("批量导入").click()
        with page.expect_download() as download:
            dialog.get_by_text(re.compile("下载.*模板")).click()
        assert download.value.suggested_filename.endswith(".xlsx")
        dialog.locator("input[type=file]").set_input_files({
            "name":"demo.csv","mimeType":"text/csv",
            "buffer": "店铺编号,卖家 Client ID,卖家 API Key\nRU-02,1002,example-secret\nRU-05,1002,example-secret".encode()
        })
        button("验证并预览").click()
        expect(dialog.locator(".sa-preview [role=status]")).to_contain_text("可保存 1 家")
        assert "example-secret" not in dialog.inner_text()
        expect(dialog.locator(".sa-preview input:checked")).to_have_count(0)
        check("preview")
        if width==390:
            dialog.get_by_label("确认 RU-02").check()
            dialog.get_by_text(re.compile("确认保存")).click()
            dialog.wait_for(state="detached")
            expect(page.locator(".sa-page")).to_contain_text("已保存")
            page.locator(".sa-page").get_by_text("变更记录", exact=True).click()
            expect(page.locator(".sa-table tbody tr").first).to_contain_text("更新授权")
        else:
            dialog.get_by_text("取消",exact=True).click()
        assert not failures, failures
        page.close()
    browser.close()
print("店铺授权桌面、移动端及受限账号页面通过")
