# 采集中心（同舟智数采集节点管理）

中台「工具与设置 → 采集中心」管理部署在各台电脑 / 云电脑上的同舟智数采集节点。

Shopee 多电脑采集请看[店铺交接与防重复采集](./collector-shopee-handover.md)。需要两端同舟智数均升级到 0.6.59 或更高版本。

## 节点接入
1. 在云电脑上解压运行同舟智数，紫鸟客户端保持登录。
2. 在同舟智数「总览」用中台账号登录一次（需要「经营贡献分析 + 经营销售金额」权限）。
3. 程序自动注册为采集节点（`POST /api/collector/nodes/pair`），拿到节点专属令牌（`tzcn_…`，服务器只存 SHA-256），1 分钟内出现在采集中心。

## 节点 ↔ 中台
| 接口 | 用途 |
|---|---|
| `POST /api/collector/agent/heartbeat` | 每 60 秒：上报版本、紫鸟状态、店铺、是否在采集；返回采集计划与待执行命令 |
| `POST /api/collector/agent/runs` | 采集开始 / 结束时上报运行记录（店铺结果、提醒、写入中台结果） |
| `POST /api/collector/agent/logs` | 每 15 秒批量回传日志（每节点保留最近 3000 行） |
| `POST /api/collector/agent/commands/:id/ack` | 回报命令执行结果 |
| `POST /api/shop-daily-report/ingest` | 节点令牌同样可写入店铺日报 |

节点主动连接中台，云电脑不需要开放端口。中台不可达时节点按本地缓存计划继续采集，恢复后补报运行记录。

## 中台页面接口（登录用户，需要经营贡献分析 + 经营销售金额权限）
- `GET /api/collector/nodes`：节点列表（3 分钟内有心跳视为在线）
- `GET/PATCH/DELETE /api/collector/nodes/:id`：详情、改名 / 停用 / 修改计划（`schedule: { enabled, times[], lookbackDays }`）、删除
- `POST /api/collector/nodes/:id/commands`：`{ type: "collect", dates? }` 立即采集或补采（命令 24 小时内有效）
- `POST /api/collector/nodes/:id/runs/:runId/retry`：重试该次失败 / 部分失败的店铺，日期沿用该次运行
- `GET /api/collector/nodes/:id/runs`、`GET /api/collector/nodes/:id/logs?after=`

## 计划规则
- 节点首次心跳时用节点本地的定时设置初始化中台计划，之后以中台为准；节点上显示「由中台采集中心管理」。
- 采集时间按节点电脑的本地时间；采集日期按各店铺站点时区取最近 N 天。
- 停用节点会立即使其令牌失效；重新启用后需要在节点上重新登录中台。

数据保存在 `.cache/collector-center.json`（运行时数据，不进 Git，不随发布重置）。

## 数据质量（无人值守）

目标：店铺日报的采集数据不再需要人工逐个对 Shopee 后台。2026-11-11 在真实店铺（QLEV，印尼）上逐项核对后确定口径：

| 日报字段 | Shopee 来源 | 2026-11-11 核对结论 |
|---|---|---|
| 支付金额 / 订单数 | 商业分析 · 关键指标，**Paid Order（已付款）** | 与页面一致。后台默认显示 Placed/Confirmed Order，口径不同，人工对比时要切到 Paid Order |
| 访客数 | 关键指标「Visitors」= `hybrid_uv` | **修正**：之前误用 `shop_uv`（只是店铺页访客，424 vs 页面 3,003） |
| 加购 | 商品概览 Add to Cart 人数 `atc_uv` | 一致 |
| 曝光 | 流量来源 · 商品卡曝光 | 一致；前一天的曝光要到当地中午后才生成 |
| 站内广告费 | Shopee 广告：商品广告 + **Shop+ 广告 + 直播广告** | 商品广告一致；Shop+ / 直播之前漏采，已补上 |

### 采集端（同舟智数 0.4.0）
- 每行数据带「采集证据」：接口原始返回摘要（去掉逐小时曲线）、模板版本、缺失字段、Shopee 未出数字段。
- **页面核对**：每个店铺采完后打开商业分析首页，切到「昨天 + 已付款订单」，读页面上显示的支付金额、订单数、访客数，与采集值比对（读的是页面文字，和接口取数互相独立）；然后截图留证、把订单口径切回原来的选项。核对失败不影响采集。
- 截图压缩为 JPEG 后上传 `POST /api/collector/agent/evidence/screenshot`。

### 中台
- 证据随 `POST /api/shop-daily-report/ingest` 一起上传，按最终写入的店铺归档到 `.cache/collector-quality/`（摘要 `quality.json`，明细与截图按日期分目录，保留 45 天）。
- 每 20 分钟巡检一次（节点写入后 3 分钟也会巡检）：判定每个店铺最近 7 天每天的状态——已核验 / 已采集 / 需留意 / 旧口径 / 等出数 / 缺字段 / 有误 / 缺失。检查项：缺失、缺字段、页面核对不一致、逻辑矛盾（有订单无金额等）、与妙手订单数差异（仅提示）、与近 14 天同口径中位数相比的异常波动。
- **自动补采**：缺失、缺字段、有误、等出数、旧口径、异常波动 → 给负责该店铺的节点下发补采命令（同一节点合并为一条）。限制：每个店铺每天最多 3 次（等出数 4 次、旧口径和异常波动 1 次），间隔 90 分钟（等出数 120 分钟）；北京时间 10 点前不补采最近一天；节点正在采集时等它写完。
- **需要人工处理**：紫鸟账号未绑定设备、Shopee 掉登录 / 安全验证、节点离线、补采次数用完仍未解决、多个店铺同时与页面不一致（Shopee 改版）、没有节点负责的店铺。每项写明怎么处理。
- 这些事项同时作为 Hermes 异常巡检的「店铺数据质量」来源，进入 Hermes 异常工作台和异常日报。
- 历史数据：最近 31 天里旧口径（访客 = 店铺页访客）的数据会自动按新口径补采一次。

接口（登录用户，店铺日报权限；修改需编辑权限）：
- `GET /api/collector/quality[?refresh=1]`：状态矩阵、统计、需要人工处理、最近自动处理
- `POST /api/collector/quality/run`：立即检查并补采
- `PATCH /api/collector/quality/settings`：`{ autoBackfill, pageCheck, screenshot }`（页面核对与截图开关随心跳下发给节点）
- `GET /api/collector/quality/evidence?shopKey&date`、`GET /api/collector/quality/screenshot?shopKey&date`
- `POST /api/collector/quality/recollect`：`{ shopKey, dates[] }` 手动补采

## 妙手排单定时（同舟智数 0.5.0）

目标：每天按中台设置的时间，自动开启 / 关闭妙手「订单 → 订单规则 → 自动标记」里的排单规则（当前：OZON 排单 11:00–23:00，WB 排单 11:00–24:00，北京时间）。

妙手开放平台没有标记规则接口，所以由一台同舟智数节点在已登录的妙手网页会话里调用妙手页面自己的接口（2026-11-12 在真实账号上记录并验证）：

| 用途 | 妙手接口（`erp.91miaoshou.com`，登录 Cookie 鉴权） |
|---|---|
| 读规则与状态 | `GET /api/order/package_marking_rule/searchOpOrderPackageMarkingRuleList` |
| 开 / 关 | `POST /api/order/package_marking_rule/setOpOrderPackageMarkingRuleIsEnabled`，表单 `opOrderPackageMarkingRuleId`、`isEnabled=1|0` |

这是妙手的内部接口，没有官方保证；妙手改版后可能需要重新适配（节点会报「规则列表的格式变了」）。

### 使用
1. 在一台常开的电脑上打开同舟智数「妙手排单」，点「登录妙手」，在弹出的妙手窗口里登录后关掉窗口。妙手密码只输入在妙手自己的页面里，同舟智数不读取、不保存。
2. 1 分钟内，中台「采集中心 → 妙手排单」会列出妙手里的标记规则。选择执行节点，勾选要托管的规则，填开启 / 关闭时间，保存。
3. 之后节点每 2 分钟比对一次；到点的规则会在 1 分钟内执行。

### 规则
- 时间按北京时间。关闭时间可填 `24:00`；关闭时间早于开启时间表示跨零点。
- 节点按「应有状态」对齐：先读妙手里的实际状态，不一致才开 / 关，操作后重新读一次确认。节点离线或妙手掉登录恢复后会自动补上。
- 只操作中台托管的规则，其他规则不碰。托管期间在妙手里手动改状态会被下一次比对改回来，要临时改请用中台的「开 / 关」。
- 中台「开 / 关」是手动干预：保持到下一个计划时间点，之后回到时间表；「恢复」立即回到时间表。
- 时间表缓存在节点本地，中台连不上时照常执行。
- 妙手的规则在订单同步进妙手（待处理 / 待审核）时打标，按同步时间而不是买家下单时间；关闭期间进来的订单不会补标。

### 需要人工处理（同时进入 Hermes 异常工作台）
没有指定执行节点、执行节点离线、妙手登录失效、托管的规则在妙手里被删、状态超过 10 分钟仍与时间表不一致。

### 接口
- 节点心跳 `POST /api/collector/agent/heartbeat`：请求带 `miaoshou: { session, rules, rulesAt, events }`，返回 `miaoshou: { assigned, checkSeconds, rules: [{ ruleId, name, onTime, offTime, override }] }`。
- `GET /api/collector/miaoshou-rules`：配置、妙手实际状态、最近开关记录、人工待办、可选节点。
- `PATCH /api/collector/miaoshou-rules`：`{ nodeId, rules: [{ ruleId, managed, onTime, offTime }] }`（需编辑权限）。
- `POST /api/collector/miaoshou-rules/:ruleId/override`：`{ state: "on" | "off" | "auto" }`（需编辑权限）。

数据保存在 `.cache/miaoshou-rule-schedule.json`（运行时数据，不进 Git）。测试：`npm run test:miaoshou-rule-schedule`，桌面端 `npm test`。

## 同舟智数自动更新（0.5.1 起）

目标：发新版本后不用再逐台登录云电脑安装。只更新程序代码（约 200 KB），不动 Electron 运行环境。

### 流程
1. **发版**（打包电脑上，Codex 执行）：`cd desktop/tongzhou-zhishu && npm run release:update -- --publish --notes "更新说明"`。脚本把 `main.js / preload.js / package.json / core / ui / build` 打成更新包，用本机私钥签名，上传到中台。
2. **试跑**：新版本默认只推给中台「采集中心 → 版本更新」里勾选的试跑节点；没有勾选试跑节点时先暂停，等人来选。
3. **推全部**：试跑节点更新成功并在线稳定运行 30 分钟后，自动推给其余节点；也可以手动点「推送全部」或「暂停」。
4. **节点侧**：心跳拿到目标版本 → 下载 → 校验哈希和签名 → 解包到数据目录 `updates/v<版本>/` → 等采集结束 → 重启生效。
5. **确认与回退**：新版本启动后第一次成功心跳即确认。连续 2 次启动都没确认（连不上中台）或一加载就报错，自动回退到上一个版本，并记入 `updates/failed.json`，同一个包不再重试；中台显示「更新失败，已回退」并进入人工待办和 Hermes。

### 安全
- 更新包必须带 Ed25519 签名。私钥只在打包电脑上（默认 `~/.tongzhou-zhishu/update-private-key.pem`，`npm run update:keygen` 生成），**不进 Git、不放服务器**；公钥在 `desktop/tongzhou-zhishu/core/update-key.json`，随安装包和中台发布。
- 服务器接收时校验一次签名，节点下载后再校验一次。服务器没有私钥，即使被人控制也推不了未签名的程序。
- 上传接口另需发版令牌：服务器环境变量 `COLLECTOR_RELEASE_TOKEN`（≥ 24 位），发版脚本用同名环境变量。令牌只决定谁能上传，不能替代签名。
- 更新包只允许写 `main.js / preload.js / package.json / core/ ui/ build/`，路径越界直接拒绝；节点只升级不降级。
- 私钥丢失：已安装的节点无法再自动更新，需要重新生成密钥、发布，并手动安装一次完整包。

### 限制
- 第一次仍需手动安装带自动更新的完整包（0.5.1 或以上）。0.5.0 及更早的节点在页面上显示「需手动安装」。
- Electron 主版本升级（`package.json` 里 `devDependencies.electron` 的主版本变化）不能自动更新，节点会提示手动安装完整包。
- `bootstrap.js` 和它用到的 `core/boot-select.js` 的启动逻辑属于外壳，只有重装完整包才会变，改动要格外谨慎。

### 接口
- `POST /api/collector/releases`（请求头 `X-Release-Token`）：`{ manifest: { version, electron, sha256, size, signature, notes }, bundle: <base64> }`。
- 心跳返回 `update: { version, electron, sha256, size, signature } | null`；节点上报 `update: { current, shell, source, enabled, state, target, lastError, lastFailure }`。
- `GET /api/collector/agent/releases/:version/bundle`（节点令牌）：下载更新包。
- `GET /api/collector/releases`、`PATCH /api/collector/releases/rollout`：`{ version?, mode?: "paused" | "canary" | "all", canaryNodeIds?, autoPromoteMinutes? }`（需编辑权限）。

数据保存在 `.cache/collector-releases/`（保留最近 5 个版本的更新包）。测试：`npm run test:collector-releases`，桌面端 `npm test`（含 `test/updater.test.js`）。
2026-11-12 在 Linux 上用真实 Electron 进程做过端到端验证：0.5.1 → 0.5.2 下载、校验、重启、确认；以及故意损坏的更新包启动报错后自动回退并上报。
