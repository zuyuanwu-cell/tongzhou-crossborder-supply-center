# 中台精简第一、二阶段 · 本地合并与验证交接

**仅在开发机合并最新业务版本并隔离验证，完成后返回报告。不要发布、推送合并结果、修改远端 main 或操作生产服务、采集节点。**

交接分支为 `codex/navigation-simplify`，直接基线为店铺管理精简交接版 `512bc80`。交接时 GitHub main 为 `03c3731`，比基线少 13 个提交，不能据此判断本地或生产版本。请先核对本地最新业务分支。

| 顺序 | 提交 | 主要改动 |
| --- | --- | --- |
| 1 | `925b5de` | 侧栏、角色工作台、功能搜索和七类账号的浏览器测试 |
| 2 | `0cc9fef` | 经营贡献、店铺日报、中文日期选择器、采集中心及浏览器测试 |

两次功能提交仅涉及 src 和 scripts。无服务端、数据库、权限配置、库存风险指标或计算公式变更。后续交接提交只增加本文档。

## 一、选择合并范围

在本地开发仓库执行。BASE_SHA 替换成已确认的最新业务提交。工作区若有未提交功能，先保留并记录差异，独立工作树不会带入这些文件。

```sh
git status -sb
git fetch origin
git log --oneline 512bc80..origin/codex/navigation-simplify
git diff --stat 512bc80..0cc9fef
git worktree add -b verify/navigation-simplify ../verify-navigation-simplify BASE_SHA
cd ../verify-navigation-simplify
git merge-base --is-ancestor 512bc80 HEAD
git cherry -v HEAD origin/codex/navigation-simplify 512bc80
```

- 基线已是祖先且两个功能都未合入，可在验证分支执行 `git merge --no-ff origin/codex/navigation-simplify`。已包含的功能无需重做。
- 如果本地通过压缩合并或逐个挑选引入前序工作，先检查实际差异。确认基础功能等效后只按顺序挑选缺失的功能提交，例如两项均缺时执行 `git cherry-pick 925b5de 0cc9fef`。不要同时执行两种合并方式。
- 如果缺少店铺管理、日报路由去重或采集异常面板等基础功能，参照 [上一轮交接](shop-simplify-handoff.md) 先列出依赖，不要直接把全部历史改造并入业务版本。
- 冲突按功能块合并，尤其是 src/main.tsx、ShopDailyReport.tsx、DataQuality.tsx 和样式。保留本地原生日报、店铺余额、TikTok 报表、店铺管理及后端接口。勿整文件替换、重排混合换行或覆盖本地权限判断。无法确认的冲突记录后停止，必要时在验证工作树用对应的 git merge --abort 或 git cherry-pick --abort 退出。

## 二、隔离验证

使用 Node.js 24、Python 3、Python Playwright 和 PATH 中的 chromium。先核对脚本仍使用临时服务和测试数据，清除生产凭据、连接、缓存路径及环境变量。合并提交后从验证分支导出到空目录构建，不覆盖现有 dist。以下为 Bash 命令，任一步失败先定位再继续。

```sh
set -e
git diff --check BASE_SHA HEAD
git status -sb
export APP_GIT_SHA=$(git rev-parse HEAD)
stage=$(mktemp -d)
git archive HEAD | tar -xf - -C "$stage"
cd "$stage"
npm ci
node_modules/.bin/tsc -b
node_modules/.bin/vite build
node scripts/launchpad-test.mjs
node scripts/launchpad-test.mjs --reports
node scripts/business-permissions-test.mjs --ui
node scripts/daily-isolation-test.mjs --csv
for test in performance-analytics shop-daily-report tiktok-daily-report collector-center collector-quality movement-comparison movement-explainability movement-history-db movement-snapshot; do
  node "scripts/$test-test.mjs"
done
npm run smoke:api
```

## 三、验收重点

1. **菜单与搜索**。管理员、仓库、分销、运营、日报授权、仅售后和仅工单账号分别验证。长分组展开「更多」后所有原授权入口可达，旧链接、刷新、返回和当前高亮一致。日报仅一个侧栏入口。Ctrl/⌘ K 支持旧名、组合词和全部功能。回收权限后收藏、搜索、历史及直链均不能绕过权限。
2. **工作台**。收藏优先，默认六项，可展开。推荐切换不改变权限。最近访问去重，零待办可展开，失败状态仍可见。运营两张表单按授权直达。桌面与移动端各保留一个可见的商品搜索框。经营工作台的国家时间、汇率卡和产品库布局保留。
3. **经营贡献**。核对页签、两个日期、关键词、更多筛选中的六个维度、重置及刷新。折叠后可见已选条件。展开口径、版本、产品和品牌贡献及趋势。对相同数据、账号和筛选条件逐项比较金额、件数、覆盖率、原币、汇率、成本、利润和未授权提示。暂估、过期快照及缺失数据提示不可遗漏。
4. **店铺日报**。默认昨天。桌面双月、手机单月，周一开头。近 7 天和近 30 天含今天，按浏览器本地日期，未来日期禁选。核对跨月、跨年、闰日、反向选取、取消、应用和原有周/月/季度选项。快捷项在弹窗内点击应用后查询。「查看上一周期」直接切换到前一个等长区间，不同时计算两期或显示同比。验证平台、渠道、项目组、店铺筛选保留，汇总、明细、订单和 CSV 日期一致。核对待补数据、TikTok 展开项、导入、测评及费率入口，权限变化后中断原导出。
5. **采集中心**。模拟 60 条异常，确认摘要和弹窗可查看全部记录，店铺关联跳转可用。店铺、站点、节点搜索只过滤核验表，可叠加问题筛选，清空后恢复。核对最近 12 条内的补采失败数、记录展开、证据抽屉、节点刷新和质量刷新。不要向真实节点下发命令。
6. **库存风险**。用同一份隔离样本对照合并前后的所有指标、列、筛选、明细、趋势、对账和导出。发现缺项或数值变化即记录为阻断。禁止以精简为由删除指标、降低权限检查或修改生产 UI 合约。

## 四、已验证与待交付

云端在两阶段原始提交上分阶段通过构建、类型检查、角色导航及权限、报表浏览器检查、两店十账号日报隔离与 CSV、经营与采集脚本、库存相关测试和 API 冒烟检查。采集异常为模拟数据。尚未验证与本地最新业务代码合并后的结果，也未使用生产数据。

请返回本地基线与合并 SHA、纳入的提交、冲突处理、各项通过/失败/未测、桌面和手机脱敏截图、指标及权限差异、阻断项。验证完成后停在本地分支，等待下一步指示。
