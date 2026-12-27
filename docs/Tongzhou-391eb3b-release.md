# 采集中心、MCP 与 API 联合发布交接

由已连接生产服务器的本地 Codex 执行。云端仅推送 GitHub，未操作生产。请先阅读 AGENTS.md 和 docs/production-release-safety.md。

## 交付范围

基线为 0e5cada。业务提交 0206c7c 新增只读 MCP 服务，重组密钥管理与 API 文档。391eb3b 将采集中心的数据质量异常改为单行摘要和可搜索侧栏。生产目标为包含本文件的 main 提交，代码应与 391eb3b 完全一致。若线上落后于基线，请先评审额外差异和上一份 [工作台交接](Tongzhou-034ce3a-release.md)。

- 本次前后端联合发布，无新依赖、数据库迁移、批量授权、密钥轮换或采集规则调整。保留生产账号、密钥和业务数据。无需在服务器设置用户的 TONGZHOU_AGENT_TOKEN。
- 云端已通过类型检查、Vite 构建、两项专项测试。MCP 开发阶段另通过官方 SDK 隔离连接和 42 项 API 冒烟。采集中心用 60 条模拟事项验证了摘要、筛选和关闭后位置。生产代理、真实数据及桌面客户端唤起仍需现场验证。

## 获取与发布

本地开发仓库先执行以下命令，保留本地修改。

```bash
git fetch origin main
git show FETCH_HEAD:docs/Tongzhou-391eb3b-release.md
git diff --stat 0e5cada FETCH_HEAD
```

在具备依赖的独立测试副本运行 `node scripts/agent-mcp-test.mjs` 和 `node scripts/collector-quality-test.mjs`。不要把测试指向生产数据。

生产先核实站点 https://gyl.tongzhoukuajing.com、目录、Node 版本、PM2 的 tongzhou-supply-api 和 tongzhou-system-restore 实际路径、可用空间、当前健康及备份。记录旧 SHA、PM2 配置及旧前端位置，确认数据独立备份和可用的旧版后端。生产只 fetch，不提前 pull。遇到脏源码、未合并热修复或版本不符先停止核对。不要覆盖 .env、数据库、缓存、上传文件及备份。

以下 Bash 命令用于已核对的生产目录。使用现场真实登录浏览器验收命令，确保失败返回非零。仅检查页面壳的脚本不能替代登录验收。确保 DEPLOY_PROJECT_DIR 与现场一致。

```bash
set -euo pipefail
cd /www/wwwroot/gyl.tongzhoukuajing.com
export DEPLOY_PROJECT_DIR="$PWD"
git fetch origin main
business=391eb3b85d6bc68c74fb3d98d1d90672730178d0
target=$(git rev-parse FETCH_HEAD)
git merge-base --is-ancestor "$business" "$target"
git diff --quiet "$business" "$target" -- . ':(exclude)docs/Tongzhou-391eb3b-release.md'
git merge-base --is-ancestor HEAD "$target"
test -z "$(git status --porcelain)"
git rev-parse HEAD
git diff --stat HEAD "$target"
: "${DEPLOY_UI_SMOKE_COMMAND:?请配置生产登录后浏览器验收命令}"
DEPLOY_COMPONENT=full DEPLOY_TARGET_COMMIT="$target" DEPLOY_UI_SMOKE_COMMAND="$DEPLOY_UI_SMOKE_COMMAND" bash scripts/deploy-baota.sh
```

脚本从干净提交构建候选目录，对照真实 dist 和生产 UI 合约检查，保留完整旧 dist，再切换前端并重启服务。安排低峰窗口，API 就绪前新页面可能暂时读不到 MCP 能力。不要跳过合约、外部健康或登录验收。

## 验收清单

1. 核对内网 /api/health、公网首页、/__edge/health、PM2 进程和目标 SHA。登录检查运营工作台四国时间汇率、产品库布局和原有导航。
2. 使用有权限的账号打开 /#collectors 的「数据质量」。有异常时主区只显示高频分类和总数。点分类、全部或人工处理卡片，核对数量，搜索店铺与节点，展开日期及原始报错。关闭后矩阵位置不变。检查无事项状态、问题店铺过滤和证据详情。不触发补采或更改自动设置。此更新不修复源头采集故障。
3. 打开 /#api-access，核对「AI 连接」「密钥管理」「API 文档」、现有密钥状态、OpenAPI 及权限可见性。确认无权限账号不能管理密钥。选择密钥仅供核对，实际身份由客户端的 Bearer Key 决定。不要在链接、提示词、日志、截图或交接记录写入密钥。
4. 核实 HTTPS 代理透传 POST /api/agent/mcp、Authorization 和 MCP-Protocol-Version。用获准的测试 Key 在原生 MCP 客户端完成 initialize 和 tools/list，核对 tongzhou_search 与授权资源。仅在获准范围内查询测试数据。普通登录令牌或无密钥的 JSON POST 应返回 401。GET 返回 405，带 Origin 的 POST 返回 403，均为预期。MCP 无写入工具，REST 原有草稿权限独立。撤销验证使用隔离测试，勿撤销生产在用 Key。
5. 在安装了客户端的电脑上验证 Codex、Cursor 预填和 Cursor、VS Code 导入，检查协议授权与实际客户端版本。Claude Code、WorkBuddy 等走手动模板。不能唤起时检查复制提示词、CLI 或 JSON 备用方式。未实测的客户端单独标注。

## 失败恢复与回报

如切换失败、外部健康或登录验收失败，停止继续发布，核实旧 dist 是否已自动恢复。若旧目录已移出且新目录尚未就位，及时从本次 .dist-rollback-时间戳 恢复。成功后的旧目录位于本次备份目录的 dist-before，默认备份根目录为 /www/backup/tongzhou-supply。以脚本实际输出为准。

前端回退不会自动恢复后端。若后端已更新且需回退，按现场方案切回记录的旧版干净代码、依赖与 PM2 配置，保持原运行数据路径，重启受影响进程，再验内外健康、登录和关键页面。不要用强制重置或全目录覆盖恢复生产。回报实际 SHA、备份路径、健康与页面验收结果、桌面兼容性及任何回退记录。
