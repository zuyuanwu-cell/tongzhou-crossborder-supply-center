import json,sys,shutil,re
from datetime import datetime,timezone
from playwright.sync_api import sync_playwright
fixture=json.load(sys.stdin)
base=fixture["baseUrl"]
assert re.fullmatch(r"http://127\.0\.0\.1:\d+",base)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
    page=browser.new_page(viewport={"width":1440,"height":930},timezone_id="Asia/Shanghai")
    page.clock.set_fixed_time(datetime(2026,12,29,3,tzinfo=timezone.utc))
    page.set_default_timeout(8000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(base+"/") else r.abort())
    page.goto(base)
    page.evaluate("token=>localStorage.setItem('tongzhou_auth_token',token)",fixture["tokens"]["admin"])
    from urllib.parse import parse_qs,urlparse
    from playwright.sync_api import expect
    api = base + "/api/stockup/collaboration/"
    # Seed the isolated server so the actual 3D workbench loads its own calculated candidates.
    for name in ["测试一柜","测试二柜"]:
        item = dict(id="sku-1",sku="SKU-1",productName="测试商品",cartonCount=16,unitsPerCarton=24,
                    cartonLengthCm=60,cartonWidthCm=40,cartonHeightCm=40,cartonWeightKg=10,orientation="upright",priority=5)
        result = page.request.post(base+"/api/container-loading/plans",
            headers={"Authorization":"Bearer "+fixture["tokens"]["admin"]},
            data=dict(name=name,containerType="20GP",selectedStrategy="balanced",items=[item]))
        assert result.ok, result.text()

    shipments = [dict(id=str(i),shipmentNo=f"FY-00{i}",originWarehouse="国内仓",destinationWarehouseName="雅加达仓",
                      workflowVersion=2,status=status,trackingNo=f"EXP-00{i}",packages=10,chargeableWeightKg=100,lines=[])
                 for i,status in enumerate(["inventory_reserved","handed_over","overseas_received"],1)]
    receipts = [dict(id=str(i),receiptNo=f"RC-00{i}",warehouseName="雅加达仓",arrivedAt="2026-12-10",
                     shipmentId=str(i),lifecycleStatus="active",status="costed" if i==3 else "pending")
                for i in (1,2,3)]
    page.route(api+"shipments",lambda r:r.fulfill(json=dict(ok=True,shipments=shipments)))
    page.route(api+"receipts?*",lambda r:r.fulfill(json=dict(ok=True,receipts=receipts)))
    page.route(api+"reports/monthly-cost-periods?*",lambda r:r.fulfill(json=dict(ok=True,periods=[])))

    delayed = []
    def monthly(route):
        params = parse_qs(urlparse(route.request.url).query)
        month = params["month"][0]
        if month == "2026-10":
            delayed.append(route)
            return
        term = params.get("keyword",[""])[0]
        rows = [dict(month=month,country="印尼",warehouseName="雅加达仓",sku=f"SKU-{i}",productName=f"示例商品 {i}",
                     receivedQty=100,batchCount=2,goodsUnitCostCny=12,allocatedUnitCostCny=2,
                     weightedUnitCostCny=14,totalCostCny=1400) for i in (1,2) if term in f"SKU-{i}"]
        route.fulfill(json=dict(ok=True,month=month,period=dict(month=month,status="active"),items=rows,
                                totals=dict(skuCount=len(rows),receivedQty=len(rows)*100,totalCostCny=len(rows)*1400)))
    page.route(api+"reports/monthly-cost?*",monthly)
    for width in [1440,390]:
        page.set_viewport_size(dict(width=width,height=930))
        for url,root,selector,label,query,count in [
            ("stockup-logistics",".sc-dispatch-readiness-metrics",".dispatch-panel .sc-shipment-card","发运单","exp-002",3),
            ("container-loading",".cl-layout",".cl-plan-list > button","装柜方案","一柜",2),
            ("stockup-cost",".sc-cost-layout",".sc-cost-receipt-list button","到仓批次","rc-002",2),
            ("stockup-cost-report",".sc-report-metrics",".sc-report-table > div:not(.head)","月度成本","SKU-1",2),
        ]:
            page.goto(base+f"/?test={url}-{width}#{url}")
            rows = page.locator(selector)
            expect(rows).to_have_count(count)
            if url == "container-loading":
                page.locator(".cl-plan-head").wait_for()
            page.wait_for_timeout(300)
            print(url,width,page.evaluate("document.documentElement.scrollWidth"),page.locator(root).bounding_box(),flush=True)
            page.screenshot(path=f"{url}-{width}.png",full_page=True)
            assert page.evaluate("document.documentElement.scrollWidth") <= width
            field = page.get_by_label("搜索"+label)
            field.fill(query)
            if label=="月度成本":
                download=page.get_by_text("下载 CSV",exact=True)
                expect(download).to_be_disabled()
                field.press("Enter")
                expect(rows).to_have_count(1)
                months = page.locator('input[type=month]')
                with page.expect_request("**/monthly-cost?month=2026-10*"):
                    months.fill("2026-10")
                months.fill("2026-11")
                expect(download).to_be_enabled()
                delayed.pop().fulfill(json=dict(ok=True,period=dict(month="2026-10",status="active"),
                                                items=[],totals=dict(skuCount=0,receivedQty=0,totalCostCny=0)))
                expect(rows).to_have_count(1)
                with page.expect_download() as pending:
                    download.click()
                csv = pending.value.path().read_text(encoding="utf-8-sig")
                assert "2026-11" in csv and "SKU-1" in csv and "SKU-2" not in csv
                page.get_by_text("清除",exact=True).click()
                expect(rows).to_have_count(2)
                page.locator(".sc-report-lifecycle-tabs button").nth(1).click()
                expect(download).to_be_disabled()
                expect(rows).to_have_count(0)
                continue
            expect(rows).to_have_count(1)
            if label=="发运单":
                page.get_by_label("发运单状态").select_option("inventory_reserved")
                expect(rows).to_have_count(0)
            if label=="装柜方案":
                page.get_by_label("装柜方案状态").select_option("confirmed")
                expect(rows).to_have_count(0)
                expect(page.locator(".cl-plan-head")).to_be_visible()
            page.locator(".queue-filter button").click()
            expect(rows).to_have_count(count)
            if label=="到仓批次":
                page.locator(".sc-lifecycle-tabs button").nth(1).click()
                expect(rows).to_have_count(1)
                expect(rows).to_contain_text("RC-003")
    assert not errors,errors
