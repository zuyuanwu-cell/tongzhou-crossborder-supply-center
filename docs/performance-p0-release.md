# 运营数据页面性能 P0 发布交接

用户已授权发布这轮性能优化。云端仅推送 GitHub 并完成隔离测试，未操作生产环境。由具备宝塔生产机连接和登录验收环境的本地 Codex 执行下列步骤。

## 合并范围

分支 `codex/performance-p0` 以第三至六阶段交接版 `fb5acb1` 为基线。只取以下两项业务提交，按顺序应用。远端 main 在交接时为 `03c3731`，落后于基线，不能直接用它替换线上版本。

- `a0d5e903c2ed6df307dd1d52928d9fceabf13354` 前端日报独立加载、减少重复渲染和格式化，后台复用动销时区转换。
- `673f5d15429d0cc372ec0e0e11be745f4147fa7c` 后台并发合并、授权范围复用、库存风险数据精简、动销对比线程及测试。必须包含 server/comparison-worker.js。

未包含第七阶段仓库、报废和月年复盘。若生产已有这些或其他本地更新，应完整保留。没有数据库迁移或权限变更。

1. 只读核对生产 HEAD、工作树、PM2、dist 清单、本地最新业务提交和 GitHub 各分支。确认线上热修已纳入 Git，保留未提交文件。选择包含生产版本及已确认业务修改的干净集成基线。
2. 本地执行 `git fetch origin codex/performance-p0`，核对两项提交。用独立工作树集成，已合并的等价补丁跳过。若有冲突重点保留最新权限投影、同步、店铺范围、后台线程及页面路由。禁止强推、重置生产或覆盖运行数据。
3. 在隔离工作树按锁文件安装依赖，按顺序执行以下检查。若生产已有更新的测试，一并运行。

```bash
set -e
git cherry-pick a0d5e903c2ed6df307dd1d52928d9fceabf13354 673f5d15429d0cc372ec0e0e11be745f4147fa7c
git diff --check HEAD~2 HEAD
npm ci
npm run build
node scripts/analytics-concurrency-test.mjs
node scripts/risk-review-test.mjs
node scripts/performance-analytics-test.mjs
node scripts/daily-isolation-test.mjs --csv
node scripts/business-permissions-test.mjs --ui
node scripts/launchpad-test.mjs --analysis
node scripts/launchpad-test.mjs --reports
node scripts/launchpad-test.mjs --catalog
```

第一行 cherry-pick 仅适用于两个补丁均未合入的情况。发布时推送已验证的集成分支，记录最终 SHA。

## 发布和验收

按 AGENTS.md 和 docs/production-release-safety.md 在独立预览中确认经营工作台国家时间、汇率和产品库布局，保留截图。生产机先备份完整 dist、源码、运行数据及旧 SHA，确认空间充足。获取集成提交后在生产项目目录执行，TARGET 为验证过的完整集成 SHA，冒烟命令使用现有登录态验收配置。

```bash
set -e
: "${TARGET:?需要最终集成提交}" "${DEPLOY_UI_SMOKE_COMMAND:?需要登录后页面验收命令}"
git merge-base --is-ancestor HEAD "$TARGET"
DEPLOY_TARGET_COMMIT="$TARGET" DEPLOY_COMPONENT=full DEPLOY_UI_SMOKE_COMMAND="$DEPLOY_UI_SMOKE_COMMAND" bash scripts/deploy-baota.sh
```

- 确认脚本通过与线上 dist 的契约比较、内外健康检查和登录验收。日报直达应跳过经营贡献接口，切回产品贡献仍能加载。核对订单分析、库存风险全部指标、动销对比、不同项目组的成本和利润隔离。生产验收仅读取，勿触发同步或写入。
- 记录管理员 /api/system/performance 中 analyticsReads、dailyReads、comparisonReads 与各接口 P95。按同一数据和时段比较，禁止在生产跑模拟压测。
- 失败时核实前端自动回滚，脚本不会自动恢复后端。若后端异常，按原部署方式从旧提交恢复 API 并重启对应 PM2 服务，复查健康、登录和关键指标。保留 .env、.cache、数据库及上传文件。
- 回报生产前后 SHA、备份路径、截图、权限核对与性能结果。

云端已在独立候选上完成 Vite、TypeScript、本地第六阶段 dist 契约比较、13 组后端及保护测试、日报 CSV、业务权限、工作台、商品库、报表与分析页面测试。PostgreSQL 专项因缺少测试连接跳过。线上基线、实际生产耗时与发布结果仍待确认。
