# 宝塔面板部署说明

推荐流程：本地开发完成后提交到 GitHub，服务器通过 `git pull` 更新代码，再构建前端并重启后端。

## 服务器环境

- Node.js 20+
- Nginx
- PM2
- Git

## 首次部署

```bash
cd /www/wwwroot
git clone <你的 GitHub 仓库地址> tongzhou-crossborder
cd tongzhou-crossborder
npm install
cp .env.example .env
npm run build
npm install -g pm2
pm2 start ecosystem.config.cjs
pm2 save
```

编辑 `.env`，填写简道云 API Key、状态字段等生产配置。

## Nginx 建议配置

前端静态目录指向：

```text
/www/wwwroot/tongzhou-crossborder/dist
```

API 反向代理：

```nginx
# 内部模型、工具与同步接口永不通过公网域名转发。
location ^~ /api/internal/ {
  return 404;
}

location /api/ {
  proxy_pass http://127.0.0.1:8787;
  proxy_set_header Host $host;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
}
```

生产 `.env` 同时必须设置 `INTERNAL_API_ALLOWED_CIDRS`，仅包含 Hermes 容器网络和内部同步服务的私网 CIDR。应用默认读取 TCP 连接源地址；只有连接确实来自本机反向代理时才采用 Nginx 写入的 `X-Real-IP`，且始终不信任客户端可追加的 `X-Forwarded-For` 第一项。

系统备份采用流式大文件上传。请在通用 `/api/` 规则之前增加专用规则，避免 Nginx 默认 50MB 限制和请求体落盘缓冲：

```nginx
location ~ ^/api/system-backup/import/[a-f0-9-]+/file$ {
  client_max_body_size 4096m;
  proxy_request_buffering off;
  proxy_read_timeout 3600s;
  proxy_send_timeout 3600s;
  proxy_pass http://127.0.0.1:8787;
  proxy_set_header Host $host;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
}
```

## 日常更新

如果暂时不使用 Nginx 托管 `dist` 静态目录，也可以在 `npm run build` 后只让 PM2 启动后端服务。后端会在检测到 `dist/index.html` 时为 `/` 和前端路由返回应用首页，`/api/*` 仍保持 API 响应。

```bash
cd /www/wwwroot/gyl.tongzhoukuajing.com
git pull origin main
npm ci
npm run build
pm2 restart tongzhou-supply-api --update-env
pm2 startOrReload ecosystem.config.cjs --only tongzhou-system-restore --update-env
pm2 save
```

如果项目目录不是 `/www/wwwroot/gyl.tongzhoukuajing.com`，请替换为宝塔文件管理器里实际站点目录。

## 关键环境变量

生产 `.env` 建议至少确认：

```env
JIANYUN_API_KEY=
AUTH_SESSION_SECRET=
DEPLOY_UI_SMOKE_USERNAME=
DEPLOY_UI_SMOKE_PASSWORD=
AUTO_SYNC_INTERVAL_MS=600000
ORDER_SYNC_TIMEOUT_MS=45000
ORDER_SYNC_CHUNK_DAYS=7
ORDER_SYNC_JOB_POLL_MS=5000
WAREHOUSE_TEST_TIMEOUT_MS=20000
WMS_REQUEST_TIMEOUT_MS=25000
WMS_ORDER_MAX_PAGES=200
INVENTORY_SNAPSHOT_TIMEZONE=Asia/Shanghai
MOVEMENT_HISTORY_TIMEZONE=Asia/Shanghai
MOVEMENT_HISTORY_DB_PATH=.cache/movement-history.sqlite
PERFORMANCE_ANALYTICS_DB_PATH=.cache/performance-analytics.sqlite
PERFORMANCE_FX_AUTO_SYNC=true
PERFORMANCE_FX_SYNC_INTERVAL_MS=86400000
PERFORMANCE_FX_BACKFILL_DAYS=120
PERFORMANCE_FX_ENDPOINT=https://api.frankfurter.dev/v2/rates
AI_CREDENTIAL_ENCRYPTION_KEY=
SYSTEM_BACKUP_DIR=.system-backup
SYSTEM_BACKUP_MAX_BYTES=4294967296
SYSTEM_BACKUP_QUIESCE_TIMEOUT_MS=7200000
ALLOW_SYSTEM_IMPORT=0
SYSTEM_BACKUP_PM2_APP=tongzhou-supply-api
SYSTEM_RESTORE_POLL_MS=3000
```

首次启用恢复前，先确认 `pm2 status tongzhou-system-restore` 为 online，并在“工具与设置 → 系统备份”看到恢复代理在线。完成一次临时数据演练后，再把 `ALLOW_SYSTEM_IMPORT` 改为 `1`。`.system-backup` 必须与 `.cache` 分离，且不能放在 `dist` 静态目录内。

修改 `.env` 后必须使用 `pm2 restart tongzhou-supply-api --update-env`，否则 PM2 仍可能沿用旧环境变量。

汇率同步默认不需要 API Key，但服务器必须可以通过 HTTPS 访问 `api.frankfurter.dev`。`.cache/performance-analytics.sqlite` 保存订单事实与历史汇率，部署备份时应与其他 `.cache` 业务数据库一起保留。

## 注意

- 不要在服务器直接修改业务代码，统一在本地开发后提交 GitHub。
- `.env`、`.cache`、`node_modules`、`dist` 不提交仓库。
- 如果修改了后端代码，更新后需要重启 PM2。
