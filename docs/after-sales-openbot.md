# 售后单的团团微信推送与巡检

仅对配置中精确绑定的仓库生效。新建和驳回后重新提交会产生独立的推送编号。历史单、草稿、静默补录、催办和手工激活不触发。未绑定的仓库继续使用原流程。已启用的企业微信场景仍然独立运行。

## 给仓库的说明

请引用团团发的售后原消息回复，或者复制整串售后单号和斜杠后的校验码，加一个空格，再写处理结果。示例为 `AS-20261228-0001/1234ABCD 已接单`。同一单重新提交后以最新消息为准。

| 仓库明确回复 | 中台动作 |
| --- | --- |
| 已接单、已受理、处理中 | 待接单变为处理中 |
| 已处理、处理完成、已完结 | 通知单完结。补发单只有已发出时才可完结 |
| 待补发、已安排补发 | 补发单进入待补发 |
| 已补发、补发已发出 | 需有补发面单才标已发出。缺面单时在时间线上注明，需人工核实面单 |
| 收到、表情、疑问、模糊内容、身份不明 | 不改状态 |

按配置中的群全名和指定回复人核实。群昵称可能重复或更改，如有同名冲突应停下核实。配置支持额外绑定 senderKey。只接收指定群的对方消息。禁止通过此入口作废、驳回、重开、核销或改变库存。客服应在进度时间线核对发出、待核实和处理记录。

## 运行和排查

- 使用独立签名 Webhook。事件为 after_sales.created、after_sales.resubmitted 和 after_sales.inspect。每次只将必要的任务标识、仓库、动作、凭证数量传给 OpenBot。仅有待处理任务时每约 10 分钟唤起一次巡检，同一轮按群处理。OpenBot、已授权的微信账号及其设备须在线。
- 服务端从缓存目录加载 after-sales-openbot.bin。用 protectAfterSalesConfig 和项目的集成密钥加密。配置含 enabled、revision、url、secret、workerKey 及 routes。每个路由包含 id、name、chat、sender，可选 senderKey。不得把实际群名、收件信息、密钥、临时链接或真实配置提交到 Git。更换路由时更换 revision，旧任务和旧附件不能转给新群。
- Windows 专用客户端为 scripts/after-sales-wechat-worker.mjs。与独立连接密钥的 Windows DPAPI 凭据 dispatch.xml、路由表 routes.json 和操作规程 RUNBOOK.md 同目录运行。只能领取当前授权任务。用签名请求领取文字和逐张图片，普通文件用单独的 24 小时链接。原图下载副本仅保留用于发送，超过一天后在下一次运行时自动清除。请将此工作目录限定在该服务用户下。
- 微信文字和每张图均需明确可见的独立任务回执。未确认或部分成功时记录待核实，禁止自动重发。OpenBot 接收成功不等于群聊可见。发生回执缺失时先核对群历史，再人工处理遗漏内容，不能重新提交整单代替重试。
- 管理员可读 GET /api/after-sales/openbot/status 查看待发送、待巡检、待核实数量及最近联机时间。工作端专用 POST /api/after-sales/openbot/worker 不接受用户登录凭证替代签名。文件口令位于链接片段，由用户点击后单独 POST 验证。链接有效期内持有者能读取对应单个文件，请勿转发。
- 运行 node scripts/after-sales-openbot-test.mjs、node scripts/after-sales-openbot-http-test.mjs、node scripts/after-sales-test.mjs、node scripts/feedback-openbot-test.mjs。测试不得向生产群发送消息。
