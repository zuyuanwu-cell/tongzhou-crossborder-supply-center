# 店铺管理精简改造 · 本地合并与验证交接

本轮只在开发机合并最新版本并验证，完成后返回脱敏报告。不要发布、推送合并结果、修改远端 main、操作生产服务或采集节点。不要开启真实自动关联。

交接分支为 `codex/shop-simplify`，功能提交为 `2676483`，直接基线为 6.2.2 交接版 `08cd4c3`。交接前 GitHub main 指向 `03c3731`，不能据此判断本地或线上最新版本。

## 1. 选择合并方式

在本地开发仓库确认最新业务分支及未提交改动。保留原工作区，以下 BASE_SHA 替换为已确认包含最新业务功能的提交。若有尚未纳入 Git 的功能，请单独比对并记录遗漏。

```sh
git status -sb
git fetch origin
git diff --stat 08cd4c3..origin/codex/shop-simplify
git worktree add -b verify/shop-simplify ../verify-shop-simplify BASE_SHA
cd ../verify-shop-simplify
git merge-base --is-ancestor 08cd4c3 HEAD
git log --cherry-pick --right-only --oneline HEAD...origin/codex/shop-simplify
```

- 已含 6.2.2 或确认已有等价实现，且缺本次精简时，在验证分支执行 `git cherry-pick 2676483`。
- 前置功能缺失时先参考[6.2 交接](shop-safety-6-2-handoff.md)，核对第二至第五阶段、6.1 和 6.2 的依赖。确认需要全套变更后，在验证分支执行 `git merge --no-ff origin/codex/shop-simplify`。两种方式不要重复执行。
- 最新版若已有独立店铺管理入口，保留其业务功能和权限，合并为一个入口，兼容旧链接 `#shop-center`。不要整文件覆盖 main.tsx 或 server.js。保留原生日报、店铺余额、TikTok 报表及其他本地功能。

## 2. 合并时最容易遗漏的地方

- 前端 ShopCenter、ShopGovernance、api.ts 与后端 server.js、shop-governance.js、新增的 shop-inbox.js 配套验证。原 ShopRepairs 独立页面已移除，保留原人工关联接口及版本、占用和权限校验。
- 待处理和操作记录共用 /api/shop-governance，分别传 workspace=tasks 和 workspace=history。前者返回 tasks，后者返回 events、total 和 reversible。保留不带 workspace 的原接口。旧后端缺字段时页面应提示版本不一致。
- 保留采集中心 DataQuality 中的汇总跳转。核验和安全演练收在「更多工具」，按需加载。6.2 仅模拟，**原人工确认关联、撤销和恢复仍能实际写入**，只能用隔离测试数据操作。

## 3. 验证清单

使用 Node.js 24，按锁文件准备依赖。清除生产配置、凭据和数据路径，使用临时缓存和本地测试服务。不得连接线上后端进行页面测试，读取档案或治理清单也可能初始化记录。前端构建和类型检查仅在独立暂存目录运行，不覆盖线上 dist。

```sh
git diff --check
node scripts/shop-governance-test.mjs
node scripts/shop-repair-test.mjs
node scripts/collector-quality-test.mjs
node scripts/shop-identity-test.mjs
node scripts/shop-links-test.mjs
node scripts/shop-daily-report-test.mjs
node scripts/shop-observation-test.mjs
node scripts/shop-safety-test.mjs
node scripts/business-permissions-test.mjs
node scripts/business-write-permissions-test.mjs
```

| 验收项 | 预期结果 |
|---|---|
| 菜单与权限 | 管理员看到全部店铺、待处理、操作记录。侧栏及搜索中店铺管理、店铺日报各只有一个入口。受限账号仅见授权数据，外部账号不显示内部治理信息，直接请求受保护接口也应被拒绝。 |
| 店铺列表 | 检查搜索、筛选、历史档案和详情。已核验过紫鸟环境不代表当日日报采集成功。点处理可定位对应店铺，店铺归属可带入筛选。 |
| 待处理 | 同一个店铺 Key 下的多个问题归为一项。未确定身份的紫鸟环境按平台、站点、环境编号归组。同名不同身份不得合并。多人核对冲突应拒绝过期请求。 |
| 人工操作 | 用虚构店铺验证标记核对、备注、重新打开、批量预览和取消。核对或取消不得改绑定。确认写入后在操作记录验证单项及同批撤销、恢复。 |
| 采集中心 | 模拟 50 条 shop_mapping，摘要只占一项，点击进入关联核查，原明细仍可查。报错按事项计数，待办按身份归并，两处数量可以不同。 |
| 界面与性能 | 测试桌面、390px 手机、刷新和浏览器后退。首次进入列表不请求模拟和观察数据。复核原有业务菜单与日报筛选。 |

## 4. 验证后停止

报告列出本地基线、合并后提交、冲突处理、构建及测试结果、管理员和受限角色截图、未验证事项及风险。注明样本来源，隐藏真实标识和凭据。即使全部通过也不发布。
