"""Playwright regression. Pipe {baseUrl, root, date?} from the isolated, mocked API test."""
import json
import os
import re
import shutil
import sys
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from playwright.sync_api import expect, sync_playwright

fixture = json.load(sys.stdin)
base = fixture["baseUrl"]
if not re.fullmatch(r"http://127\.0\.0\.1:\d+", base):
    raise ValueError("仅允许本机模拟服务")
day = fixture.get("date") or (datetime.now(ZoneInfo("Europe/Moscow")).date() - timedelta(days=1)).isoformat()
images = os.environ.get("RU_REPORT_SCREENSHOTS")
if images:
    Path(images).mkdir(parents=True, exist_ok=True)


def run(browser, width):
    page = browser.new_page(
        viewport={"width": width, "height": 900 if width > 500 else 844},
        timezone_id="Asia/Shanghai", locale="zh-CN", service_workers="block",
    )
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def route(request):
        url = request.request.url
        if not url.startswith(base + "/"):
            return request.abort()
        if url.startswith(base + "/api/ru-reports") and request.request.method != "GET":
            errors.append("只读页面不应提交补采")
            return request.abort()
        return request.continue_()

    page.route("**/*", route)
    page.goto(base)
    page.evaluate("token => localStorage.setItem('tongzhou_auth_token', token)", fixture["root"])
    panel = page.locator("dialog.ru-sheet")

    def check(label, target=panel):
        target.wait_for()
        if images:
            page.screenshot(path=f"{images}/ru-{label}-{width}.png", animations="disabled")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), (label, width, "页面横向溢出")
        assert target.evaluate("""el => {
            const rect = el.getBoundingClientRect();
            return rect.left >= -1 && rect.right <= innerWidth + 1 && el.scrollWidth <= el.clientWidth + 1;
        }"""), (label, width, "核对区域横向溢出")
        assert not errors, errors

    def open_panel(route_name, parent, tab):
        page.goto(base + "/?test=ru-" + tab + "#" + route_name)
        page.locator(parent).get_by_role("button", name="平台核对", exact=True).click()
        expect(panel).to_be_visible()
        expect(panel).to_contain_text("莫斯科时间")
        expect(panel).to_contain_text("不计入正式合计")
        expect(panel.locator(".ru-tabs [aria-pressed=true]")).to_have_text(tab)
        dates = panel.locator(".ru-tools input[type=date]")
        dates.first.fill(day)
        dates.last.fill(day)

    def choose(platform):
        select = panel.locator(".ru-tools select")
        option = select.locator("option").filter(has_text=re.compile("^" + platform + r"\s*·"))
        expect(option).to_have_count(1)
        select.select_option(value=option.get_attribute("value"))

    def daily(platform, marker):
        choose(platform)
        card = panel.locator(".ru-day")
        expect(card).to_have_count(1)
        expect(card).to_contain_text(day)
        expect(card).to_contain_text(platform + " · 下单额")
        expect(card).to_contain_text(marker)
        expect(card).to_contain_text("中台日报")
        check("daily-" + platform)

    def orders(platform):
        expect(panel.locator(".ru-facts")).to_contain_text("购物篮" if platform == "WB" else "包裹")
        order = panel.locator(".ru-order").first
        order.locator("summary").click()
        expect(order.locator(".ru-item").first).to_be_visible()
        expect(order).to_contain_text("WMS")
        expect(order).to_contain_text("妙手")
        if platform == "WB":
            expect(order).to_contain_text("购物篮")
        check("orders-" + platform)

    open_panel("performance?tab=daily", ".shop-daily-actions", "经营对照")
    daily("Ozon", "展示次数")
    daily("WB", "商品卡打开次数")
    expect(panel.locator(".ru-day")).not_to_contain_text("Ozon")
    panel.get_by_role("button", name="追溯当日订单").click()
    orders("WB")
    panel.get_by_role("button", name="关闭平台核对").click()
    expect(panel).to_have_count(0)

    open_panel("order-analysis", ".order-analysis-page .analysis-caption", "订单追溯")
    choose("Ozon")
    orders("Ozon")
    panel.get_by_role("button", name=re.compile("^期间退货")).click()
    events = panel.locator(".ru-event")
    expect(events.first).to_contain_text("退货")
    expect(panel).to_contain_text("退货记录不代表已退款")
    check("returns")
    events.get_by_role("button", name=re.compile("^查看原单")).first.click()
    expect(panel.locator(".ru-order").first).to_be_visible()
    expect(panel.locator(".ru-search input")).not_to_have_value("")
    page.keyboard.press("Escape")
    expect(panel).to_have_count(0)

    page.goto(base + "/?test=ru-jobs#collectors")
    jobs = page.locator(".ru-jobs")
    jobs.get_by_role("button", name="任务状态").click()
    expect(jobs.locator(".ru-task").first).to_be_visible()
    for text in ["Ozon", "WB", "经营日报", "FBS 订单", "FBO 订单", "销售与退货", "已完成"]:
        expect(jobs.locator(".ru-job-list")).to_contain_text(text)
    check("jobs", jobs)
    jobs.get_by_role("button", name="申请补采").click()
    apply = jobs.locator(".ru-apply")
    expect(apply.get_by_role("button", name="提交补采")).to_be_disabled()
    check("apply", jobs)
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1440, 390):
        run(browser, width)
    browser.close()
print("Ozon / WB 日报、订单追溯与采集中心桌面和移动端只读回归通过")
