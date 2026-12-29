# 店铺日报菜单与店铺身份 6.1 交接

**本轮到本地合并、只读验证、返回脱敏报告为止。** 不合入远端 main，不发布或重启，不切换 dist，不安装采集器，不触发配对、心跳、补采、上传、确认、撤销或修复。不在生产目录拉代码、启动服务或运行测试。禁止改生产数据、绑定、权限和配置。

## 一、先确认版本，再在开发机合并

交接分支 `codex/shop-observation-6-1` 继承第五阶段 `5c86408`。交接时 GitHub main 是 `03c3731`，不含第二至第五阶段。线上截图还包含独立的店铺管理、日报、TikTok 商品报表和店铺余额，不能用交接分支覆盖线上版本。

在本地开发仓库执行以下检查。只读核实生产前后端各自版本及本地未提交差异，确认真正包含最新菜单和业务变更的基线。若生产有未纳入 Git 的改动，先比对差异，不能假设远端 main 最新。

```sh
git status --short --branch
git fetch origin
git log --oneline 5c86408..origin/codex/shop-observation-6-1
git diff --stat 5c86408..origin/codex/shop-observation-6-1
```

从确认后的最新基线新建独立工作树，例如将 BASE_SHA 换成实际提交，再进入新目录。保留原工作区未提交的工作。

```sh
git worktree add -b verify/shop-daily-61 ../verify-shop-61 BASE_SHA
cd ../verify-shop-61
git merge-base --is-ancestor 5c86408 HEAD
git log --cherry-pick --right-only --oneline HEAD...origin/codex/shop-observation-6-1
```

- 已包含第五阶段或已确认等价实现时，按顺序仅挑选缺失的提交。两项均缺时执行 `git cherry-pick 7df3bb6 9a76370`。本交接文档可直接从远端分支阅读。
- 缺前置功能且没有等价实现时，先审查从共同祖先起的全部变更，包括采集保护及第二至第五阶段。确认适用后在上述本地验证分支执行 `git merge --no-ff origin/codex/shop-observation-6-1`。两种方式只选一种。部分已合入时逐项比对，不能直接覆盖文件或重复引入旧功能。
- 未找到真实基线或关键差异无法确认时，保留分歧，单独报告，不能把分支自测当作合并后验收。

## 二、冲突处理与页面验收

|提交|合并时保留的行为|本地隔离验收|
|---|---|---|
|7df3bb6|检查 src/main.tsx 和 src/Launchpad.tsx。优先保留最新版的原生日报路由、菜单顺序和权限。只有没有日报入口且有权限时才补 #performance?tab=daily。|侧栏和找功能各只有一个日报入口。分别点击日报和经营贡献、刷新、前进后退、打开旧链接。标题、选中项、主体一致，日报上方不再出现货盘经营贡献。日期、平台、项目组、店铺筛选及导出权限不变。|
|9a76370|检查 server/server.js 中治理鉴权、采集节点核验及 src/ShopCenter.tsx、src/api.ts。保留最新版的数据范围和节点校验，不改变原核验响应。|店铺中心的自动化观察只供拥有全范围经营管理和日报查看权限的内部用户查看。受限用户 GET 应为 403，管理员 POST 应为 405。重复刷新不增加样本，不落盘档案、绑定或治理记录。|

检查主菜单、工作台和搜索是否还有其他注入点。用有权限及无收入权限的测试用户分别核对，若原生路由名称不同也要去重。不得删除店铺管理、其他报表或放宽权限来消除冲突。

## 三、隔离测试与生产快照验证分开

仅在开发机独立目录使用 Node.js 24，按锁文件准备依赖，清除生产环境变量、密钥和数据路径。以下测试会在临时目录启动隔离服务或生成测试文件，严禁指向生产。按仓库要求在独立暂存目录检查前端构建和类型。

```sh
git diff --check
node scripts/shop-observation-test.mjs
node scripts/shop-readonly-audit-test.mjs
node scripts/shop-links-test.mjs
node scripts/shop-governance-test.mjs
node scripts/shop-repair-test.mjs
node scripts/shop-daily-report-test.mjs
node scripts/business-permissions-test.mjs
```

在隔离环境按[规则说明](shop-observation-6-1.md)核对 A/B/C/D。测试同小时去重、连续三次跨 24 小时、超过 48 小时、换机、改名、调组、重复妙手 ID、人工排除与失效节点。A 只模拟复用，D 不暂停采集。界面使用模拟数据，不能连生产后端。

**生产只读边界**：不得调用生产 resolve-shop。它会记录独立的 shop-observation.json。也不要打开生产店铺中心做验证，其他已有流程可能初始化档案。只使用已有一致性快照，按[前置快照规范](shop-phases-2-5-readonly-handoff.md)在本地受控目录脱敏，禁止复制令牌或上传快照。记录快照文件校验值，运行后比对。

```sh
node --permission --allow-fs-read=* scripts/shop-readonly-audit.mjs "D:\private\shop-snapshot"
```

此命令仅统计第二至第五阶段的匹配与风险基线。若需要在相同快照上统计 6.1，使用本地临时副本，在 audit 函数生成 rows、nodes、links 后调用下面的只读方法。副本放在 scripts 目录内以保持导入路径，文件顶部导入 createShopObserver，使用同样的 Node 只读参数运行，勿提交临时脚本。

```js
// 顶层
import { createShopObserver } from "../server/shop-observation.js";
// audit(dir) 内，在 const links = ... 之后
const observation = createShopObserver(join(dir, "shop-observation.json")).report({
  rows, shops, nodes, erp, links, settings, journal: raw.shopRepairs ?? {}
});
console.error(JSON.stringify({
  version: observation.version,
  byGrade: Object.fromEntries(["A","B","C","D"].map(g =>
    [g, observation.items.filter(i => i.grade === g).length])),
  daily: observation.daily
}));
```

只调用 report，不调用 capture。若无既有观察文件，只有目录线索，真实连续核验和 A 级准确率均填「暂无样本」。禁止通过重放、刷新或模拟时间补生产样本。统计单位是核验环境及治理问题，同店可多条。匹配数不代表正确数，独立真值不足时注明未核验量。

## 四、回传结果后停止

返回生产前后端版本、最新基线及本地合并 SHA、冲突选择、菜单前后对比与权限矩阵、测试结果、快照时间和缺失项、分级数量、独立复核分母及误配数、匿名风险案例、快照前后校验结果和未验证事项。不要包含真实店名、账号、令牌或原始 ID。即使全部通过也不发布。
