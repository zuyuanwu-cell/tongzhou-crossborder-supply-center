# Ozon / WB 第一期交接 · 仅验证四家真实店铺

**交给本地 Codex 的任务**　检出 `codex/ru-shop-authorization`，先跑隔离回归，再从获准使用凭据的本地设备逐店核对 Ozon 两家、WB 两家。交付下表的脱敏结果及阻塞项，到此停止。未提供凭据的店铺标为未测。不要合并、推送、发布、切换前端、登录生产服务器、启动连接真实数据的中台或修改任何真实授权、档案、订单、绑定及权限。

功能提交 [ae86eee](https://github.com/zuyuanwu-cell/tongzhou-crossborder-supply-center/commit/ae86eee80311dc71e0a6eaf4a1c75dff9530c20a)，父提交为 P4 `14649fa`。页面、权限及数据约束见[一期操作说明](shop-authorization-phase1.md)。云端只做过模拟接口及隔离回归，四家真实店铺均未核验。

## 1. 用独立工作树取代码

交接时 GitHub `main` 为 `03c3731`，早于 P4。只需在开发机的仓库中执行以下命令，选择空闲的新目录。保留原工作区及本地最新业务版本。

```sh
git status --short --branch
git fetch origin refs/heads/codex/ru-shop-authorization:refs/remotes/origin/codex/ru-shop-authorization
git worktree add --detach ../verify-ru-phase1 origin/codex/ru-shop-authorization
cd ../verify-ru-phase1
git rev-parse HEAD
git status --short
git merge-base --is-ancestor ae86eee80311dc71e0a6eaf4a1c75dff9530c20a HEAD
git diff --stat 14649fa..HEAD
git diff --exit-code ae86eee -- server/shop-auth-probe.js
```

检查命令失败、工作树有改动或核验模块有差异时先查明原因。不要将整条分支覆盖到本地最新版。今后如需集成，在已包含 P4 或等效功能的开发分支上单独评审 `ae86eee`。重点核对 `server/server.js`、店铺管理、工作台及接口类型。旧 Ozon 履约仅校正了测试断言，保留原履约实现。

## 2. 先用模拟数据回归

使用 Node.js 24，独立开发目录中按锁文件安装依赖。此时不提供真实凭据、生产环境文件、主密钥、数据库或缓存目录。脚本使用模拟数据，HTTP 测试自行拉起并关闭隔离测试服务。

```sh
(
set -e
npm ci
for suite in shop-auth-probe shop-auth-file shop-authorizations shop-auth-http \
  ozon-integration ozon-integration-db ozon-server-boot shop-identity shop-directory \
  shop-links shop-repair shop-governance shop-observation shop-safety shop-daily-report \
  access-control business-permissions business-write-permissions
do
  node "scripts/$suite-test.mjs"
  echo "$suite OK"
done
./node_modules/.bin/tsc --noEmit --pretty false
)
```

确认 18 项及类型检查全部通过。用模拟数据验证批量导入、重复卖家拦截、过期和 24 小时 / 7 天 / 30 天提醒、权限隔离及原履约数据不变。真实试点不改系统时钟，不用真实密钥制作导入文件。若测试失败先报告，不带真实凭据排错。

## 3. 四家逐一核验

| 代号 | 选店建议 | 事先在卖家后台独立确认 |
|---|---|---|
| OZ-A | 已接入 Ozon 履约的店 | 卖家 Client-Id、公司名、密钥到期日。使用店主提供的最小权限卖家密钥，不读取或替换履约连接 |
| OZ-B | 另一卖家，优先选未接履约或临近到期的店 | 同上。不要用广告 Client ID 代替卖家 Client-Id |
| WB-A | 已确认归属的正式店 | 卖家 sid、平台卖家名、令牌类型、有效期及只读权限 |
| WB-B | 不同 sid 的另一正式店 | 同上。可优先选有改名记录的店，以平台 sid 识别 |

在现有权限内选店。WB 需确认令牌主体和部署方式，个人令牌仅用于卖家自有程序和自有或租用设施，服务令牌须匹配指定服务。条件不明、非只读或无合规凭据就记录阻塞，不新建密钥、不扩权。Ozon 广告不在本次四店卖家核验范围内，广告归属仍需人工确认。

只调用 [probeShopAuth](../server/shop-auth-probe.js)，无需数据库或中台主密钥。Ozon 每店最多两次 POST，分别访问 `https://api-seller.ozon.ru/v1/seller/info` 和 `/v1/roles`。WB 每店一次 GET，访问 `https://common-api.wildberries.ru/api/v1/seller-info`。四家最多六次请求，串行且不自动重试。平台可能记录访问并消耗配额。

**不要点击「验证所选」「重新核验」或调用 `verify`**，该操作会写入状态和审计。也不要执行 `confirm`、换钥、撤销、关联、原履约测试或同步，不调用广告、订单、库存、财务和报表接口。

### 可直接使用的本地核验示例

在同一独立工作树根目录，用可信的本地交互终端执行下面的 Bash 命令。需 Python 3 和 Node.js 24。关闭终端录制、调试抓包和请求日志。所有输入由授权人本地隐藏键入，凭据只通过匿名管道传给核验进程。不要把真实值粘贴进聊天、命令行、脚本、环境文件或版本库。没有安全终端时停止，不要改成明文输入。若已有受控密钥管理器，本地 Codex 可按同一输入结构在内存中传值。

```bash
python3 -I -B - <<'PY'
import getpass, json, os, subprocess, warnings
warnings.simplefilter("error", getpass.GetPassWarning)
def ask(label):
    return getpass.getpass(label + "（隐藏输入） ").strip()
js = r"""
import { probeShopAuth, ProbeError } from "./server/shop-auth-probe.js";
import { readFileSync } from "node:fs";
const { input, expectedId, expectedName } = JSON.parse(readFileSync(0, "utf8"));
try {
  if (input.platform === "wb") {
    const c = JSON.parse(Buffer.from(input.token.split(".")[1], "base64url"));
    if (!Number.isSafeInteger(c.s) || !(c.s & (1 << 30)) ||
        !["basic","personal","service"].includes(input.tokenType) ||
        ({1:"basic",3:"personal",4:"service"})[c.acc] !== input.tokenType ||
        c.sid?.toLowerCase() !== expectedId.toLowerCase()) {
      throw new ProbeError("check_wb_input", "请复核 WB 主体、类型及只读标记");
    }
  }
  const { seller } = await probeShopAuth(input);
  console.log(JSON.stringify({
    idMatches: seller.id.toLowerCase() === expectedId.toLowerCase(),
    nameMatches: seller.name.normalize() === expectedName.normalize(),
    expiresUTC: seller.expiresAt || "未知",
    capabilities: seller.capabilities, warning: seller.warning || ""
  }));
} catch (e) {
  console.log(JSON.stringify({error: e instanceof ProbeError ? e.code : "check_input"}));
}
"""
seen = set()
for alias in ("OZ-A", "OZ-B", "WB-A", "WB-B"):
    platform = "ozon" if alias.startswith("OZ") else "wb"
    expected = ask(alias + " 后台卖家 ID，留空跳过")
    if not expected or (platform, expected.lower()) in seen:
        print(alias, "未测，缺少或重复身份")
        continue
    name = ask(alias + " 后台公司名或卖家名")
    if not name:
        print(alias, "未测，缺少预期名称")
        continue
    seen.add((platform, expected.lower()))
    data = {"platform": platform}
    if platform == "ozon":
        data.update(clientId=expected, apiKey=ask(alias + " 卖家 API Key"))
    else:
        data.update(tokenType=ask(alias + " basic / personal / service"), token=ask(alias + " 只读令牌"))
    if not all(data.values()):
        print(alias, "未测，凭据不完整")
        continue
    payload = json.dumps(dict(input=data, expectedId=expected, expectedName=name))
    result = subprocess.run(["node","--input-type=module","-e",js], input=payload,
                            text=True, capture_output=True, timeout=30, check=True,
                            env={"PATH": os.environ["PATH"]})
    outcome = json.loads(result.stdout)
    print(alias, outcome)
    if outcome.get("error") == "rate_limit":
        break
PY
```

## 4. 结果判定与回传

- Ozon 的返回 ID 来自用于鉴权的 Client-Id。即使 `idMatches` 为真，也要检查平台返回的公司名和后台主体。公司名可能不同于店铺展示名。卖家信息成功但角色接口 403 或缺少 `expires_at` 时，记录「身份已核对，期限未知」，不能填长期有效。
- WB 的令牌 sid、平台响应 sid 和事先提供的 sid 必须一致。期限由令牌 `exp` 秒转换为 UTC。令牌的声明权限和 Ozon 可识别方法仅供参考，不证明能拉取业务报表。
- 对照后台时统一时区。剩余时间小于等于零为过期，其后按 24 小时、7 天、30 天分档，超过 30 天为正常。核验被拒时不能推测到期时间。名称不一致需人工核实，不能自动改名或关联。
- `unauthorized` 核实密钥有效性，`forbidden` 核实权限，`invalid` 或 `check_wb_input` 复核类型和身份，`rate_limit` 停止本轮，`unavailable` 记录网络或字段兼容问题。不要打印上游原文，不重试其他业务接口。若意外写入或出现敏感信息，立即停止并报告影响范围，不自行删除数据或重置密钥。

仅在本地返回验证时间、检出 SHA、模拟回归结果及下表。缺失信息用「未知」或「未测」，不上传原始响应、店铺真名、完整 ID、令牌或截图。明确分开身份一致家数、期限已知家数和需复核家数。任何结果均不自动进入发布。

| 代号 | 身份与名称核对 | 到期 UTC / 与后台是否一致 | 提醒分档 | 声明权限 / 只读 | 结论与异常类别 |
|---|---|---|---|---|---|
| OZ-A | 未测 | — | — | — | — |
| OZ-B | 未测 | — | — | — | — |
| WB-A | 未测 | — | — | — | — |
| WB-B | 未测 | — | — | — | — |

确认只访问约定核验接口，未保存真实授权、未访问生产库、未修改原履约和绑定。此次不发布，无需生产回滚。
