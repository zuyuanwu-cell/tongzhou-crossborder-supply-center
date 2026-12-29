# P3 报表计算优化与验证

本地分支 `codex/performance-p3`，基线为 P2 的 `d7331f8`。只改后端计算、测试和说明。未修改前端、数据库结构、业务数据、角色授权、字段投影或导出权限。未推送，未发布。

## 本地对比

使用同一台云端开发机、同一批模拟数据，浏览器回归结束后单独测试。单位为毫秒，取七次中位数。

| 测量项 | P2 | P3 |
| --- | ---: | ---: |
| 订单分析，12,000 行、4,000 个 SKU | 77.98 | 55.24 |
| 订单分析，90,000 行、300 个 SKU | 594.65 | 382.84 |
| 经营贡献，12,000 行、4,000 个 SKU、返回前 100 个产品 | 155.06 | 92.94 |
| 店铺日报订单明细首页，12,000 行 | 59.81 | 24.66 |
| 店铺日报订单明细连续翻页，12,000 行 | 82.82 | 0.95 |

前四项为函数计算，预热后交替执行 P2 和 P3。最后一项为查询线程首次载入后依次读取第 2 至 8 页，包含线程通信。以上均不含 HTTP、页面渲染和真实用户并发。线上性能、峰值内存和 PostgreSQL 汇总存储尚未验证。

## 业务边界

- 订单分析在筛选后区分单行订单与多行订单，同时累计日、店铺、项目组、平台、仓库、国家六个维度。多行订单在每个分组内分别去重。金额有效性、缺失值、多币种、销量、异常订单及最近订单排序沿用原有规则。
- 经营贡献按原先显示精度和顺序排名后再格式化返回产品。总产品数、全部品牌、趋势、质量及利润复核仍基于全部匹配行。未设置上限时仍返回全部产品。
- 店铺日报只在同一查询线程复用最近一次已按数据范围过滤的订单明细。匹配条件含数据版本、授权范围、日期、店铺、平台及搜索条件，分页和每页条数可变。最多保留 60 秒，订单数与商品明细数合计超过 30,000 时不复用。更新快照立即清理。接口逐次执行权限检查、版本检查和成本字段过滤。该上限只决定是否复用，不截断订单。
- 单次大查询仍需完整汇总。多组交替访问可能降低日报复用率。多行订单占比高时需关注各维度去重集合的峰值内存。

## 复测

在隔离工作树使用已安装依赖的环境运行。可选参数 P2_DIR 为可信 P2 源码目录。省略后仍执行排名、去重、越界翻页、权限及数据更新检查。对比模式除生成时间外逐项核对计算结果。

```bash
set -e
node scripts/analytics-p3-test.mjs "$P2_DIR"
for suite in order-analysis shop-daily-report tiktok-daily-report performance-analytics analytics-concurrency risk-review performance-partitions report-performance server-performance sync-scheduler; do
  node "scripts/$suite-test.mjs"
done
node scripts/business-permissions-test.mjs --ui
node scripts/daily-isolation-test.mjs --csv
node scripts/launchpad-test.mjs --analysis
node scripts/launchpad-test.mjs --reports
```

浏览器回归使用已验证的 P2 前端构建及隔离服务。未重建或替换线上 dist。分区测试中可选 PostgreSQL 专项因未配置独立测试连接而跳过。
