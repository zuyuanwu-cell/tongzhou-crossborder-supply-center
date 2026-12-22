import { randomBytes } from "node:crypto";

// The page contains no store data. Retrieve details only for the current user's
// visible stores and dates, using the same session as the main application.
function boot(){
  "use strict";
  const $=id=>document.getElementById(id), add=(el,tag,text,cls)=>{
    const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;el.append(node);return node;
  };
  const country={ID:"印尼",MY:"马来西亚",VN:"越南"},fmt=n=>n==null?"—":n.toLocaleString("zh-CN",{maximumFractionDigits:2});
  const plus=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)?a+b:null;
  const dateTitle=(a,b)=>a===b?a:a+" 至 "+b;
  const when=x=>new Date(x).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false});
  const path="/api/shop-daily-report/tiktok-links";
  let list=null,active="",current=null,mode="both",stamp=0,source=null,editing=null;
  const daily=location.pathname.endsWith("/tiktok-daily");
  const shift=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10);
  const yesterday=new Date(Date.now()-17*3600000).toISOString().slice(0,10);
  if(daily){
    document.title="TikTok 商品日报 · 同舟供应链中台";
    document.querySelector("h1").textContent="TikTok 商品日报";
    if(window.self!==window.top){
      document.querySelector("header > div").hidden=true;
      document.querySelector("header .tools a").hidden=true;
      document.body.classList.add("embedded");
    }
    $("dates").hidden=false;$("range").hidden=true;
    const query=new URLSearchParams(location.search);
    const day=query.get("day");
    $("day").max=yesterday;$("day").value=day&&/^20\d\d-\d\d-\d\d$/.test(day)&&day<=yesterday?day:yesterday;
    if(!$("day").value)$("day").value=yesterday;
    active=query.get("shopKey")||"";
    $("backDaily").hidden=false;
    $("backDaily").onclick=()=>{
      const q=new URLSearchParams({platform:"tiktok",day:$("day").value,shopKey:active});
      if(window.self===window.top)location.href="/#shop-daily?"+q;
      else window.parent.location.hash="#shop-daily?"+q;
    };
    const change=n=>{
      const day=shift($("day").value||yesterday,n);
      $("day").value=day>yesterday?yesterday:day;refresh();
    };
    $("prev").onclick=()=>change(-1);$("next").onclick=()=>change(1);
    $("day").onchange=()=>change(0);
  }
  const range=()=>{
    if(daily)return {start:$("day").value,end:$("day").value};const [start,end]=$("range").value.split("/");return {start,end}};
  async function call(params={},post=false){
    const token=localStorage.getItem("tongzhou_auth_token");
    if(!token)throw Error("请先登录中台，再回到这里点击刷新。");
    const res=await fetch(path+(post?"":"?"+new URLSearchParams(params)),{method:post?"POST":"GET",cache:"no-store",credentials:"same-origin",
      headers:{Authorization:"Bearer "+token,...(post?{"Content-Type":"application/json"}:{})},body:post?JSON.stringify(params):undefined});
    if(res.status===401)throw Error("中台登录已过期，请重新登录后刷新。");
    const data=await res.json();
    if(!res.ok||!data.ok)throw Error(data.message||"读取失败，请刷新。");return data;
  }
  function message(msg){$("alert").hidden=!msg;$("alert").textContent=msg||""}
  function clear(){
    $("detail").hidden=true;$("empty").hidden=false;current=null;
    for(const el of ["cards","head","body","tabs"])$(el).replaceChildren();
  }
  async function refresh(){
    list=null;if(daily)$("next").disabled=$("day").value>=yesterday;
    $("progress").textContent="";
    const ticket=++stamp,old=$("range").value;message("");clear();$("shops").replaceChildren();$("empty").textContent="正在读取授权店铺…";
    try{
      const r=await call(daily?{day:$("day").value}:{});if(ticket!==stamp)return;list=r;
      if(daily){renderList();return}
      const times=[...new Set(r.periods.map(p=>p.start+"/"+p.end))];
      $("range").replaceChildren();
      for(const s of times){const [a,b]=s.split("/");add($("range"),"option",dateTitle(a,b)).value=s}
      if(times.includes(old))$("range").value=old;
      else if(times.length)$("range").value=times.find(x=>x.split("/")[0]!==x.split("/")[1])||times[0];
      renderList();
    }catch(e){if(ticket===stamp){list=null;$("empty").textContent="登录后可查看有权限的店铺。";message(e.message)}}
  }
  function renderList(){
    if(!list)return;
    const {start,end}=range(),lookup=new Map(list.periods.filter(p=>p.start===start&&p.end===end).map(p=>[p.key,p]));
    const q=$("findShop").value.trim().toLowerCase(),site=$("site").value;
    const shops=list.shops.filter(x=>(!site||x.site===site)&&[x.alias,x.name,x.key].some(s=>s.toLowerCase().includes(q)))
      .sort((a,b)=>Number(lookup.has(b.key))-Number(lookup.has(a.key))||a.name.localeCompare(b.name,"zh"));
    const count=shops.filter(s=>{const p=lookup.get(s.key);return daily?p?.overview&&!p.overview.legacy:!!p}).length;
    $("progress").textContent=count+" / "+shops.length+(daily?" 家有正式日报":" 家有数据");
    $("shops").replaceChildren();
    for(const s of shops){
      const b=add($("shops"),"button");b.dataset.key=s.key;
      const p=lookup.get(s.key),small=add(b,"small",country[s.site]+" · "+(p?p.summary.noProducts?"商品待补":p.summary.links+" 个商品":s.linked?"本期未入库":"待核实店铺"),p?"ok":"pending");
      if(daily&&p)add(b,"small",!p.overview?"日报待核实":p.overview.legacy?"历史日报保留":"TikTok "+fmt(p.overview.orderCount)+" 单",!p.overview||p.overview.legacy?"pending":"ok");
      if(p?.summary.issues.length)add(small,"span","  有提示","pending");
      add(b,"b",s.alias||s.name);if(s.alias&&s.name!==s.alias)add(b,"span",s.name);
      b.onclick=()=>select(s,p);
    }
    if(daily&&active&&!list.shops.some(s=>s.key===active)){
      stamp++;clear();$("empty").textContent="找不到对应的授权店铺，请从左侧选择。";return;
    }
    const selected=shops.find(x=>x.key===active&&(daily||lookup.has(x.key)))||shops.find(x=>lookup.get(x.key)?.overview?.orderCount!=null&&!lookup.get(x.key).summary.noProducts)||shops[0];
    if(selected)select(selected,lookup.get(selected.key));else{stamp++;clear();$("empty").textContent="没有符合条件的店铺。"}
  }
  async function select(s,p){
    const ticket=++stamp;clear();active=s.key;message("");
    for(const b of $("shops").children)b.classList.toggle("selected",b.dataset.key===active);
    if(!p){$("empty").textContent=(s.alias||s.name)+" · 本期未取得可核验的商品数据，未计为零。";return}
    const overview=p.overview;
    if(p.summary.noProducts){
      const desc=overview.legacy?"历史日报保留，等待复核":"TikTok "+fmt(overview.orderCount)+" 单 · 展示 "+fmt(overview.impressions)+" · 访客 "+fmt(overview.visitors)+(list.revenue?" · 成交 "+fmt(overview.payAmount)+" "+overview.currency:"");
      $("empty").textContent=(s.alias||s.name)+" · "+desc+"。当日商品明细待补。";return;
    }
    $("empty").textContent="正在读取商品明细…";
    try{
      const req={key:s.key,start:p.start,end:p.end},d=await call(req);
      if(ticket!==stamp)return;
      current=d;source=req;mode=s.site==="ID"?"both":"tt";$("query").value="";$("only").checked=false;
      $("empty").hidden=true;$("detail").hidden=false;
      $("store").textContent=s.alias||s.name;
      $("sub").textContent=country[s.site]+"  ·  "+(s.alias&&s.alias!==s.name?s.name+"  ·  ":"")+"订单命中 "+p.summary.hits+"/"+p.summary.sample+"  ·  北京时间 "+when(d.updated)+" 采集";
      const a=d.period;
      const card=(label,value,desc)=>{const c=add($("cards"),"section");add(c,"span",label);add(c,"b",value);add(c,"small",desc)};
      const official=overview&&!overview.legacy;
      const notices=[...a.issues];
      if(daily&&!official)notices.unshift(overview?.legacy?"保留原版日报，以下复采数据仅供核对。":"店铺日报待核实，以下明细仅供核对。");
      if(daily&&official){
        card("TikTok Shop",fmt(overview.orderCount)+" 单",list.revenue?"成交 "+fmt(overview.payAmount)+" "+overview.currency:"平台订单");
        card("TikTok 展示",fmt(overview.impressions),"访客 "+fmt(overview.visitors));
        if(a.channels){
          const tp=a.channels.tokopedia;
          card("Tokopedia",fmt(tp?.orders)+" 单",list.revenue?fmt(tp?.gmv)+" IDR":"访客 "+fmt(tp?.visitors));
          card("印尼双渠道",fmt(plus(overview.orderCount,tp?.orders))+" 单",list.revenue?fmt(plus(overview.payAmount,tp?.gmv))+" IDR":"访客不相加");
          const tt=a.channels.tiktok;
          if(tt&&(tt.orders!==overview.orderCount||(list.revenue&&tt.gmv!==overview.payAmount)))notices.push("商品报表与正式日报的店铺汇总有差异，顶部采用正式日报。");
        }
      }else if(a.channels){
        for(const [key,label] of [["total","双渠道合计"],["tiktok","TikTok Shop"],["tokopedia","Tokopedia"]]){
          const v=a.channels[key];card(label,fmt(v?.orders)+" 单", (list.revenue?fmt(v?.gmv)+" IDR":"")+(key==="total"?"":("  ·  访客 "+fmt(v?.visitors))));
        }
      }else {
        const count=k=>a.rows.length&&a.rows.every(r=>Number.isFinite(r[k]))?a.rows.reduce((n,r)=>n+r[k],0):null;
        card("商品数",fmt(a.rows.length),"TikTok Shop");
        card("展示次数",fmt(count("impressions")),"点击 "+fmt(count("clicks")));
        card("商品订单合计",fmt(count("orders")),list.revenue?fmt(count("gmv"))+" "+a.currency:"跨商品可能重复");
      }
      if(list.cost)card("广告账户花费",fmt(a.costTotal)+(a.adCurrency?" "+a.adCurrency:""),a.adZone?"UTC"+a.adZone+" · 不分摊":"未取到完整数据");
      message(notices.join("　"));
      draw();
    }catch(e){if(ticket===stamp){clear();message(e.message);$("empty").textContent="读取失败，请重试。"}}
  }
  function draw(){
    if(!current)return;
    const {period:a,notes}=current,dual=!!a.channels;
    const tabs=[...(dual?[["both","双渠道对照"]]:[]),["tt","TikTok Shop"],...(dual?[["tp","Tokopedia"]]:[]),...(list.cost?[["ads","广告明细"]]:[]),["notes","核对意见"]];
    $("tabs").replaceChildren();
    for(const [k,v] of tabs){const b=add($("tabs"),"button",v,k===mode?"on":"");b.onclick=()=>{mode=k;$("only").checked=false;draw()}}
    const tt=new Map(a.rows.map(x=>[x.id,x])),tp=new Map((a.channels?.products||[]).map(x=>[x.id,x]));
    const ads=new Map([...a.adOnly,...a.rows.map(r=>r.ad).filter(Boolean)].map(v=>[v.id,v]));
    const ids=mode==="tt"?[...tt.keys()]:mode==="tp"?[...tp.keys()]:mode==="ads"?[...ads.keys()]:mode==="notes"?[...new Set(notes.map(x=>x.id))]:[...new Set([...tt.keys(),...tp.keys()])];
    const g=list.revenue,c=list.cost;
    const cols={both:["TikTok 单","Toko 单","合计单量",...(g?["TikTok 金额","Toko 金额","合计 "+a.currency]:[]),"TikTok 件","Toko 件"],
      tt:["展示","点击","去重展示","去重点击","加购","加购人数","商品订单","规格订单","售出件数",...(g?["成交额 "+a.currency,"退款额","直播","视频","达人","商品卡"]:[])],
      tp:["展示","浏览 PV","商品订单","售出件数",...(g?["成交额 IDR"]:[])],
      ads:["广告费 "+a.adCurrency,"广告规格单",...(g?["广告归因金额"]:[]),"计划数","商品页"],
      notes:["核对意见","记录时间"]};
    const q=$("query").value.trim().toLowerCase();
    const rows=ids.map(id=>({id,x:tt.get(id),y:tp.get(id),ad:ads.get(id),title:(tt.get(id)||tp.get(id)||ads.get(id))?.title||""}))
      .filter(r=>(r.id+" "+r.title).toLowerCase().includes(q)&&(!$("only").checked||(mode==="ads"?r.ad?.cost>0:mode==="tt"?r.x?.orders>0:mode==="tp"?r.y?.orders>0:r.x?.orders>0||r.y?.orders>0)))
      .sort((a,b)=>mode==="ads"?b.ad.cost-a.ad.cost:(b.y?.orders||0)-(a.y?.orders||0)||(b.x?.orders||0)-(a.x?.orders||0));
    $("filterText").textContent=mode==="ads"?"只看有花费":"只看有订单";
    $("n").textContent=rows.length+" 个商品";
    $("head").replaceChildren();$("body").replaceChildren();
    for(const k of ["商品编号 / 商品",...(list.canNote?["核对"]:[]),...cols[mode]])add($("head"),"th",k);
    for(const {id,title,x,y,ad} of rows){
      const tr=add($("body"),"tr"),first=add(tr,"td");add(first,"b",id);add(first,"span",title).title=title;
      const comments=notes.filter(n=>n.id===id);
      if(list.canNote){
        const b=add(add(tr,"td"),"button",comments.length?"已记录":"填写","edit");
        b.onclick=()=>{editing={...source,productId:id};$("product").textContent=id;$("comment").value=comments.find(n=>n.mine)?.comment||"";$("dialog").showModal()};
      }
      let values;
      if(mode==="both")values=[x?.orders,y?.orders,plus(x?.orders,y?.orders),...(g?[x?.gmv,y?.gmv,plus(x?.gmv,y?.gmv)]:[]),x?.units,y?.units];
      if(mode==="tp")values=[y.impressions,y.views,y.orders,y.units,...(g?[y.gmv]:[])];
      if(mode==="tt")values=[x.impressions,x.clicks,x.uniqueImpressions,x.uniqueClicks,x.cart,x.cartUsers,x.orders,x.skuOrders,x.units,...(g?[x.gmv,x.refunds,x.liveGMV,x.videoGMV,x.creatorGMV,x.cardGMV]:[])];
      if(mode==="ads")values=[ad.cost,ad.adOrders,...(g?[ad.adRevenue]:[]),ad.campaigns,x?"已对应":"仅广告侧"];
      if(mode==="notes")values=[comments.map(n=>(n.mine?"我　":"同事　")+n.comment).join("\n"),when(comments[0].changed)];
      values.forEach((v,i)=>add(tr,"td",typeof v==="string"?v:fmt(v),mode==="notes"&&!i?"remarks":mode==="both"&&i===1&&v>0?"mark":""));
    }
    if(!rows.length)add(add($("body"),"tr"),"td",mode==="tp"&&!a.channels.products?"Tokopedia 明细待补":mode==="ads"&&a.costTotal==null?"广告待补":"暂无对应记录").colSpan=cols[mode].length+2;
    $("grid").scrollTo(0,0);
    $("help").textContent=(dual?"印尼按渠道区分。Toko 表示 Tokopedia，浏览量与 TikTok 点击分开统计。访客不相加。":"商品单量可能跨商品重复。")+
      " 横线表示未取得数据。商品页展示平台原数，测评扣减及利润见店铺日报。按店铺当地日期统计。"+(c&&a.gap?" 广告账户总额与明细相差 "+fmt(a.gap)+" "+a.adCurrency+"。":"");
  }
  $("post").onclick=async()=>{
    const c=$("comment").value.trim();if(!c||!editing)return;
    $("post").disabled=true;
    try{
      await call({...editing,comment:c},true);$("dialog").close();
      const key=source;const data=await call(key);if(key===source){current=data;mode="notes";$("only").checked=false;$("query").value="";draw()}
    }catch(e){$("dialog").close();message(e.message)}finally{$("post").disabled=false}
  };
  $("close").onclick=()=>$("dialog").close();
  $("refresh").onclick=refresh;$("range").onchange=renderList;$("site").onchange=renderList;
  $("findShop").oninput=renderList;$("query").oninput=draw;$("only").onchange=draw;
  window.addEventListener("storage",e=>{if(!e.key||e.key==="tongzhou_auth_token")refresh()});
  refresh();
}
export function sendTikTokReviewPage(res){
  const nonce=randomBytes(18).toString("base64");
  res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
    "Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; base-uri 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'self'; form-action 'none'; frame-ancestors 'self'"});
  res.end(`<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>TikTok 商品核对 · 同舟供应链中台</title>
<style nonce="${nonce}">
*{box-sizing:border-box}body{margin:0;background:#f2f6fa;color:#13314e;font:14px/1.55 "Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}
main{margin:auto;max-width:2000px;padding:20px 2.5%}header,nav,.toolbar,.line,.tools{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
header,.toolbar,.line{justify-content:space-between}header{margin-bottom:19px}a{color:#096f69;text-decoration:none}a:hover{text-decoration:underline}h1{font-size:25px;line-height:1.2;margin:6px 0 0}h2{margin:0;font-size:20px}small,#sub,#help,.hint{color:#567087;font-size:12px}#help{margin:12px 0}
button,input,select,textarea{font:inherit;border:1px solid #c9d9e4;color:inherit;background:white;border-radius:7px;padding:8px 11px;max-width:100%}
button{cursor:pointer}button:hover{background:#e6f6f3}button.on,#post,#refresh{background:#086c68;border-color:#086c68;color:white}button:disabled{opacity:.5}
.workspace{display:grid;grid-template-columns:258px minmax(0,1fr);gap:20px}aside,article{min-width:0}
aside{padding:14px;background:white;border:1px solid #dce7ee;border-radius:10px;align-self:start}#shops{max-height:calc(100vh - 246px);overflow:auto}aside input{width:100%;margin:10px 0}
#shops button{text-align:left;border:1px solid transparent;border-bottom:1px solid #e7eef3;width:100%;padding:12px 8px;display:grid;gap:3px}#shops button.selected{background:#e9f5f4;border-color:#79bcba}#shops button>b,#shops button>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#shops button>span{color:#60788b;font-size:12px}.pending{color:#9f5912}.ok,#progress,#n{color:#08786c}#progress{font-size:12px}
#cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(178px,1fr));gap:12px;margin:15px 0}
section{display:grid;gap:4px;padding:14px 16px;border:1px solid #dce7ee;background:white;border-radius:10px}section:first-child{background:#123b5c;border-color:#123b5c;color:white}section:first-child small{color:#c3e6ea}section b{font-size:23px}section span{font-weight:600}
#alert{padding:10px 15px;background:#fff2de;color:#894812;border-left:4px solid #df8c2f;margin:0 0 13px}#empty{background:white;color:#62798c;text-align:center;padding:70px 14px;border-radius:10px}
#grid{border:1px solid #d6e2ea;background:white;max-height:calc(100vh - 406px);min-height:225px;overflow:auto;border-radius:8px}table{width:100%;border-spacing:0;text-align:right;font-size:13px;white-space:nowrap}
td,th{padding:10px 13px;border-bottom:1px solid #e2ebf0}td{background:white}tr:nth-child(even) td{background:#f6f9fb}tr:hover td{background:#e6f6f4}th{position:sticky;top:0;background:#193f5b;color:white;z-index:2}
td:first-child,th:first-child{text-align:left;position:sticky;left:0;box-shadow:1px 0 3px #193f5b12;z-index:1}th:first-child{z-index:3}td:first-child span{display:block;color:#526d83;max-width:235px;overflow:hidden;text-overflow:ellipsis;font-size:12px}.mark{background:#d5f1e8!important;color:#087168;font-weight:bold}.remarks{white-space:pre-wrap;overflow-wrap:anywhere;min-width:220px;text-align:left}
.toolbar{margin:12px 0}nav button,.tools{font-size:13px}.tools input[type=search]{width:185px}.edit{padding:4px 9px;color:#086c68}dialog{width:min(420px,90%);color:#16334b;border:none;border-radius:10px;padding:20px}dialog::backdrop{background:#12293f70}textarea{display:block;width:100%;min-height:120px;margin:12px 0}label{display:flex;align-items:center}
.embedded main{padding:0 2px 12px}.embedded header{margin:0 0 12px}.embedded{background:transparent}.embedded #shops{max-height:calc(100vh - 170px)}.embedded #grid{max-height:calc(100vh - 348px)}#dates{gap:4px}#dates button{min-width:35px}[hidden]{display:none!important}@media(max-width:920px){.workspace{grid-template-columns:1fr}#shops,.embedded #shops{max-height:148px;display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr))}#grid{max-height:65vh}#cards{grid-template-columns:1fr 1fr}section{min-width:0;padding:10px}section b{font-size:18px;overflow-wrap:anywhere}td:first-child span{max-width:155px}main{padding:13px}}
</style><main><header><div><a href="/" target="_blank" rel="noopener">同舟供应链中台</a>　/　经营分析<h1>TikTok 商品核对</h1></div>
<div class="tools"><select id="site" aria-label="站点"><option value="">全部站点</option><option value="ID">印尼</option><option value="MY">马来西亚</option><option value="VN">越南</option></select>
<div id="dates" class="tools" hidden><button id="prev" aria-label="前一天">‹</button><input id="day" aria-label="日报日期" type="date"><button id="next" aria-label="后一天">›</button></div>
<select id="range" aria-label="统计时段"></select><button id="backDaily" hidden>查看店铺日报</button><button id="refresh">刷新</button><a href="/" target="_blank" rel="noopener">登录中台 ↗</a></div></header>
<div id="alert" role="status" hidden></div><div class="workspace"><aside><div class="line"><b>授权店铺</b><span id="progress"></span></div><input type="search" id="findShop" placeholder="搜索店铺或运营别名"><div id="shops"></div></aside>
<article><div id="empty">正在读取…</div><div id="detail" hidden><h2 id="store"></h2><div id="sub"></div>
<div id="cards"></div><div class="toolbar"><nav id="tabs"></nav><div class="tools"><input type="search" id="query" placeholder="搜索商品编号或名称"><label><input id="only" type="checkbox"><span id="filterText">只看有订单</span></label><b id="n"></b></div></div>
<div id="grid"><table><thead><tr id="head"></tr></thead><tbody id="body"></tbody></table></div><p id="help"></p></div></article></div>
<dialog id="dialog"><h2>填写核对意见</h2><div id="product"></div><textarea id="comment" maxlength="500" placeholder="填写发现的问题或确认结果"></textarea><div class="line"><button id="close">取消</button><button id="post">保存到中台</button></div></dialog>
</main><script nonce="${nonce}">(${boot.toString()})();</script></html>`);
}
