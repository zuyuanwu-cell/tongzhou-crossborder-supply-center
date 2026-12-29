# 运营数据性能 P2 本地验证

基线为 P1 的 `5fd785f`。本次仅在隔离目录构建和测试，未连接生产环境。没有数据库迁移、权限配置调整或业务指标删减。

## 变化与边界

- 国内仓进销存、伙伴协同、外部协同任务、协同组织与账号、资质覆盖、业务链路、验证码中心、Ozon 订单、复盘中心按需加载。首次进入单个模块会额外请求对应资源。保留原来的权限判断、模块加载提示及失败重试。采集中心、经营分析和日报仍随入口加载。
- 库存风险在同一授权快照及仓库内，复用最近最多 6 组筛选与排序结果，超过 10 万行引用时优先淘汰旧组合，至少保留最新一组供翻页。首次关键词查询才构建搜索文本。切换仓库重建索引，更换快照或权限范围不沿用之前的结果。导出继续单独鉴权并检查快照。
- 已鉴权的报表读取接口按 P1 校验标识和压缩格式复用编码结果。相同请求并发时合并压缩。每个服务进程至多缓存 64 份响应体，共 12 MiB，不计在途请求及运行时开销。写入和导出不走该机制。管理员可在“性能与任务”展开“接口耗时排名”查看累计编码、复用及并发合并次数。304 直接返回，不计入编码次数。
- 本地前端保护检查使用 P1 构建作为比较基线，未修改保护阈值。部署时仍需按仓库要求对真实线上版本复验，确认旧页面能够获取延迟加载的资源。

## 隔离实测

| 测量项 | P1 | P2 |
| --- | ---: | ---: |
| 入口 JS 字节，按仓库校验脚本 | 1,334,146 | 1,023,623 |
| HTML 直接引用的 JS 和 CSS 分文件 gzip 字节合计 | 608,462 | 495,039 |
| 全站 JS 字节合计 | 2,967,698 | 2,979,443 |
| 12,000 行库存，100 次已预热筛选切换耗时中位数 | 990.82 ms | 0.17 ms |

全站 JS 因模块拆分和缓存逻辑增加约 0.4%。库存测试对四组固定条件循环切换，取五轮中位数，列表及完整导出均与 P1 比对。该数据只衡量筛选函数，未包含网络、首次计算、界面渲染。12 个并发相同压缩请求执行一次编码，另 11 个复用。生产 P95 和实际加载时间尚待测量。

## 复测

在已完成构建的隔离目录运行。P1_DIR 指向包含相应源码及 dist 的可信本地 P1 目录。省略对比参数也可单独执行编码及筛选正确性检查。

```bash
set -e
node scripts/verify-frontend-release.mjs --candidate dist --baseline "$P1_DIR/dist"
node scripts/report-performance-test.mjs "$P1_DIR"
node scripts/business-permissions-test.mjs --ui
node scripts/daily-isolation-test.mjs --csv
node scripts/launchpad-test.mjs
for suite in modules analysis reports catalog; do
  node scripts/launchpad-test.mjs "--$suite"
done
for suite in server-performance analytics-concurrency risk-review movement-comparison sync-scheduler order-analysis performance-analytics performance-partitions frontend-release-guard; do
  node "scripts/$suite-test.mjs"
done
```

PostgreSQL 汇总存储专项需独立测试库，本轮未配置。勿使用生产库执行模拟测试。
