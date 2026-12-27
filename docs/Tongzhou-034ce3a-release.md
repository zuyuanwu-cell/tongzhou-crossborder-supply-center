# 同舟中台生产发布交接

请在已接入生产服务器的本地 Codex 执行发布。目标为 zuyuanwu-cell/tongzhou-crossborder-supply-center 的已验证业务提交 034ce3aaaf654b4dbb07feb6b85576ab641e2bcf。云端未连接或修改生产环境。不得用云端的本地测试结果代替真实生产验收。

## 本次内容

- 外部组织、合作到期和冻结，按项目及店铺限制合作范围。保留原账号，不自动归组。新建用户同步不再发送明文密码。核实简道云侧密码字段可选。
- 新菜单、个人工作台、待办统计、功能搜索、角色快捷入口与移动导航。
- 运营工作台新增提交售后单与提交仓库工单，分别按 after_sales_report 和 warehouse_ticket_report 授权。

## 本地 Codex 获取交接文档

在本地开发仓库执行以下命令，无需切换分支或覆盖本地修改。

```bash
git fetch origin main
git show FETCH_HEAD:docs/Tongzhou-034ce3a-release.md
```

发布目标取刚获取的 main 提交，允许它与业务提交仅有本交接文档的差异。若出现其他文件变动，请停止并核对新版本，不要跳过校验。生产目录先保留原版本，交由发布脚本完成备份和快进。

## 生产操作

1. 站点 https://gyl.tongzhoukuajing.com ，目录 /www/wwwroot/gyl.tongzhoukuajing.com ，PM2 应用 tongzhou-supply-api。核对实际部署目录、进程路径、Node 版本、健康检查、可用空间、当前 SHA、生产差异及已有部署流程。遵守仓库 AGENTS.md 和 docs/production-release-safety.md。
2. 仅 fetch，核对目标及当前提交可快进，不要先 pull。若生产有未合并补丁、存在脏源码或目标不匹配，先核对差异。禁止覆盖或重置 .env、缓存、生产数据库、上传文件、备份目录。确认运行数据已有独立备份和后端回退方案。
3. 本轮涉及前后端，使用独立候选目录并对照线上真实 dist 校验。前端切换前完整备份旧 dist，确保切换失败或外部健康、登录后 UI 检查失败能回退。核对脚本的前端回退能力，后端恢复需另行准备。使用生产已有的真实浏览器登录验收命令。scripts/smoke-ui-authenticated.mjs 只检查页面壳及接口，不能独立替代浏览器检查。
4. 核实现场配置后，按以下参数调用发布脚本。不要用示例命令或空命令跳过验收。

```bash
set -e
cd /www/wwwroot/gyl.tongzhoukuajing.com
git fetch origin main
business=034ce3aaaf654b4dbb07feb6b85576ab641e2bcf
target=$(git rev-parse FETCH_HEAD)
git merge-base --is-ancestor "$business" "$target"
git diff --quiet "$business" "$target" -- . ':(exclude)docs/Tongzhou-034ce3a-release.md'
git merge-base --is-ancestor HEAD "$target"
test -z "$(git status --porcelain)"
: "${DEPLOY_UI_SMOKE_COMMAND:?请配置生产环境登录后浏览器验收命令}"
DEPLOY_COMPONENT=full DEPLOY_TARGET_COMMIT="$target" DEPLOY_UI_SMOKE_COMMAND="$DEPLOY_UI_SMOKE_COMMAND" bash scripts/deploy-baota.sh
```

5. 验证公网首页、/__edge/health、内网 API、登录、工作台和产品库，核对四国时间汇率及布局。使用具备业务权限的测试账号分别打开两个表单，检查刷新与权限隔离，不实际提交单据。生产验收截图仅保存在受控目录。回报提交号、备份位置、健康检查与验收结果。
