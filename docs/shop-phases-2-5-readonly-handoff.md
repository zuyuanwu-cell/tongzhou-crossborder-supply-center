# 店铺中心第二至第五阶段 · 生产数据只读验证交接

本次任务只交付脱敏报告。不得合入 main、发布前后端、打包推送采集器、改绑定、配对、补采、发心跳、刷新名单、启动服务或重启节点。旧发布交接不适用于本次任务。不要在生产机器上拉取此分支、安装依赖或运行项目。

## 1. 本地独立目录取代码

在本地开发机执行，使用 Node.js 24。分支包含前置采集诊断提交 93d989b。核对生产实际 SHA 和运行目录，记录与分支基线的差异，不能假定生产等于 main。

```powershell
git clone --single-branch --branch codex/shop-repair-phase5 https://github.com/zuyuanwu-cell/tongzhou-crossborder-supply-center.git tongzhou-shop-audit
cd tongzhou-shop-audit
git log --oneline 93d989b..HEAD
git diff --stat 93d989b..HEAD
node scripts/shop-readonly-audit-test.mjs
```

| 提交 | 本次验证重点 | 说明 |
| --- | --- | --- |
| 26a9d1f | Key 对照、同名分档、历史来源 | [身份档案](shop-identity-phase2.md) |
| 7e49c2c | 新店、改名、换机，平台与站点隔离 | [采集关联](shop-links-phase3.md) |
| 2d497fa | 未匹配、重复、失效、多机冲突 | [治理中心](shop-governance-phase4.md) |
| aca6555 | 可确认建议、风险拦截及撤销边界 | [智能修复](shop-repair-phase5.md) |

不要通过打开店铺中心或请求 GET 接口验证。档案、治理、质量巡检等读取路径可能写入编号、基线或运行状态。不要启动 server.js、初始化日报库或调用确认、撤销、恢复接口。

## 2. 只取已有快照

优先使用同一时间的已有备份，在授权的本地受控目录准备数据，放在 Git 仓库和云同步目录之外。只能通过已有授权只读连接读取生产文件或使用已授权副本。先核实 CACHE_DIR、文件大小、更新时间和节点范围。不得把完整缓存、凭据、订单明细或店名发给外部服务。可在源端通过只读标准输出筛出下列字段，禁止在生产写脚本、快照、临时表或日志。若不能安全读取，列出证据缺口。记录快照时区及时间差。

必需文件均为 JSON 对象，保留原字段名和 ID 类型，去掉无关字段。

| 文件 | 最少内容 |
| --- | --- |
| orders-sync.json | orders 数组，每项只需 shopName、shopCode、country、site、platform。可按这些字段去重，保留首次出现顺序 |
| miaoshou-shops.json | shops 数组，保留 shopId、platform、site、siteName、platformShopName、shopNick、connectionStatus |
| order-analysis-settings.json | shopAliases、shopAssignments 的 Key 及必要项目组、shopMiaoshouBindings、已有 shopRepairs。不要将缺失的配置伪造为空 |
| collector-center.json | nodes 对象，每节点只留 id、匿名 name、disabled、status.stores，保留店铺 storeId、storeName、site、platform、enabled、matched、shopKey、shopName。去除令牌、主机名、日志及命令 |

可选文件缺失时在 missing 报告中注明，不要初始化。shop-identities.json 用于既有档案及曾用名，shop-collector-links.json 用于成功上传证据，shop-governance.json 仅需 uploads。尚未上线这些功能时，历史证据不可用，不能由心跳冒充。新档案只在内存生成，编号不可用于跨次比对。

history-keys.json 为本地 JSON 数组。在已有、完整的一致性日报库副本上用 SQLite 只读连接执行下列查询，按列名导出。优先核实 SHOP_DAILY_REPORT_DB_PATH，默认 shop-daily-report.sqlite。检查 WAL 一致性，不要对线上库做检查点或迁移。旧库缺表仅使用存在的分支并说明缺失来源。未提供此文件可能低估历史冲突。

```sql
SELECT shop_key AS key, shop_name AS name, country, platform, '日报' AS source, MAX(metric_date) AS latest
FROM shop_daily_metrics GROUP BY shop_key, shop_name, country, platform
UNION ALL
SELECT shop_key, shop_name, country, platform, '分渠道日报', MAX(metric_date)
FROM shop_daily_channel_metrics GROUP BY shop_key, shop_name, country, platform
UNION ALL
SELECT shop_key, shop_name, '', '', '测评订单', MAX(order_date)
FROM shop_review_orders GROUP BY shop_key, shop_name
ORDER BY latest DESC, key, name
```

## 3. 离线复算

在本地仓库执行，替换最后一个参数为快照目录。无需 npm 安装。Node 权限模式只授予文件读取，工具无网络请求，仅读取指定文件并在标准输出打印汇总。禁止增加写权限。脚本测试只在本地临时目录生成模拟数据。

```powershell
node --permission --allow-fs-read=* scripts/shop-readonly-audit.mjs "D:\private\shop-snapshot"
```

- erp.existing 为有效人工或自动命中的当前订单 Key 数 / 当前订单 Key 数扣除明确不关联。失效绑定保留在分母，历史独立 Key 单列。此处依据快照重算，不能当作实际入库成功率。
- purple.existing 以启用节点的启用环境按平台、站点、紫鸟 ID 去重。分子要求各电脑均报告已匹配、指向同一当前 Key。缺少范围的行单列 missingScope，不计入分母。核实离线旧节点、缺少快照和重复上报对结果的影响。
- recommendations.coverage 分母分别为待匹配中台 Key、全部上报均未匹配且无既有辅助确认的紫鸟环境。分子为有高或中可信可确认建议的唯一来源数。clueOnly 仅有线索，不能计入可确认。不要把建议覆盖率与已有匹配率相加。
- scopeRisk 是已有匹配中平台站点不一致或缺失的数量。conflicts 为同环境多 Key。risks 数的是治理问题，可重叠。renameClues、historicalClues 是线索数。优先复核同名跨站点、历史共用 ID、旧机新机同时上传、人工排除、已失效授权和改名后旧名复用。
- 如需核实各节点本地名单，按[采集只读诊断](collector-mapping-diagnosis.md)的离线部分处理授权副本。不得触发实际卖家页面采集。缺少实时页面或稳定 ID 时不能声称换机恢复、新店识别已在线验证。

## 4. 独立核验误匹配

先固定核验样本，再比较推荐。按平台、国家、已有匹配与新建议、高中可信分层，随机抽样并单列高风险案例。优先用已确认的历史平台店铺 ID 对照、独立审核台账或可追溯的成功订单逐笔验证。不要将被测的人工绑定、同一店名或推荐结果直接当作真值。没有证据的样本保持未知。

可在快照目录放置 independent-truth.json 重跑。以下仅为格式示例，ID 均为字符串，每个来源最多一条。erp 的 expected 是妙手内部店铺 ID，purple 的 expected 是完整中台 Key。原始核验表仅在本地保留。

```json
[
  {"kind":"erp","key":"ID|shopee|example","expected":"MS-001"},
  {"kind":"purple","platform":"shopee","site":"ID","storeId":"Z-1","expected":"ID|shopee|example"}
]
```

分别报告 existingAccuracy 和 recommendations 的 high、medium、all。verified 为已判定数 / 被测数，error 为错误数 / 已判定数，unknown 为未判定数。无样本或分母为零时 percent 为 null。不要把零样本写成零误配，不要把定向抽查的比例外推全量。

## 5. 报告与停止条件

输出生产 SHA、候选 SHA、采样时间、数据缺口、两类现有匹配率、推荐覆盖率、分层核验样本量和错误率、四类风险、匿名典型案例及优先修复建议。每个比例附分子和分母。发现跨站点、覆盖人工决定、同环境多目标或高可信误配时单独标红，建议暂停该类自动化。禁止输出原始 Key、店名、凭据和个人信息。交付报告即停止，等待新的发布授权。
