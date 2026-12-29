# 中台精简第三至第六阶段 · 合并与验证交接

**本次任务到本地合并、隔离验证和回传结果为止。不要发布、推送合并结果、替换线上 dist、重启服务或修改生产数据。**

交接分支为 `origin/codex/simplify-phases-3-6`。已验证的功能版本为 `5f5cdab0fe4633ac75dce8580ebc921f6c299aad`，其后的交接提交仅添加本文档。四个提交相对 [第一、二阶段交接](navigation-simplify-handoff.md) 的 `884dbcc` 仅改动 src 和 scripts 下的 20 个文件，不含服务端、数据库、依赖、权限配置或部署改动。

## 1. 交给本地 Codex 的任务

先确认开发机实际使用的最新业务分支及提交，保留所有未提交工作。在独立工作树合并下面的增量，用临时服务和模拟数据验证。报告基线、合并提交、冲突处理、测试结果、页面截图和剩余风险。遇到权限越界、指标缺失、金额或导出不一致时停止验收并记录复现步骤。

| 阶段 | 提交 | 验收重点 |
| --- | --- | --- |
| 三 | `bcaedab` | 库存风险、动销分析、订单分析。默认全部列，切换精简列再还原，保留排序、筛选、说明和跳转。 |
| 四 | `95d36af` | 备货单、备货建议、供应链执行、生产中心。核对组合搜索、清空、状态卡、跳转和跨页签重置。 |
| 五 | `db423a8` | 物流与到仓、智能装柜、成本结算、月度成本。核对发运、装柜、批次、月份和 CSV 对应关系。 |
| 六 | `5f5cdab` | 产品库、SKU 版本、资料查看、新品编码。核对条码、精确命中、刷新、缺失字段和建档失败定位。 |

## 2. 合并前先判定基线

交接时 GitHub main 为 `03c3731`，比 `884dbcc` 少 16 个提交，包含店铺治理等其他历史工作的差异。不能把 main 视为本地或生产的最新版本。以下示例使用 Bash，在开发仓库执行。先核对本地业务分支与远端及待合并的本地提交，再设置 BASE_SHA。若有尚未提交的业务修改，不要丢弃、重置或自动隐藏，记录独立工作树未覆盖的内容。

```bash
git status -sb
git fetch origin
git branch -avv
BASE_SHA=$(git rev-parse '已确认的最新业务分支或提交^{commit}')  # 替换引号内的分支或提交名
TIP=origin/codex/simplify-phases-3-6
git log --oneline 884dbcc..$TIP
git diff --stat 884dbcc..$TIP
git diff --stat 5f5cdab..$TIP
git worktree add -b verify/simplify-3-6 ../verify-simplify-3-6 "$BASE_SHA"
cd ../verify-simplify-3-6
git merge-base --is-ancestor 884dbcc HEAD
git cherry -v HEAD "$TIP" 884dbcc
```

- 若 `884dbcc` 是祖先且无重复补丁，执行 `git merge --no-ff --no-edit "$TIP"`。已完整合入时跳过。
- 若前序功能已通过压缩合并或挑选提交引入，核对实际代码。确认前置功能等效且四项均缺时，执行 `git cherry-pick bcaedab 95d36af db423a8 5f5cdab`。部分已合入时仅按表格顺序挑选缺失项。不要再整分支合并。
- 若缺少前序基础，先核对上轮交接和本地业务改动，不要盲目引入其他历史提交。无法判定时列出具体依赖并报告。
- 重点按功能块解决 `src/main.tsx`、`src/stockup/StockupCollaborationCenter.tsx`、共用样式和 `scripts/launchpad-test.mjs` 的冲突。保留本地路由、权限和最新业务逻辑，避免混合换行文件整篇重写。无法安全合并时仅在验证工作树按实际操作执行 `git merge --abort` 或 `git cherry-pick --abort`。

## 3. 合并后的隔离回归

使用 Node.js 24、Python 3、Python Playwright 及 PATH 中的 chromium。使用不带生产凭据和外部服务连接的开发环境。先确认最新业务版测试仍只使用临时服务、缓存和测试账号。测试含模拟写入和测试备份，严禁指定生产地址、数据库、缓存、WMS 或简道云。核对合并后的工作树干净，再从提交导出。保留前一节 BASE_SHA。

```bash
set -euo pipefail
git diff --check "$BASE_SHA" HEAD
test -z "$(git status --porcelain)"
export APP_GIT_SHA=$(git rev-parse HEAD)
scratch=$(mktemp -d)
echo "隔离构建目录 $scratch"
mkdir "$scratch/base" "$scratch/candidate"
git archive "$BASE_SHA" | tar -xf - -C "$scratch/base"
git archive HEAD | tar -xf - -C "$scratch/candidate"
(cd "$scratch/base" && export APP_GIT_SHA="$BASE_SHA" && npm ci && node_modules/.bin/vite build)
cd "$scratch/candidate"
npm ci
npm run build
node scripts/verify-frontend-release.mjs --candidate dist --baseline ../base/dist
for suite in analysis supply logistics catalog reports; do
  node scripts/launchpad-test.mjs "--$suite"
done
node scripts/launchpad-test.mjs
node scripts/business-permissions-test.mjs --ui
node scripts/daily-isolation-test.mjs --csv
npm run smoke:api
tests=(
  inventory-pages-contract risk-review movement-comparison movement-explainability movement-history-db movement-snapshot order-analysis inventory-value
  stockup-workflow stockup-collaboration stockup-v2-domain stockup-v2-flow stockup-v3-routing production-materials production-timeline stockup-warehouse-exclusion stockup-warning-report
  container-loading stockup-costing stockup-dispatch-documents stockup-shipment-edit-wms stockup-shipment-receipt
  sku-coding-registry sku-coding-api product-packaging-fields product-launch wms-product-create wms-product-price-sync frontend-release-guard
  business-write-permissions performance-analytics shop-daily-report tiktok-daily-report collector-center collector-quality
)
for name in "${tests[@]}"; do
  node "scripts/$name-test.mjs"
done
```

导出目录没有 .git，必须传入实际 APP_GIT_SHA 才能校验测试备份版本。截图留在临时构建目录。上述基线比较仅用于开发机合并验证，不能替代将来的线上基线检查和发布授权。

## 4. 需人工对照的边界

1. 同一数据、同一角色、同一筛选条件对比合并前后。库存风险默认 14 列，3、7、15、30、60、90 天销量、7/30 日均、30 天趋势和覆盖天数均可查。检查缺数或过期提示、五个订单维度及导出，不把空值算成零。
2. 需求搜索仅针对已加载内容，当前请求每页 100 单。核对超出一页时显示的范围。同一 SKU 多加工单时，单号与逾期条件需命中同一张单，显示数量仍为该 SKU 全部在产单。验证同舟和国内切换、备货到发运交接、旧版物流入口。
3. 筛选装柜方案不应切换正在编辑的方案。筛选到仓批次不应静默更换核算对象。验证旧月份晚返回、清空、无记录、归档及恢复权限，CSV 月份和 SKU 与已应用条件一致。手机端逐项对照八列成本明细。
4. 用相同基础 SKU 的不同国家版本核对旧链接、新链接、素材、资质、关闭返回、卡片与矩阵。19 个基础字段仅辅助排查，未配置不等于业务必填。建档记录在接口返回的最近 200 条预占中筛选完成和部分失败项，每次展示 8 条。查看失败项不触发重试。
5. 使用管理员、受限运营、仓库和分销账号对照价格、库存、成本、导出及写操作权限。继续验证前两阶段的功能搜索、单一店铺日报入口、中文日期组件、采集异常摘要、经营工作台各国时间和汇率。禁止用真实订单、真实建档、同步或锁定操作做演练。

## 5. 云端已完成的回归

- 从提交 5f5cdab 导出到空目录，使用 Node.js 24.22.3 和环境已有依赖。Vite、TypeScript 和相对 884dbcc 独立构建的前端保护检查均通过。入口 JS 1,330,142 字节，全部 JS 2,962,583 字节，CSS 981,025 字节。Vite 仍提示部分构建块较大，本次未做性能基准测试。
- 上述 35 个脚本全部通过。另通过业务权限矩阵及侧栏检查，日报两店十账号隔离和 CSV 检查通过，包括导出中途权限变化时中止。
- 同一构建上的六组浏览器测试全部通过。第三至第六阶段覆盖 1440 和 390 像素，另回归前两阶段的报表及七类账号工作台、登录跳转、搜索。测试使用本地临时服务和模拟数据。
- API 冒烟首次在备份版本检查处中止，导出目录缺少 .git 且未传版本号。传入功能提交的真实 APP_GIT_SHA 后从头重跑，42 个检查点全部通过，未修改断言。
- 未合并开发机最新业务版本，未验证生产数据、实际第三方连接或线上 dist。交接分支没有发布。合并后应以上述新一轮本地结果为准。
