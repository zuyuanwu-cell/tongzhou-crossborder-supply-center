# 6.2.1 与 6.2.2 本地合并、只读验证和模拟演练交接

**本轮只交付本地合并结果和脱敏报告。验证通过也不发布、不推送合并结果、不改生产或采集节点。**

交接分支 `codex/shop-safety-6-2`，功能提交 `f687f20`，父提交为 6.1 交接版 `c8ee80e`。推送前 GitHub main 为 `03c3731`，不能据此推断线上版本。详见[安全控制中心使用说明](shop-safety-6-2.md)。

## 1. 在开发机选择合并基线

先确认最新业务分支、本地未提交改动和生产前后端各自实际版本。只读比对差异，尤其是线上独立日报入口、店铺管理、报表、权限和采集逻辑。不要在生产目录拉取代码、构建、启动或重启服务。保留原工作区。

```sh
git status --short --branch
git fetch origin
git log --oneline c8ee80e..origin/codex/shop-safety-6-2
git diff --stat c8ee80e..origin/codex/shop-safety-6-2
git worktree add -b verify/shop-safety-62 ../verify-shop-safety-62 BASE_SHA
cd ../verify-shop-safety-62
git merge-base --is-ancestor c8ee80e HEAD
git log --cherry-pick --right-only --oneline HEAD...origin/codex/shop-safety-6-2
```

把 BASE_SHA 换成确认过的最新基线。若最新功能只存在于未提交改动中，先单独比对保存，不得丢弃或误判为已验证。

- 已含 6.1 或经核对已有等价实现，且缺少本次改造时，仅执行 `git cherry-pick f687f20`。该提交同时包含两个阶段及使用说明。
- 缺前置功能时，按[6.1 交接文档](shop-daily-phase6-1-readonly-handoff.md)核对第二至第五阶段和 6.1 的依赖。确认需要整个分支后，可在本地验证分支执行 `git merge --no-ff origin/codex/shop-safety-6-2`。不要再重复挑选提交。
- 部分已合入时逐文件核对。保留 server/server.js 原有鉴权、数据范围和采集响应，保留 shop-observation.js 观察接口及内部检查回调。前端在店铺中心内接入，不能重复注册菜单。无法确认基线时单列未验证差异。

## 2. 生产数据只读验证

生产侧只读核实版本及已有一致性快照。禁止调用生产 resolve-shop、发心跳、配对、补采、上传或访问生产模拟接口。不要在生产打开店铺中心做测试，已有流程可能初始化档案。禁止修改任何绑定、权限、日报、配置或线上缓存。

按[快照字段与脱敏规范](shop-phases-2-5-readonly-handoff.md)在开发机准备独立只读目录，记录文件清单和前后校验值。不得携带令牌或将快照提交到 Git。用 Node.js 24 执行以下命令，替换为本机快照目录。

```sh
node --permission --allow-fs-read=* scripts/shop-readonly-audit.mjs "D:\private\shop-snapshot"
```

该脚本只统计第二至第五阶段基线。按 6.1 交接文档的离线 report 示例核对 A/B/C/D 分布。没有真实观察样本时写明「暂无样本」，不可重放请求、伪造在线状态或把 A 级数量当作可执行数。无法取得快照时继续执行下方隔离测试，单列生产验证缺口。

## 3. 仅在本地隔离环境演练

使用 Node.js 24 和锁文件安装的依赖。清除生产配置、密钥和数据目录变量，禁用外部连接。模拟环境只用虚构店铺、临时缓存和本机服务，禁止把只读快照作为运行目录。模拟 POST 会写独立的 shop-simulation.sqlite，6.1 测试预检会写临时观察文件。两者都不能指向生产。

```sh
git diff --check
node scripts/shop-safety-test.mjs
node scripts/shop-observation-test.mjs
node scripts/shop-readonly-audit-test.mjs
node scripts/shop-links-test.mjs
node scripts/shop-governance-test.mjs
node scripts/shop-repair-test.mjs
node scripts/shop-daily-report-test.mjs
node scripts/business-permissions-test.mjs
```

在独立暂存目录运行类型检查和前端构建，勿覆盖线上 dist。用本地测试账号进入「店铺中心 → 安全控制中心」，检查桌面和手机布局。逐项记录实际结果，标明自动测试、手工演练及未覆盖项。

| 场景 | 验收标准 |
|---|---|
| 权限及并发 | 全范围内部经营管理且可看日报的非管理员只读，受限账号不可见。只有满足原条件的管理员能操作。旧 revision 返回 409，真实执行参数被拒绝。 |
| 灰度及暂停 | 默认暂停。用虚构 ID 站点店铺验证白名单、优先排除、固定分组、每日上限。保存策略或暂停应清空计划。 |
| 二次核验 | 使用专项测试的虚拟时钟和样本。刷新或重复提交不增加次数。只有计划后出现新的同身份样本才可模拟，版本变化、超时、重复环境或已有映射应拦截。 |
| 分级熔断 | 核对节点 10 分钟 3 家、同规则 30 分钟 3 次、平台至少 20 次且失败率超过 5%、目录下降至少 20% 的边界。检查仅在查询和操作时发生，没有后台持续监控。 |
| 无候选演练 | 分别演练单店失败、人工修改、目录减少、连续失败和严重误配。独立演练仅记审计，不消耗额度，不暂停其他模拟。 |
| 有候选演练 | 在模拟记录上触发误配，全局暂停模拟且安全时撤销模拟映射。版本变化或后续人工修改时拒绝覆盖。检查重复回滚、审计记录和原绑定文件校验值。 |
| 回归 | 侧栏和功能搜索各只有一个日报入口，日报和经营贡献高亮正确。原采集、治理、角色和数据范围均不变。 |

## 4. 回传结果后停止

报告列出实际基线、合并后 SHA、冲突处理、构建与测试结果、生产快照时间及缺失来源、真实样本量和分级、独立复核分母与误配数、各故障场景及审计结果、文件校验差异和阻塞项。真实数据统计与虚构演练分栏，隐藏店名、Key、人员和节点身份。模拟回滚只验证演练账本，不能证明生产业务数据可回滚。不得进入 6.2.3 或开启实际写入。
