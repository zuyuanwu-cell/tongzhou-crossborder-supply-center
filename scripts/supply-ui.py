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

    def requests(route):
        if "workbench-counts" in route.request.url:
            return route.fallback()
        items = [
            dict(id=str(i), requestNo=f"BH-00{i}", project="示例项目", requesterName="运营测试",
                 destinationWarehouseName="印尼仓", destinationCountry="印尼", progress=25,
                 workflowVersion=2, status=status, exceptionCount=int(i==2), isOverdue=False,
                 lines=[dict(id=str(i), sku=f"SKU-{i}", productName="示例商品", requestedQty=20,
                             fulfilledQty=20 if i==3 else 0, status="submitted")])
            for i,status in enumerate(["submitted","purchasing","inventory_ready"],1)
        ]
        counts = dict(drafts=0,pendingAcceptance=1,inProgress=2,dueSoon=0,exceptions=1,completed=0)
        route.fulfill(json=dict(ok=True, items=items, total=4, counts=counts))

    def production(route):
        response = route.fetch()
        data = response.json()
        orders = [dict(id=str(i), orderNo=f"JG-00{i}", plannedQty=50, createdAt="2026-12-01",
                       expectedFinishedAt=date) for i,date in enumerate(["2026-12-20","2027-01-10"])]
        data["outsourcingQueue"] = [dict(id="sample", sku="SKU-1", name="示例商品", orders=orders,
                                         unit="件", orderCount=2, inProductionQty=100)]
        route.fulfill(response=response,json=data)

    page.route(base+"/api/stockup/collaboration/requests?*", requests)
    page.route(base+"/api/stockup?*", production)
    for w in (1440,390):
        page.set_viewport_size({"width":w,"height":930})
        for url,root in [('stockup','.sc-request-card'),('stockup-execution','.sc-execution-grid > button'),
                         ('stockup-recommendations','.stock-check'),('production','.outsourcing-queue-row')]:
            page.goto(base+f"/?test={url}-{w}#{url}")
            rows = page.locator(root)
            rows.first.wait_for()
            assert page.evaluate("document.documentElement.scrollWidth") <= w, (url,w)
            page.screenshot(path=f"supply-{url}-{w}.png")
            if url == "production":
                search = page.get_by_label("搜索在产单")
                page.get_by_label("筛选生产待办").select_option("late")
                search.fill("JG-001")
                assert rows.count() == 0
                search.fill("JG-000")
                assert rows.count() == 1 and "100 件" in rows.inner_text()
                page.locator("#production-tab-domestic").click()
                assert search.input_value() == ""
                assert page.get_by_label("筛选生产待办").input_value() == ""
            elif url == "stockup-recommendations":
                search = page.get_by_label("搜索备货建议")
                search.fill("SKU-1")
                page.get_by_text("清除筛选",exact=True).click()
                assert not search.input_value()
                page.locator(".supply-jumps button").last.click()
                assert page.evaluate("document.activeElement.id") == "supply-wms"
                assert page.url.endswith("#"+url)
            else:
                assert rows.count() == 3
                assert "3 / 4" in page.locator(".supply-filters").inner_text()
                search = page.get_by_label("搜索已加载需求")
                search.fill("sku-1")
                assert rows.count() == 1
                page.locator(".supply-filters button").click()
                assert rows.count() == 3
                if url == "stockup-execution":
                    for button in page.locator(".sc-queue-summary button").all():
                        button.click()
                        assert rows.count() == 1
                        button.click()
                        assert rows.count() == 3
            print(url,w,"ok",flush=True)
    assert not errors,errors
