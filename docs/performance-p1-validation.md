# 运营数据页面性能 P1 验证说明

本轮基线为 P0 的 `ef59c63`，用户已授权推送和发布 P1。云端完成隔离验证和分支推送，生产发布与验收仍待执行。无数据库迁移、权限配置或库存指标口径变更。

## 生产发布交接

1. 在有宝塔生产连接的电脑执行 `git fetch origin codex/performance-p1`。核对生产运行版本、工作树和本地最新改动，从包含已上线修复的干净集成分支开始。不要用远端 main 或本分支直接覆盖生产。
2. 若 P0 已合并，仅取 P1 业务提交 `git cherry-pick 2e08b2b69aa928e15d2b1619739cf619bb3dd7c6`。若尚未合并 P0，先按 [P0 交接](performance-p0-release.md) 核对并集成缺失的 P0 业务提交。跳过已合并的等价改动，保留最新权限、同步、仓库和报废功能。
3. 在隔离目录对最终集成提交执行构建和下列测试。按 AGENTS.md 和 P0 交接的发布和验收步骤，以最终集成 SHA 为目标执行全量发布。使用生产 dist 基线校验，备份并执行登录后页面验收。切换失败时检查前端自动回滚，后端需单独恢复。
4. 线上只读核对下表，记录生产前后 SHA、备份路径、登录验收结果及性能数据。云端已通过隔离构建、P0 候选基线比较、浏览器及业务回归，未验证线上基线，未运行可选 PostgreSQL 专项。

## 验收要点

| 场景 | 预期结果 |
| --- | --- |
| 经营贡献、订单分析、店铺日报汇总、库存风险分页、动销历史与对比 | 同标签页再次请求相同筛选时，服务端重新鉴权。同一快照可以返回 304，响应体为空。切换用户、权限范围、日期、快照更新或缓存淘汰后允许重新返回 200。无权访问时应拒绝。 |
| 订单分析首屏 | 网页请求带 `view=analysis`，省去页面未读取的最近订单和店铺目录。普通 API 仍提供完整字段。按产品统计、各维度与趋势一致。 |
| 经营贡献及订单分析表格 | 汇总优先渲染。明细每页 50 行，支持跳页、显示全部和打印。沿用经营贡献原有产品展示范围。动销自动对比等首轮绘制后再发起。 |
| 多人查询和同步 | WMS 订单、妙手经营同步、经营快照定时任务遇经营查询线程繁忙时让行，到期后 30 秒起在下次调度时正常竞争执行通道。手动触发和已运行任务不受让行规则影响。店铺目录刷新等待已接收的查询完成，新请求不复用旧线程。 |

## 验证方法

在隔离工作树准备依赖和前端构建，使用临时数据，避免接入生产。浏览器脚本需要 Chromium 及 Python Playwright。

```bash
set -e
for suite in analytics-concurrency sync-scheduler business-permissions daily-isolation performance-analytics performance-partitions order-analysis risk-review movement-comparison server-performance; do
  node "scripts/$suite-test.mjs"
done
node scripts/launchpad-test.mjs --analysis
node scripts/launchpad-test.mjs --reports
node scripts/business-permissions-test.mjs --ui
node scripts/daily-isolation-test.mjs --csv
```

## 性能边界

- 缓存只在当前标签页内存中，最多 10 条，按 JSON 字符长度估算共 8 MiB。实际 JS 堆内存可能更高。304 仍需要网络往返，代理需保留 ETag 和 If-None-Match。导出、写入和日报逐日明细不走该缓存。
- 表格分页减少挂载的行数。产品汇总仍按完整筛选计算和传输。显示全部或打印会临时挂载所有行。
- 用同账号、同筛选、同数据版本分别记录首次、返回、同步中访问的响应字节数、首屏指标出现时间和长任务，比较 P0 与 P1 的中位数及 P95。模拟行数无法推断生产耗时。
