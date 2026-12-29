"""Optional browser checks for daily-isolation-test.mjs, using only its temporary fixture."""
import csv
import json
import re
import shutil
import sys
from urllib.parse import parse_qs, urlsplit
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright

fixture = json.load(sys.stdin)
base = fixture["baseUrl"]
assert re.fullmatch(r"http://127\.0\.0\.1:\d+", base)


def read_csv(button):
    with page.expect_download(timeout=8000) as download:
        button.click()
    with download.value.path().open(encoding="utf-8-sig", newline="") as file:
        rows = list(csv.reader(file))
    assert len(rows) == 2 and len(rows[0]) == len(rows[1])
    return dict(zip(*rows))


with sync_playwright() as driver:
    browser = driver.chromium.launch(executable_path=shutil.which("chromium"))
    for entry in fixture["accounts"]:
        page = browser.new_page(accept_downloads=True)
        page.set_default_timeout(8000)
        page.clock.set_fixed_time(datetime(2026, 8, 29, 12, tzinfo=timezone.utc))
        page.goto(base)
        page.evaluate("token => localStorage.setItem('tongzhou_auth_token',token)", entry["token"])
        page.goto(base + "/?test=daily#performance")
        page.wait_for_timeout(800)
        if "#performance" not in page.url:
            page.goto(base + "/#performance")
        page.locator(".performance-tabs").get_by_role("button", name="店铺日报", exact=True).click()
        page.get_by_role("button", name=re.compile("待补数据")).first.wait_for()
        if entry["incomplete"]:
            page.get_by_role("button", name=re.compile("待补数据")).first.click()
        daily = read_csv(page.get_by_role("button", name="下载 CSV"))
        assert daily["店铺"] == entry["name"]
        for column in ("测评成本", "产品成本", "操作费", "平台扣费"):
            assert (column in daily) == entry["cost"], column
        for column in ("利润预估", "利润率"):
            assert (column in daily) == entry["profit"], column
        page.locator(".shop-daily-order-link").first.click()
        order = read_csv(page.get_by_role("button", name="导出明细"))
        assert order["店铺"] == entry["name"] and order["平台订单号"] == entry["order"]
        for column in ("产品成本(人民币)", "打包费(人民币)"):
            assert (column in order) == entry["cost"], column
        if entry["cost"] and entry["profit"]:
            # Model a version transition between pages. No partial file should be saved.
            downloads = []
            page.on("download", lambda d: downloads.append(d))
            def changed_page(route):
                response = route.fetch()
                data = response.json()
                data["pageCount"] = 2
                data["page"] = int(parse_qs(urlsplit(route.request.url).query)["page"][0])
                if data["page"] == 2:
                    data["scopeVersion"] = "changed"
                route.fulfill(response=response, json=data)

            page.route("**/api/shop-daily-report/orders?*", changed_page)
            page.get_by_role("button", name="导出明细").click()
            page.get_by_text("数据或权限已变更，请刷新日报后重新导出。").wait_for()
            assert not downloads
            print("CSV interrupted on changed scope", flush=True)
        page.close()
        print("CSV passed", entry["name"], entry["cost"], entry["profit"], flush=True)
    browser.close()
