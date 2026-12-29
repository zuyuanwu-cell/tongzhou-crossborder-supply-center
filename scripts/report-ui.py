import json,sys,re
from datetime import datetime,timezone
from playwright.sync_api import sync_playwright
fixture=json.load(sys.stdin)
base=fixture["baseUrl"]
assert re.fullmatch(r"http://127\.0\.0\.1:\d+",base)
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    page=browser.new_page(viewport={"width":1440,"height":930},timezone_id="Asia/Shanghai")
    page.clock.set_fixed_time(datetime(2026,12,29,3,tzinfo=timezone.utc))
    page.set_default_timeout(8000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(base+"/") else r.abort())
    page.add_init_script("if (location.origin === " + json.dumps(base) + " && !localStorage.getItem('tongzhou_auth_token')) localStorage.setItem('tongzhou_auth_token'," + json.dumps(fixture["tokens"]["admin"]) + ")")
    # Daily navigation must work without a preceding contribution request.
    calls=[]
    page.on("request",lambda req:calls.append(req.url.split("?")[0]))
    with page.expect_response(lambda r:r.url.split("?")[0]==base+"/api/shop-daily-report") as daily:
        page.goto(base+"/?test=reports#performance?tab=daily")
    assert daily.value.ok
    assert base+"/api/performance-analytics" not in calls
    tabs=page.locator(".performance-tabs")
    language=page.locator(".language-switcher select")
    for code,label in [("en","Store daily report"),("id","Laporan harian toko"),("zh-CN","店铺日报")]:
        language.select_option(code)
        tabs.get_by_text(label,exact=True).wait_for()
    with page.expect_response(lambda r:r.url.split("?")[0]==base+"/api/performance-analytics") as contribution:
        tabs.get_by_text("产品贡献",exact=False).click()
    assert contribution.value.ok
    assert calls.count(base+"/api/performance-analytics")==1
    assert page.locator("#performance-dimensions select").count()==0
    page.locator(".report-toggle").click()
    assert page.locator("#performance-dimensions select:visible").count()==6
    page.locator(".report-toggle").click()
    page.locator(".report-leaders summary").click()
    page.locator(".performance-trend-card").wait_for()
    page.locator(".report-leaders summary").click()
    page.wait_for_timeout(600)
    with page.expect_response(lambda r:r.url==daily.value.url) as returning:
        page.locator(".performance-tabs").get_by_text("店铺日报").click()
    assert returning.value.status==304, returning.value.status
    trigger=page.locator(".dr-trigger")
    trigger.wait_for()
    page.wait_for_timeout(600)
    # Embedded daily report inherits the performance filters. The standalone entry defaults to yesterday.
    assert "年" in trigger.inner_text()
    page.goto(base+"/?test=standalone#shop-daily")
    trigger.wait_for()
    assert "昨天" in trigger.inner_text()
    assert page.locator(".sidebar-nav-items").get_by_text("店铺日报",exact=True).count() == 1
    trigger.click()
    dlg=page.locator(".dr dialog")
    dlg.get_by_role("button",name="今天",exact=True).click()
    assert dlg.get_by_label("2026年12月30日").is_disabled()
    dlg.get_by_text("近7天").click()
    assert dlg.get_by_label("开始日期").input_value()=="2026-12-23"
    dlg.get_by_label("上个月").click()
    dlg.get_by_label("2026年11月29日").click()
    dlg.get_by_label("2026年12月5日").click()
    dlg.get_by_text("应用").click()
    assert "11月29日" in trigger.inner_text() and "12月5日" in trigger.inner_text()
    page.locator(".dr-prior").click()
    assert "11月22日" in trigger.inner_text()
    page.set_viewport_size({"width":390,"height":844})
    trigger.click()
    assert dlg.locator(".dr-month:visible").count()==1
    page.keyboard.press("Escape")
    assert "11月22日" in trigger.inner_text()
    page.set_viewport_size({"width":1440,"height":930})
    rows=[dict(shopName="示例店铺"+str(i),shopKey=str(i),site="ID",owners=[dict(online=True,nodeName="节点"+str(i),storeName="示例")],dates=["2026-12-28"],cells={"2026-12-28":dict(status="missing" if i==1 else "verified",issues=[])}) for i in range(5)]
    manual=[dict(code="example",title="待确认",shopName="示例"+str(i),dates=[],action="检查") for i in range(60)]
    page.route("**/api/collector/quality*",lambda r:r.fulfill(json=dict(ok=True,settings=dict(windowDays=7,autoBackfill=True),stats=dict(yesterday=dict(verified=4,missing=1)),rows=rows,manual=manual,actions=[dict(type="backfill_failed",at="2026-12-28",note="演示")])))
    page.goto(base+"/?test=reports#collectors")
    page.locator(".dq-shop").first.wait_for()
    page.get_by_label("筛选核验表").fill("节点1")
    assert page.locator(".dq-shop").count()==1
    page.locator(".dq-queue-card").click()
    assert page.locator(".dq-queue li").count()==60
    page.keyboard.press("Escape")
    page.locator(".dq-actions summary").click()
    page.locator(".dq-actions li").wait_for()
    attempts = []
    response_status = [409, 409]
    def dashboard(route):
        assert route.request.method == "GET"
        attempts.append(route.request.url)
        if response_status:
            status = response_status.pop(0)
            return route.fulfill(status=status, json={"ok":False, "message":f"dashboard fixture {status}"})
        return route.continue_()
    page.route(base+"/api/dashboard-summary?view=overview", dashboard)
    page.goto(base+"/?test=market#dashboard")
    markets = page.locator(".dashboard-market-panel")
    markets.locator(".dashboard-market-card").first.wait_for()
    for country in ("俄罗斯","印度尼西亚","马来西亚","越南"):
        card = markets.locator(".dashboard-market-card").filter(has_text=country)
        assert card.count() == 1, country
        assert card.locator("time").inner_text() and card.locator(".dashboard-market-date").inner_text()
        assert "兑人民币" in card.locator(".dashboard-market-rate").inner_text()
    assert len(attempts) == 3
    markets.screenshot(path="workbench-market.png")
    for status, expected in [(409, 3), (403, 1)]:
        attempts.clear()
        response_status[:] = [status] * 5
        page.goto(base+f"/?test=market{status}#dashboard")
        page.get_by_text(f"dashboard fixture {status}",exact=False).first.wait_for(timeout=10000)
        page.wait_for_timeout(1150)
        assert len(attempts) == expected, (status,len(attempts))
    attempts.clear()
    response_status[:] = [409] * 3
    with page.expect_response(lambda r: "/api/dashboard-summary?view=overview" in r.url and r.status == 409):
        page.goto(base+"/?test=marketleave#dashboard")
    page.evaluate("location.hash='home'")
    page.locator(".lp-grid").first.wait_for()
    page.wait_for_timeout(1300)
    assert len(attempts) == 1
    print("Dashboard 409 recovery, bounded retries, 403 and navigation cancellation passed")
    assert not errors,errors
    print("Report layouts passed")
