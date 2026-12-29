# 同舟采集中心 · 生产只读排查交接

**本轮只提交诊断报告。禁止发布、修复或改变运行状态。** 本分支 codex/collector-mapping-audit 基于 03c3731，包含待评估的桌面端、服务端改造和离线工具。旧工作区未推送的 b34451c 不在当前仓库中，已依据原改动记录恢复并重新测试。不要按旧哈希部署。以前的发布交接不适用于本轮。

## 1. 本地 Codex 准备

仅在本地开发电脑的独立目录获取代码，保留原有工作区。以下命令以 PowerShell 为例，使用现有 Node.js 24 运行。离线诊断不需要安装 Electron、npm 依赖或启动应用。

```powershell
git clone --single-branch --branch codex/collector-mapping-audit https://github.com/zuyuanwu-cell/tongzhou-crossborder-supply-center.git tongzhou-audit
Set-Location tongzhou-audit
git rev-parse HEAD
git diff --stat 03c3731 HEAD
```

生产服务器和采集节点仅允许通过已有授权连接读取已有文件和状态。不要在这些机器上拉取代码、复制工具、创建文件、修改绑定、刷新名单、发心跳、下发指令、运行采集或测试、变更计划、升级客户端、签名打包、重启服务或切换 dist。不要在报告、终端输出或仓库中暴露原始配置、店名、订单、账号、日志正文、令牌或密钥。证据不足时列出缺口，不要通过触发任务获取数据。

## 2. 核对生产服务器

1. 核对 tongzhou-supply-api 的实际运行目录和代码版本。默认目录为 /www/wwwroot/gyl.tongzhoukuajing.com。只读执行 git rev-parse HEAD，核对实际 server/collector-quality.js 和 server/server.js 中的告警文案及规则。只读取必要的路径和版本，不输出进程环境或 .env。截图标题与 03c3731 主线不完全一致，先查是否有本地补丁或不同版本。
2. 使用已核实的 CACHE_DIR，默认是应用目录下的 .cache。只读读取 collector-center.json 和 collector-quality/quality.json。前者含敏感信息，禁止直接打印或整体下载。下例在服务器 Bash 中仅从标准输入运行内存统计，先确认路径和文件大小适合读取。若生产结构不同，按真实字段调整读取逻辑，缺失字段记为未知。
3. **避免请求 GET /api/collector/quality**。缓存过期时也会重新巡检并保存 lastCycle。不要打开会触发该请求的页面，不请求刷新、名单或采集 API，不调用服务的初始化函数。只使用已有快照，优先复用已生成的告警导出。

```bash
node - "$CACHE_DIR" <<'NODE'
const fs = require("node:fs"), path = require("node:path");
const dir = process.argv[2];
if (!dir) throw Error("请指定已核实的缓存目录");
function read(name) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")); }
  catch { throw Error("快照缺失或格式异常，请核对 " + name); }
}
const center = read("collector-center.json");
const quality = read("collector-quality/quality.json");
if (!center.nodes) throw Error("请确认生产结构");
console.log({ sampledAt: new Date().toISOString(), cycleAt: quality.lastCycle?.at, manual: quality.lastCycle?.manual });
Object.values(center.nodes).forEach((node, i) => {
  const stores = node.status?.stores;
  const active = Array.isArray(stores) ? stores.filter(s => s.enabled === true) : undefined;
  const missing = active?.filter(s => !s.shopKey);
  console.log({
    node: i + 1, version: node.version, disabled: node.disabled, seen: node.lastSeenAt,
    enabled: active?.length, noKey: missing?.length,
    hasOldEvidence: missing?.filter(s => quality.storeKeys?.[node.id + "|" + s.storeId]?.shopKey).length,
    mappingMessages: active?.filter(s => /STORE_MAPPING_REQUIRED|唯一.{0,6}映射|唯一对应到妙手店铺|店铺映射不存在/i.test(s.lastMessage || "")).length
  });
});
NODE
```

noKey 是缺少当前上报键的条目数，不能直接当成缺少映射的告警数。历史证据只能说明曾经有关联。lastCycle.manual 是最近一次巡检的总数，可能含其他故障。核对心跳、巡检、名单快照时间和账号停用状态。若存在多台电脑重复负责一家店，先按节点和紫鸟 storeId 对照，再按已确认的中台 shopKey 去重。没有唯一键的条目单独列出。

## 3. 核对采集电脑

通过已有授权只读定位同舟智数实际版本和数据目录。优先检查 TZZS_DATA_DIR，其次 Electron userData，Windows 常见目录为 %APPDATA%\同舟智数。不要启动或升级应用。检查现有 config.json 中 storeCache、stores、zhongtaiShops 和 history.json 最近上传结果。核对最新一次是否只采了少数店，是否存在跨站点人工目标。心跳只报告第一个目标，不能替代逐目标检查。

在开发电脑上对现有授权只读路径或受控脱敏副本执行。若需制作副本，只在开发机受控目录保留必要字段，不将完整 config.json 传出节点。保留 storeCache 中的 storeId、storeName、platformName，stores 对应的 enabled、targets、identity，以及 zhongtaiShops。不得传出 zhongtai 登录配置。保持同一名称和标识在不同快照的一致性。无法安全取得数据时只报告能核实的部分。

```powershell
node scripts/collector-mapping-audit.mjs "D:\受控快照\节点01"
node scripts/collector-mapping-audit.mjs "D:\受控快照\节点01" "D:\受控快照\shops.json"
```

第一遍只使用目录内 config.json 的缓存。第二遍可选，使用同环境已有名单快照，格式为 shops 数组或包含 shops 的对象，字段与 ingest/shops 一致，包括 shopKey、shopName、rawName、alias、miaoshouShopName、miaoshouAlias、countryCode 和 platform。没有可比名单时不估算可恢复数。工具只输出聚合计数，不发网络请求。它模拟候选版本规则，不能代表线上已恢复或成功写入。

| 结果 | 解释 |
| --- | --- |
| recoverable | 当前自动目标为空，对照名单存在唯一精确候选，仍需现场验证 |
| ambiguous / identity_conflict | 重名或页面身份与候选无法互相印证 |
| scope_missing / scope_conflict / other_scope | 站点或平台缺失、冲突或只在其他范围命中 |
| empty_directory / no_match | 名单为空或无精确命中。核对订单建档、改名、妙手关联及别名 |
| existing_review | 已有匹配不能在对照名单中精确印证，可能依赖旧包含匹配 |
| exact / manual / disabled | 精确匹配、人工目标或停用。存在人工目标不代表配置正确 |
| unrecognized | 未识别平台的缓存项，不计入 recognized |

## 4. 根因假设与本分支改造

- 中台由订单建档，再关联妙手店名和别名。新店尚无订单、名称不一致、跨站点同名都可能导致空映射。不要把妙手内部 ID 当作平台店铺 ID。
- 旧采集器启动、配对或手动读取时更新名单，长期运行可能过期。候选版本在空闲节点成功心跳后按需读取名单，每节点最多每 20 分钟一次，补充名单仅在内存保留一小时。新增恢复要求同平台、同站点、唯一精确匹配，并核对可用的页面身份。保留人工目标，旧版的一部分模糊匹配仍存在。
- 旧版只看最新一批任务，少量补采可能使其他店状态消失。改造按店取最近上传模式的采集结果。服务端对明确映射失败且只有历史证据的店铺，暂缓自动补采。采集状态与最终入库状态需分别核实。
- 分开统计登录失效、安全验证、紫鸟设备授权、节点离线、平台尚未出数、模板缺字段和补采耗尽。不要把重试次数当作根因。

## 5. 只读报告格式与停止点

请返回生产 SHA、桌面版本、采样时间、实际告警来源、各节点覆盖情况、启用数、缺键数、仅有历史证据数、唯一候选数、冲突数、缺档数和无法判断数。按匿名节点汇总，标出各项分母及重叠关系。区分已证实原因、推测与待补证据，列出后续建议。**交付报告即停止，不合并、不推送修复、不发布、不自动改绑或补采。**
