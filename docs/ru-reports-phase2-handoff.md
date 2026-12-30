# Ozon / WB 2.1 和 2.2 四店核对交接

> 给本地 Codex　只验证 2 家 Ozon、2 家 WB。优先回答三个问题。同一批数据重复处理会不会变多？拆包、销退、跨店和跨日会不会多算或漏算？接入前后原日报、订单分析、经营贡献及导出是否有变化？逐店提交文末脱敏回执后停止。暂不合并、不发布、不改生产数据、授权、绑定、权限和履约设置。

- 分支 `codex/ru-shop-comparison`。功能提交 [ad62e4a](https://github.com/zuyuanwu-cell/tongzhou-crossborder-supply-center/commit/ad62e4a5067b965678484fee66a5a1ea4c1c8328)，直接基于一期交接 `c31a520`，已含一期授权 `ae86eee`。无需重复合入一期。远端 `main` 核对时为 `03c3731`，与本地业务版本可能不同。
- [二期页面、采集配置及接口清单](ru-reports-phase2.md) · [一期四店身份核验](shop-authorization-phase1-handoff.md)。本次只核对卖家报表，广告、利润改口径和自动调度不在范围内。
- 云端通过 28 组模拟及隔离回归、类型检查、独立前端构建和桌面 / 移动端检查。**真实四店均未测。** 不要用模拟结果代替真实结论。

## 1. 独立取代码，先做离线回归

在开发机仓库执行，选空闲的工作树目录，使用 Node.js 24。不要在生产目录运行。命令失败时先查明原因，不覆盖本地开发分支。下面用子 shell 避免失败时退出日常终端。

```sh
(
set -e
git status --short --branch
git fetch origin refs/heads/codex/ru-shop-comparison:refs/remotes/origin/codex/ru-shop-comparison
git worktree add --detach ../verify-ru-phase2 origin/codex/ru-shop-comparison
cd ../verify-ru-phase2
git rev-parse HEAD
git merge-base --is-ancestor ad62e4a5067b965678484fee66a5a1ea4c1c8328 HEAD
git diff --stat c31a520..HEAD
git diff --exit-code ad62e4a -- server src scripts
npm ci
for suite in ru-report-client ru-order-comparison ru-report-jobs ru-reports-http \
  shop-authorizations shop-auth-probe shop-auth-file shop-auth-http \
  ozon-integration ozon-integration-db ozon-server-boot shop-identity shop-directory \
  shop-links shop-repair shop-governance shop-observation shop-safety \
  shop-daily-report shop-daily-ingest-idempotency order-analysis performance-analytics \
  collector-center collector-quality access-control business-permissions business-write-permissions analytics-p4
do
  node "scripts/$suite-test.mjs"
done
./node_modules/.bin/tsc --noEmit --pretty false
)
```

下文在 `../verify-ru-phase2` 操作。离线回归无需真实凭据。不要用真实密钥替换测试脚本的模拟数据。若功能源码有新变更，先确认检出版本并重新评估差异。

## 2. 取一次真实样本，分三层给结论

| 代号 | 优先选择的样本 | 单店必查模块 |
|---|---|---|
| OZ-A | 已有 WMS 和 Ozon 履约记录，含 FBS 拆包 | daily、fbs、fbo、returns |
| OZ-B | 另一卖家，优先 FBO、取消或跨日退货 | daily、fbs、fbo、returns |
| WB-A | 同一购物篮有多个商品订单 | daily、orders、sales |
| WB-B | 不同 sid，优先销售后退货、取消或改名店 | daily、orders、sales |

**第一层，平台原始口径。** 从已获准使用的本地凭据管理器在内存获取只读凭据。按一期方式用 `probeShopAuth` 核实身份。Ozon 同时核对后台卖家 Client-Id 和公司名，WB 核对只读标记、令牌类型、sid、平台响应和后台主体。逐店确认唯一档案及店铺 Key，身份冲突先停该店。不要用店名推断，不从生产履约配置取密钥，不在聊天、命令行参数、仓库文件或回执中写凭据。

1. 统一莫斯科时间，四店先选同一个已结束、有单的业务日，建议前天。通过后按需扩到连续 3 个完整日，同一日只取一次。WB 漏斗最早为今天往前 6 天，当前日不作为完整样本。每店记下日期、查询时刻、币种、后台筛选、各模块覆盖和异常。先固定后台同口径原始单数、件数、金额、销售及退货记录数，不能只用中台处理后的数据自证。
2. 推荐直接在独立本地进程导入 [fetchRuReport](../server/ru-report-client.js) 和 [probeShopAuth](../server/shop-auth-probe.js)。不启动生产服务，不读生产环境文件。每次按单店、单模块、单日传入 `platform, module, dateFrom, dateTo` 以及一期核验过的 Ozon `clientId, apiKey` 或 WB `token`。只在明确币种时传 `currency`，首次 `traffic: false`。不传广告凭据。不调用原 Ozon 订单同步、发货、WMS 推单或重试接口。
3. 直接调用适配器须传入 `beforeRequest` 做每一页的限频，默认回调不等待。按卖家和模块串行，遵守平台实际额度与 [本地限频](../server/ru-report-jobs.js) 较严者。Ozon 日报最少间隔 61 秒且每天最多 50 次，其他模块至少 1 秒。WB 基础令牌日报、订单、销退分别间隔 30、180、120 分钟，其他受支持令牌分别至少 21、61、61 秒。基础令牌单日漏斗满 1,000 个商品需继续分页时，按试点限制标记受限，不提交部分数据。401、403、429、字段冲突或分页不全时记录模块及错误类别，停止该模块，勿换号绕过限制或打印原报文。
4. 保留本次成功返回的标准化结果在本地内存，记录 `warning`。每个店日共 4 或 3 个模块，四家共 14 个模块结果。缺权、旧值、无记录、字段缺失和平台确认的 0 要分别记录。订单与退货的不同业务日可单独取样，原单在窗口外且无法取得时列为未覆盖。

**第二层，相同输入重放。** 使用下节方法锁定同一份结果做三轮。首轮、相同区间第二轮、重叠区间第三轮。无需为了测试重复请求平台。每轮对比全部业务字段和明细集合，同时与平台独立基准核对，避免一个稳定的错误结果被误判为成功。

**第三层，正式统计隔离。** 用已获准的冻结副本按第 4 节核对。如果仅能取平台数据，第 1、2 层仍可做，第 3 层标「未测，缺隔离副本」。不得直接接生产库运行测试。

## 3. 真实样本离线重放

下面的 Node.js 模块片段可供本地 Codex 在独立验证进程内复用。每店调用一次，`batches` 中每项为 `{module, date, result}`，其中 `result` 是上一节同日单模块的完整返回值。只接收同一已核验主体的样本，按日连续提供。任一模块失败不要伪造空结果。仅使用内存 SQLite，返回汇总，不打印底层标识、响应和异常对象。

```js
import { createRuReportStore, dateSpan } from "./server/ru-report-store.js";
import { modules, checkPeriod, businessDate, shift } from "./server/ru-report-jobs.js";
import { compareRuOrders } from "./server/ru-order-comparison.js";

function replay(alias, platform, from, to, batches) {
  const requireMatch = (ok, message) => { if (!ok) throw Error(message); };
  requireMatch(["OZ-A", "OZ-B", "WB-A", "WB-B"].includes(alias) &&
    platform === (alias.startsWith("OZ") ? "ozon" : "wb"), "复核样本代号");
  checkPeriod(from, to, shift(businessDate(Date.now()), -1), 7);
  const days = dateSpan(from, to);
  const parts = modules(platform);
  requireMatch(batches.length === days.length * parts.length, "模块数不符");
  const store = createRuReportStore(":memory:");
  let first, counts;
  try {
    for (const round of [1, 2, 3]) {
      for (const date of (round === 3 ? days.slice(-1) : days)) {
        for (const module of parts) {
          const matches = batches.filter(b => b.date === date && b.module === module);
          requireMatch(matches.length === 1 && matches[0].result, "店日模块重复或缺失");
          const task = { scope: alias, actor: "offline", version: 1, dateFrom: date, dateTo: date, module };
          const now = new Date().toISOString();
          requireMatch(store.enqueue([task], now) === 1, "任务未入队");
          store.commit(store.ready(Date.now()), matches[0].result, now);
        }
      }
      const daily = store.read(alias, from, to, true).sort((a,b) => a.date.localeCompare(b.date));
      const detail = store.read(alias, from, to, false);
      const orders = detail.filter(r => r.items), events = detail.filter(r => r.kind);
      const ids = orders.map(o => platform === "ozon" ? o.postingNo : o.orderId);
      requireMatch(ids.every(Boolean) && new Set(ids).size === ids.length, "包裹或商品订单重复");
      requireMatch(new Set(events.map(e => e.id)).size === events.length, "销退标识重复");
      const comparison = compareRuOrders({ platform, shopKey: alias, orders, events, dateFrom: from, dateTo: to });
      const { summary: s, orphanEvents } = comparison;
      const snapshot = JSON.stringify([daily, detail, comparison]);
      if (round === 1) first = snapshot;
      else requireMatch(snapshot === first, "相同输入重放后内容变化");
      counts = { alias, days: days.length, dailyRows: daily.length, orders: s.total,
        units: s.units, postings: s.postings, baskets: s.baskets,
        sales: events.filter(e => e.kind === "sale").length, returns: s.returns,
        unresolved: orphanEvents.length, unchanged: round === 3 };
    }
    return counts;
  } finally { store.close(); }
}
```

按 `replay("OZ-A", "ozon", from, to, batches)` 调用。第三轮只重放最后一天，单日时等效于再跑一次。若只有单日样本，跨日场景仍需标未测。读数不含 WMS 和妙手匹配结论。即使 `unchanged` 为真，也只表示同一输入在核对库中没有累加。若 `dailyRows < days`、有孤立事件、关键金额缺失或只有零单，核对覆盖范围后再做结论。

## 4. 核查正式统计、跨店和跨期

### 固定前后基准

1. 如有获准的脱敏业务快照，在隔离本地实例冻结 WMS、妙手、汇率、成本、日期和店铺映射。使用一次性缓存副本及测试身份。参考 [隔离服务](../scripts/isolated-permission-server.mjs) 和 [模拟 HTTP 验收](../scripts/ru-reports-http-test.mjs) 的 `original()`、`unchanged` 检查。使用独立网络或防火墙限制仅本机访问。不要从生产复制环境文件、登录凭据、加密主密钥、数据库连接或履约任务。
2. 使用空白环境配置 `SKIP_ENV_FILE=true`、`BACKGROUND_JOBS_ENABLED=false`、`SYNC_SCHEDULER_ENABLED=false`、`AUTO_SYNC_INTERVAL_MS=0`、`PERFORMANCE_FX_AUTO_SYNC=false`、`OZON_AUTO_SHIP_ENABLED=false` 和独立 `CACHE_DIR`。不设置 `RU_REPORT_AUTO_USER_ID`。关闭后台仍可手动补采。不要让测试服务拥有真实平台密钥和外部写入通道。
3. 优先在测试进程中用隔离的测试授权和档案，按样本代号各自映射到唯一测试店铺。将前一步的标准化样本通过 `createRuReportStore` 写入**测试专用**核对库，使用测试授权服务 `reportLinks()` 返回的对应 `scope`，不能把示例代号直接用作真实授权范围。使用同一批一致脱敏的订单、包裹、SKU 和单号以保留关联。只写测试库，不改原始快照。若使用本地接口做回放，隔绝外网并模拟平台，禁止手工向真实中台发起补采。
4. 先等本地基础数据加载稳定，再用同一个具名测试用户、日期、筛选、币种和数据版本，记录 **T0 未导入、T1 首次导入、T2 原样重放、T3 重叠日期回放** 四个时点。每次只操作一家店，检查其余三店核对数据和所有正式合计完全不变。若原始数据版本变动，重建可比基准后再判断。

| 检查对象 | 四个时点应相等的内容 |
|---|---|
| `GET /api/shop-daily-report` | `totals`、`incompleteTotals` 和逐店逐日来源、订单数、金额 |
| `GET /api/order-analysis`，`scope=russia` | `counts`、`byShop` 和底层出库行、订单去重数、件数 |
| `GET /api/performance-analytics` | `totals` 中销售额、收入覆盖、成本及利润等已有指标 |
| 原有导出、履约和主数据 | 同筛选下导出业务行、唯一键集合、每币种金额及件数。忽略生成时间和行序。核对原 Ozon 推单队列、库存、原日报、授权、档案和绑定均无业务变化 |

金额按同币种最小货币单位核对，不用浮点容差抵消差异，不合计不同币种。先逐店逐日逐键比，再比区间总计，避免两家店一增一减互相抵消。没有真实导出或明细权限时明确未测。

### 逐项排查重复和漏计

- **日报**　`GET /api/ru-reports?view=daily` 和订单查询均传 `shopKey, dateFrom, dateTo`。逐日核对 `official` 与后台同口径数值、`current` 与原日报。平台下单额 240 RUB、原日报 205 RUB 时两列独立，原值不能变成 445 RUB。下单额、实付和出库收入不直接相减。WB 漏斗取消与退货合计不再加一次销退明细。
- **订单**　`view=orders`，清空关键词、`match=all`。检查 `ordersComplete`、`returnsComplete`、`warnings` 和当日覆盖。按 `page` 与 `eventPage` 分别翻完，每页最多 30 行，不要把每页重复返回的摘要相加。全部订单行数应等于 `total = summary.total = matched + review + exempt`。筛选后 `total` 仅指筛选结果。退货各页行数之和应为 `eventCount = summary.returns`。
- **Ozon**　同店先按平台订单 ID 归单，缺失时核实唯一订单号。跨 FBS、FBO 检查包裹号并集，同包裹跨模块重复应为 0。父包拆成两个子包共三件，应为 1 单、2 包、3 件，父包不重复计件。按整组最早日期核对跨日包裹。取消和平台仓订单仍可在总数中，不能都当自仓出库。检查同一 WMS 行没有被重复使用。
- **WB**　同店两个不同 `srid` 同属一个 `gNumber` 应为 2 个商品订单、1 个购物篮。按周期去重非空篮号，不加总每日篮数。销售和退货按 `saleID` 分开核查。相同 `srid` 出现一笔销售和一笔退货，商品订单数不变。核查销售事件用 `sales` 样本，期间退货列表只显示退货。
- **跨期销退**　D1 原单、D2 部分退货、D3 妙手确认退款。原单只计一次，D2 按事件 ID 计一条退货，退货件数单独核对。D1 原单详情再次展示该事件时不可再加。D3 仅追溯唯一、同币种、已完成的正额退款。退货无已确认退款时不推算退款。无原单、冲突或重复退款需列异常。
- **隔离**　抽查相同 SKU、同号不同店、改名、同单多个 WMS 行和无唯一妙手绑定的情形。按档案及卖家隔离，不能按店名或 SKU 跨店串联。仅有本店权限者不能查询他店，缺收入或订单权限时不得读对应明细。无真实案例时仅在模拟数据中补测，回执分列。

## 5. 脱敏回执与停止条件

只在本地返回验证时间、检出 SHA、四店日期、币种、各层结果和以下两表。每个代号一行，跨日有差异则按日增行。身份、完整单号、SKU、原报文、密钥、真实店名和截图不上传。金额如涉及敏感信息可只报差额和一致性。

| 店铺 | 日期 / 币种 | 成功模块 / 应测 | 平台与核对页下单额、件数差 | 订单 / 包裹或篮 / 件数 | 销售事件 / 退货事件 / 孤立事件 | 重放新增或改变行数 |
|---|---|---|---|---|---|---|
| OZ-A | — | 未测 / 4 | — | — | — | — |
| OZ-B | — | 未测 / 4 | — | — | — | — |
| WB-A | — | 未测 / 3 | — | — | — | — |
| WB-B | — | 未测 / 3 | — | — | — | — |

| 店铺 | 跨模块或跨店重复 | T1、T2、T3 对 T0 原日报 / 订单 / 贡献差 | 导出与履约变化 | 已覆盖场景、缺口 | 结论 |
|---|---|---|---|---|---|
| OZ-A | — | — | — | — | 未测 |
| OZ-B | — | — | — | — | 未测 |
| WB-A | — | — | — | — | 未测 |
| WB-B | — | — | — | — | 未测 |

**通过**　样本有实际业务、各模块完整、同口径差异均已解释并核实、同一输入重放差异为零、无重复及串店，正式合计和履约等变化均为零。只报告本次覆盖范围内的结论。

**待复核或未测**　缺数据、没有对应场景、平台修订无法还原、无权限、受限流或缺冻结副本。分别注明原因和下一步，不要将空值写为零。

**停止并报告**　出现跨店泄露、重复累计、无解释的漏计、正式数据改变、意外履约或敏感信息外泄，停止相关验证并给出脱敏复现步骤和影响范围。禁止自行修数、删单、改绑定、换钥或上线。四店全通过也不触发发布。
