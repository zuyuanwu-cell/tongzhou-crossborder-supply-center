"""Optional browser checks for daily-isolation-test.mjs, using only its temporary fixture."""
import csv
import hashlib
from decimal import Decimal
import json
import re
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
    assert len(set(rows[0])) == len(rows[0])
    print("CSV digest", hashlib.sha256(download.value.path().read_bytes()).hexdigest(), flush=True)
    return dict(zip(*rows))


def verify_values(row, values, fields, allowed):
    for label, key in fields.items():
        assert (label in row) == allowed, (label, allowed, list(row))
        if allowed:
            expected = values[key]
            if expected is None:
                assert row[label] == "", (label, row[label])
            else:
                assert Decimal(row[label]) == Decimal(str(expected)), (label, row[label], expected)


with sync_playwright() as driver:
    browser = driver.chromium.launch()
    for entry in fixture["accounts"]:
        page = browser.new_page(accept_downloads=True)
        page.set_default_timeout(8000)
        page.clock.set_fixed_time(datetime(2026, 8, 29, 12, tzinfo=timezone.utc))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base + "/") else r.abort())
        page.add_init_script("if (location.origin === " + json.dumps(base) + " && !localStorage.getItem('tongzhou_auth_token')) localStorage.setItem('tongzhou_auth_token'," + json.dumps(entry["token"]) + ")")
        page.goto(base + "/?test=daily#performance")
        page.wait_for_timeout(800)
        if "#performance" not in page.url:
            page.goto(base + "/#performance")
        page.locator(".performance-tabs").get_by_role("button", name="店铺日报", exact=True).click()
        page.get_by_role("button", name=re.compile("待补数据")).first.wait_for()
        page.locator(".dr-trigger").click()
        calendar = page.get_by_role("dialog", name="选择日报日期")
        calendar.get_by_role("button", name="昨天", exact=True).click()
        calendar.get_by_role("button", name="应用", exact=True).click()
        assert "2026年8月28日" in page.locator(".dr-trigger").inner_text()
        if entry["incomplete"]:
            page.get_by_role("button", name=re.compile("待补数据")).first.click()
        for label in ("更新日志", "意见反馈"):
            assert page.locator(f'.topbar-actions button[aria-label="{label}"]').count() == 1, label
        daily = read_csv(page.get_by_role("button", name="下载 CSV"))
        assert daily["店铺"] == entry["name"]
        assert daily["日期"] == "2026-08-28"
        verify_values(daily, entry["dailyValues"], {
            "测评成本(人民币)": "reviewCostCny", "产品成本": "productCostCny",
            "操作费": "operationFeeCny", "平台扣费": "platformFeeCny",
        }, entry["cost"])
        verify_values(daily, entry["dailyValues"], {"预估利润": "profitCny", "利润率": "profitMargin"}, entry["profit"])
        assert "测评成本" not in daily and "利润预估" not in daily
        if not entry["cost"]:
            assert not any(re.search("成本|操作费|平台扣费|推广费|广告账户花费|ROI", k) for k in daily)
        if not entry["profit"]:
            assert not any("利润" in k for k in daily)
        if entry["incomplete"]:
            page.get_by_role("button", name="查看指标", exact=True).click()
        page.get_by_role("button", name=re.compile("查看具体订单")).first.click()
        order = read_csv(page.get_by_role("button", name="导出明细"))
        assert order["店铺"] == entry["name"] and order["平台订单号"] == entry["order"]
        verify_values(order, entry["orderValues"], {
            "产品成本(人民币)": "productCostCny", "打包费(人民币)": "packagingFeeCny",
        }, entry["cost"])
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
