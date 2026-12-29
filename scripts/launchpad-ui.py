import json,sys,re
from playwright.sync_api import sync_playwright
fixture=json.load(sys.stdin)
base=fixture["baseUrl"]
assert re.fullmatch(r"http://127\.0\.0\.1:\d+",base)
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    for role,width in [("admin",1500),("warehouse",1280),("direct",1280),("distributor",390),("sales",1366),("onlyAfter",390),("onlyTicket",1366)]:
        page=browser.new_page(viewport={"width":width,"height":920})
        page.set_default_timeout(6500)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(base+"/") else r.abort())
        page.add_init_script("if (location.origin === " + json.dumps(base) + ") localStorage.setItem('tongzhou_auth_token'," + json.dumps(fixture["tokens"][role]) + ")")
        page.goto(base+"/?test=home")
        page.locator(".lp-banner").wait_for()
        page.wait_for_function("!document.querySelector('.lp [aria-label=刷新待办]:disabled')")
        page.wait_for_timeout(350)
        for label in ("更新日志", "意见反馈"):
            assert page.locator(f'.topbar-actions button[aria-label="{label}"]').count()==1,(role,label)
        page.screenshot(path="lp-"+role+".png")
        print(role,page.locator(".lp-layout").inner_text()[:100],flush=True)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
        assert "读取失败" not in page.locator(".lp").inner_text()
        expected_forms = {"admin":2,"direct":2,"onlyAfter":1,"onlyTicket":1}.get(role,0)
        assert page.locator(".lp-forms a").count()==expected_forms
        if role in ["admin","direct","distributor","sales"]:
            assert page.locator(".search-box:visible, .lp form:visible").count()==1
        if role=="admin":
            section=page.locator(".sidebar-nav-section").filter(has_text="库存与仓库")
            section.locator(".nav-section-toggle").click()
            assert section.get_by_text("库存风险",exact=True).is_visible()
            assert not section.get_by_text("库存快照",exact=True).is_visible()
            section.locator(".lp-more").click()
            section.get_by_text("库存快照",exact=True).wait_for()
            section.locator(".lp-more").click()
            page.locator("#lp-tasks summary").click()
            page.locator("#lp-tasks .lp-task").first.wait_for()
            page.get_by_label("角色推荐").select_option("商品")
            page.locator(".lp-grid a[href='#product-launch']").wait_for()
            page.get_by_label("角色推荐").select_option("管理")
        if role in ["onlyAfter","onlyTicket","direct"]:
            for title,selector in [("提交售后单",".after-sales-form-flow"),("提交仓库工单",".wt-form-grid")]:
                if (title=="提交售后单" and role=="onlyTicket") or (title=="提交仓库工单" and role=="onlyAfter"):
                    continue
                page.locator(".lp-forms").get_by_text(title,exact=True).click()
                page.locator(selector).first.wait_for()
                if role=="direct":
                    page.reload()
                    page.locator(selector).first.wait_for()
                page.go_back()
                page.locator(".lp-banner").wait_for()
        if role in ["direct", "onlyAfter", "onlyTicket"]:
            page.goto(base+"/#operations-home")
            page.locator(".role-home").wait_for()
            assert page.locator('.rh-controls a[href*="view=create"]').count()==expected_forms
            for title,selector in [("提交售后单",".after-sales-form-flow"),("提交仓库工单",".wt-form-grid")]:
                allowed = (role=="direct" or (role=="onlyAfter")==(title=="提交售后单"))
                link=page.locator(".rh-controls").get_by_text(title,exact=True)
                assert link.count()==int(allowed)
                if not allowed: continue
                link.click()
                page.locator(selector).first.wait_for()
                page.reload()
                page.locator(selector).first.wait_for()
                page.go_back()
                page.locator(".role-home").wait_for()
            page.goto(base+"/#home")
            page.locator(".lp-banner").wait_for()
        if width<600: page.locator(".lp-trigger").click()
        else: page.keyboard.press("Control+k")
        field=page.get_by_label("功能关键词")
        if role=="admin":
            assert page.locator(".lp-list > div").count()==8
            page.locator(".lp-result-title button").click()
            assert page.locator(".lp-list > div").count()>8
            for key,title in [("动销监控","库存风险"),("店铺 关联","店铺管理"),("提交 仓库","提交仓库工单"),("ｍｃｐ","MCP 与 API"),("库存快照","库存快照")]:
                field.fill(key)
                assert title in page.locator(".lp-list > div").first.inner_text(),key
        if role in ["onlyAfter","onlyTicket"]:
            field.fill("提交")
            assert page.locator(".lp-list > div").count()==1
        field.fill("日报")
        if role in ["sales","admin"]:
            page.locator(".lp-list").get_by_text("店铺日报",exact=False).wait_for()
        else: assert "店铺日报" not in page.locator(".lp-list").inner_text()
        if role=="admin":
            field.fill("权限")
            page.screenshot(path="lp-search.png")
            field.fill("外部组织")
            page.locator(".lp-dialog").get_by_label("收藏外部组织",exact=True).click()
            field.press("Enter")
            page.locator(".pt-counts").wait_for()
            page.reload()
            page.locator(".pt-counts").wait_for()
            page.locator(".lp-home-link").click()
            page.locator(".lp .marked").first.wait_for()
            assert page.locator(".lp a:not(#lp-tasks a)[href='#users?tab=partners']").count()==1
            assert page.locator(".lp-grid a").first.get_attribute("href")=="#users?tab=partners"
        if role=="warehouse":
            field.fill("收货")
            assert "物流与收货" in page.locator(".lp-list").inner_text()
        if role=="distributor":
            field.press("Escape")
            page.locator(".lp-mobile a").click()
            page.wait_for_url("**#home?tab=tasks")
            page.locator(".lp-mobile button").last.click()
            page.locator(".sidebar.open").wait_for()
        if role=="sales":
            field.press("Enter")
            page.wait_for_url("**#shop-daily")
            page.locator(".shop-daily").wait_for()
        if role=="direct":
            field.press("Escape")
            page.locator(".lp-banner select").select_option("#products")
            page.goto(base+"/?test=start")
            page.wait_for_url("**#products")
        assert not errors,errors
        page.close()
    for url,expected in [("/","#home"),("/#users?tab=partners","#users?tab=partners")]:
        page=browser.new_page()
        page.set_default_timeout(8500)
        page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(base+"/") else r.abort())
        page.goto(base+url)
        page.locator(".login-screen").wait_for()
        page.get_by_placeholder("请输入账号",exact=True).fill("demoadmin")
        page.get_by_placeholder("请输入密码",exact=True).fill(fixture["password"])
        page.locator(".login-submit-button").click()
        page.locator(".lp-banner" if expected=="#home" else ".pt-counts").wait_for()
        assert page.url.endswith(expected)
        page.close()
    browser.close()
print("Login, deep links, role navigation and search passed")
