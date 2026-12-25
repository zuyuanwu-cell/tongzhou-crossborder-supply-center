import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCollectorCenter } from "../server/collector-center.js";
import { loadShopeeBindings } from "../server/shopee-bindings.js";
import { createCollectorHandover } from "../server/collector-handover.js";

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(),"test-handover-"));
  let clock = Date.parse("2026-12-25T00:00:00Z");
  const now = () => clock, iso = () => new Date(clock).toISOString();
  const center = createCollectorCenter({filePath:join(dir,"center.json"),now});
  t.after(() => {center.flush(); rmSync(dir,{recursive:true,force:true});});
  const pair = name => center.pairNode({name,hostname:name,platforms:["Shopee"]}).node.id;
  const primary = pair("云电脑"), office = pair("办公电脑");
  const file = join(dir,"shopee-store-bindings.json");
  const seed = {storeId:"101",site:"ID",shopKey:"ID|shopee|seed",shopName:"IDSP0001-100001",
    platformShopName:"Seed",miaoshouShopId:"1",shopeeShopId:"90100001",aliases:["ID|shopee|legacy"]};
  writeFileSync(file,JSON.stringify({version:1,nodeId:primary,stores:[seed]}));
  const bindings = loadShopeeBindings(dir);
  const common = {enabled:true,matched:true,platform:"Shopee",site:"ID"};
  const shared = {...common,...seed};
  const shop = {...common,storeId:"102",storeName:"窗口二",shopKey:"ID|shopee|redshop",shopName:"IDSP0002-100002",
    shopeeShopId:"90100002",shopeeRegion:"ID",shopeeName:"Red Shop"};
  const target = {...common,storeId:"102",storeName:"接手窗口",matched:false,shopKey:""};
  const master = [{shopId:2,platformShopName:"Red Shop",shopNick:shop.shopName,site:"ID",platform:"shopee",status:"normal"}];
  const service = createCollectorHandover({center,bindings,primaryNodeId:primary,master:()=>master,now});
  const h = {...service, transfer:(input,by,directory=[{key:shop.shopKey,miaoshouShopId:"2",site:"ID",platform:"shopee"}]) =>
    service.transfer(input,by,directory)};
  const beat = (id,overrides={}) => center.heartbeat(id,{
    version:"0.6.59", shopeeRouting:1, routeRevision:h.routing(id).revision, storeListAt:iso(),
    stores: id === primary ? [shared,target] : [shared,shop],
    health:{ziniaoCli:true,bridge:"ok",checkedAt:iso()},...overrides});
  const sync = () => {beat(primary); beat(office); beat(office);};
  sync();
  const confirm = () => ({token:h.board().candidates[0]?.token, confirmed:true});
  return {dir,file,center,primary,office,bindings,shop,target,shared,master,h,beat,sync,confirm,pair,iso,advance:ms=>{clock+=ms;}};
}

test("同一窗口跨电脑只留主电脑，别名和延迟上传无法绕过", t => {
  const {h,office,primary,shared,bindings,shop} = setup(t);
  assert.deepEqual(h.routing(office).blockedStoreIds,["101"]);
  assert.deepEqual(h.routing(primary).blockedStoreIds,[]);
  assert.equal(h.board().shared,2);
  assert.equal(h.board().overlap,1);
  assert.equal(h.board().suppressed,1);
  assert.equal(h.board().duplicates[0].aligned,true);
  assert.equal(h.check(office,shared).allowed,false);
  assert.equal(h.check(office,{...shop,shopKey:"guess"}).allowed,false);
  const validate = (shopKey,evidence={}) => bindings.validate({id:office},[{shopKey,line:1}],[{evidence}],x=>x);
  for (const key of [shared.shopKey,shared.aliases[0]]) assert.throws(()=>validate(key),/未写入/);
  assert.throws(()=>validate(shop.shopKey,{storeId:shared.storeId}),/未写入/);
  assert.throws(()=>validate(shop.shopKey,{shopeeShopId:shared.shopeeShopId}),/未写入/);
  assert.doesNotThrow(()=>validate(shop.shopKey,shop));
  assert.doesNotThrow(()=>validate("ID|tiktok|redshop"));
});

test("交接确认后原电脑立即失去权限，持久化后按完整 ID 校验，双方另行确认同步", t => {
  const {h,office,primary,dir,shop,bindings,confirm,beat,shared} = setup(t);
  const input = confirm();
  assert.ok(input.token);
  assert.throws(()=>h.transfer({...input,confirmed:false},"tester"),/确认/);
  assert.throws(()=>h.transfer(input,"tester",[]),/日报目录/);
  assert.equal(h.transfer(input,"tester").to,primary);
  assert.throws(()=>h.transfer(input,"tester"),/变化/);
  assert.equal(h.check(office,shop).allowed,false);
  assert.equal(h.check(primary,shop).allowed,true);
  assert.equal(h.board().candidates.length,0);
  assert.equal(h.board().history[0].targetSynced,false);
  assert.equal(h.board().history[0].sourceSynced,false);
  assert.deepEqual(h.routing(office).blockedStoreIds,["101","102"]);
  const reloaded = loadShopeeBindings(dir);
  assert.equal(reloaded.revision,bindings.revision);
  assert.equal(reloaded.byStore.get("102").handover.by,"tester");
  const d = reloaded.directory(primary,[{...shop,countryCode:"ID",miaoshouShopId:"2"}])[0];
  assert.equal(d.requireFullShopId,true);
  assert.equal(d.expectedShopId,shop.shopeeShopId);
  const upload = (nodeId,id) => reloaded.validate({id:nodeId},[{shopKey:shop.shopKey,platform:"shopee",line:1,country:"ID"}],
    [{evidence:{platformShopName:shop.shopeeName,storeId:shop.storeId,shopeeShopId:id}}],x=>x);
  assert.throws(()=>upload(office,shop.shopeeShopId),/未写入/);
  assert.throws(()=>upload(primary,""),/未写入/);
  assert.throws(()=>upload(primary,"88100002"),/未写入/);
  assert.doesNotThrow(()=>upload(primary,shop.shopeeShopId)());
  beat(office); beat(primary,{stores:[shared,shop]});
  assert.ok(h.board().history[0].targetSynced && h.board().history[0].sourceSynced);
});

test("两店尾号交叉、第三店正确但目标缺少窗口，全部保持原归属", t => {
  const {h,beat,office,primary,shop,master,bindings,shared} = setup(t);
  const stores = [shop,{...shop,storeId:"103",shopKey:"ID|shopee|blue",shopeeName:"Blue",shopeeShopId:"90100003"},
    {...shop,storeId:"104",shopKey:"ID|shopee|gold",shopeeName:"Gold",shopeeShopId:"90100004"}];
  master[0].shopNick = "IDSP0002-100003";
  master.push({...master[0],shopId:3,platformShopName:"Blue",shopNick:"IDSP0003-100002"},
    {...master[0],shopId:4,platformShopName:"Gold",shopNick:"IDSP0004-100004"});
  beat(primary,{stores:[shared]}); beat(office,{stores});
  const rows = h.board().candidates;
  assert.equal(rows.length,3);
  assert.ok(rows.every(r=>!r.token && r.reasons.join().includes("紫鸟窗口")));
  assert.equal(rows.filter(r=>r.reasons.join().includes("尾号")).length,2);
  assert.equal(bindings.byStore.size,1);
});

test("确认时重查离线、旧版、名单时效、任务、身份、授权和待上传", t => {
  const {h,beat,office,primary,shop,target,master,confirm,sync,center,bindings} = setup(t);
  const input = confirm();
  for (const change of [{running:true},{shopeeRouting:0},{storeListAt:"bad"},{routeRevision:"old"},
      {health:{bridge:"down"}},{health:{uploadPendingSince:"2026-12-25"}},{stores:[{...shop,shopeeShopId:""}]},
      {stores:[{...shop,shopeeRegion:"MY"}]},{stores:[{...shop,shopeeName:"Other"}]}]) {
    beat(office,change); assert.throws(()=>h.transfer(input,"tester"),/变化/); sync();
  }
  for (const change of [{enabled:false},{site:"MY"},{shopeeShopId:"99100002"},{matched:true,shopKey:"other"}]) {
    beat(primary,{stores:[{...target,...change}]}); assert.throws(()=>h.transfer(input,"tester"),/变化/); sync();
  }
  master[0].status="disabled"; assert.throws(()=>h.transfer(input,"tester"),/变化/); master[0].status="normal";
  master.push({...master[0]}); assert.throws(()=>h.transfer(input,"tester"),/变化/); master.pop();
  master[0].shopId=20; assert.throws(()=>h.transfer(input,"tester"),/变化/); master[0].shopId=2;
  center.updateNode(primary,{disabled:true}); assert.throws(()=>h.transfer(input,"tester"),/变化/);
  center.updateNode(primary,{disabled:false}); sync();
  center.createCommand(office,{type:"refresh-stores"}); assert.throws(()=>h.transfer(input,"tester"),/变化/);
  assert.equal(bindings.byStore.size,1);
});

test("开窗与确认交接竞争时，先获准采集则不允许切换", t => {
  const {h,office,shop,confirm,advance,sync} = setup(t);
  const input = confirm();
  assert.ok(input.token && h.check(office,shop).allowed);
  assert.throws(()=>h.transfer(input,"tester"),/变化/);
  advance(181000); sync();
  assert.ok(h.transfer(confirm(),"tester"));
});

test("两个办公节点的同店冲突不自动选主，其他店不受影响", t => {
  const {h,office,shop,pair,beat,primary,shared,confirm} = setup(t);
  const other = pair("办公二");
  beat(other,{stores:[{...shop,storeId:"103"}]});
  assert.equal(h.check(office,shop).allowed,false);
  assert.ok(h.routing(office).blockedStoreIds.includes(shop.storeId));
  assert.ok(!confirm().token);
  assert.equal(h.check(primary,shared).allowed,true);
});

test("手动预览只能发现办公电脑独有的新窗口，共用窗口仍被拦截", t => {
  const {h,beat,office,shop,shared} = setup(t);
  const fresh = {...shop,storeId:"900",matched:false,shopKey:"",shopeeShopId:""};
  beat(office,{stores:[fresh,{...shared,matched:false,shopKey:""}]});
  assert.equal(h.check(office,fresh).allowed,false);
  assert.equal(h.check(office,{...fresh,preview:true}).allowed,true);
  assert.equal(h.check(office,{...fresh,storeId:shared.storeId,preview:true}).allowed,false);
});

test("外部修改绑定文件时不覆盖", t => {
  const {h,confirm,file,bindings} = setup(t);
  const current = JSON.parse(readFileSync(file,"utf8"));
  writeFileSync(file,JSON.stringify({...current,marker:"preserve"}));
  assert.throws(()=>h.transfer(confirm(),"tester"),/已变化/);
  assert.equal(JSON.parse(readFileSync(file,"utf8")).marker,"preserve");
  assert.equal(bindings.byStore.size,1);
});
