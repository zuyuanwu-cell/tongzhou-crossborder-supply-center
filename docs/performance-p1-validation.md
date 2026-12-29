# 运营数据页面性能 P1 验证说明

本轮基线为 P0 的 `ef59c63`，仅本地验证，未授权发布 P1。无数据库迁移、权限配置或库存指标口径变更。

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
