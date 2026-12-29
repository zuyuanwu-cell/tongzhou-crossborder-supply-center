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
    from playwright.sync_api import expect
    items = [dict(id=str(i), sku="TZ-100", skuNo="001", name="轻盈保湿乳", nameEn="Moisturizer",
                  country=country, countrySku=code+"-100", category="个护", unit="瓶", brand="同舟",
                  barcode=f"69200000{i}", channel="分销", stockQty=200, distributionPrice=10,
                  distributionCurrency="USD", status="在售", alert="正常", visualTone="food")
             for i,(country,code) in enumerate([("印尼","ID"),("马来西亚","MY")])]
    def catalog(route):
        response=route.fetch()
        data=response.json()
        data.update(catalog=items,productBase=[],source="sample",warning="",dataContext=dict(
            scopeLabel="模拟商品",source="snapshot",completeness="complete",timezone="Asia/Shanghai",
            generatedAt="2026-12-29T03:00:00Z",effectiveAt="2026-12-29T03:00:00Z"))
        route.fulfill(response=response,json=data)
    page.route(base+"/api/products?*",catalog)
    refs=[dict(id=str(i),temporarySku=f"TMP-{i}",productName=f"测试商品 {i}",specification="50ml") for i in range(3)]
    records=[dict(id=str(i),productRecordId=f"r{i}",sku=f"SKU-{i}",productName=f"建档商品 {i}",
                  updatedAt=f"2026-12-{i:02d}T00:00:00Z",status="partial" if i==1 else "completed",
                  jdyStatus="success",warehouseResults=[]) for i in range(1,11)]
    page.route(base+"/api/stockup/collaboration/product-refs?*",lambda r:r.fulfill(json=dict(ok=True,productRefs=refs)))
    page.route(base+"/api/stockup/workflow/product-coding",lambda r:r.fulfill(json=dict(
        ok=True,reservations=records,catalogSkuCount=100,warehouseOptions=[],rules=[])))

    def snapshot(name):
        page.wait_for_timeout(1050)
        page.screenshot(path=f"catalog-{name}-{w}.png")
        assert page.evaluate("document.documentElement.scrollWidth") <= w, (name,w)
        print(name,w,"ok",flush=True)

    for w in (1440,390):
        page.set_viewport_size({"width":w,"height":930})
        page.goto(base+f"/?catalog={w}#products")
        search=page.get_by_label("搜索商品",exact=True)
        search.fill("MY-100")
        result=page.locator(".catalog-matches button")
        expect(result).to_have_count(1)
        snapshot("search")
        for selector in [".catalog-reference-search", ".view-mode-group", ".catalog-clear-filters"]:
            box = page.locator(selector).bounding_box()
            assert 0 <= box["x"] and box["x"] + box["width"] <= w, (selector, box)
        result.click()
        modal=page.locator(".product-detail-modal")
        expect(modal.locator(".modal-head")).to_contain_text("MY-100")
        modal.get_by_role("tab",name=re.compile("素材库")).click()
        page.reload()
        expect(modal.locator(".modal-head")).to_contain_text("MY-100")
        expect(modal.locator('[role=tab][aria-selected=true]')).to_contain_text("素材库")
        modal.get_by_role("tab",name=re.compile("资质库")).click()
        page.reload()
        expect(modal.locator(".modal-head")).to_contain_text("MY-100")
        expect(modal.locator('[role=tab][aria-selected=true]')).to_contain_text("资质库")
        modal.get_by_role("tab",name="产品基础信息").click()
        modal.get_by_label("切换商品版本").select_option(index=0)
        expect(modal.locator(".modal-head")).to_contain_text("ID-100")
        expect(modal.locator(".product-info-grid dt")).to_have_count(19)
        snapshot("detail")
        modal.locator(".catalog-field-tools button").click()
        assert 0 < modal.locator(".product-info-grid dt").count() < 19
        modal.locator(".catalog-field-tools button").click()
        expect(modal.locator(".product-info-grid dt")).to_have_count(19)
        expect(modal.get_by_role("button", name="同步商品资料到 WMS")).to_have_count(1)
        modal.get_by_role("button", name="关闭弹窗", exact=True).click()
        search.fill("692000001")
        expect(result).to_contain_text("MY-100")
        page.get_by_title("价格矩阵").click()
        expect(page.locator(".catalog-price-matrix-panel")).to_be_visible()
        page.goto(base+f"/?coding={w}#stockup")
        page.locator(".sc-tabs").get_by_text("新品编码",exact=True).click()
        history=page.locator(".sku-history-list article")
        expect(history).to_have_count(8)
        snapshot("coding")
        page.get_by_text("查看失败记录 ↓").click()
        expect(history).to_have_count(1)
        expect(history).to_contain_text("SKU-1")
        page.locator(".sku-coding-history .queue-filter button").click()
        page.get_by_text("加载更多记录").click()
        expect(history).to_have_count(10)
        page.get_by_label("搜索建档记录").fill("sku-9")
        expect(history).to_have_count(1)
        page.locator(".sku-source-tabs button").last.click()
        page.get_by_label("搜索临时商品").fill("TMP-2")
        expect(page.locator(".sku-coding-queue > button")).to_have_count(1)
        page.locator(".sku-coding-queue > button").click()
        expect(page.locator(".sku-coding-queue > button.active")).to_contain_text("TMP-2")
    page.evaluate("token=>localStorage.setItem('tongzhou_auth_token',token)",fixture["tokens"]["sales"])
    page.goto(base+"/?limited=1#products?sku=MY-100&tab=base")
    expect(modal.locator(".modal-head")).to_contain_text("MY-100")
    expect(modal.get_by_role("tab",name="AI 上架")).to_have_count(0)
    expect(modal.locator(".catalog-attribute-sync-button")).to_have_count(0)
    expect(page.locator(".catalog-price-sync-button")).to_have_count(0)
    expect(page.locator('[aria-label="价格口径"] button')).to_have_count(0)
    page.goto(base+"/?limited=2#products?sku=TZ-100&variant=missing")
    expect(page.locator(".product-detail-not-found")).to_be_visible()
    expect(page.locator(".catalog-reference-search")).to_be_visible()
    page.unroute_all(behavior="wait")
    browser.close()
    assert not errors,errors
