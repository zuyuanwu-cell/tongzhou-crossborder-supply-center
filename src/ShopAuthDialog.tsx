import { useEffect, useRef, useState, type FormEvent } from "react";
import { Download, X } from "lucide-react";
import type { ShopIdentity } from "./api";
import {
  shopAuth,
  type AuthBatch,
  type AuthInput,
  type AuthList,
  type AuthPreview,
  type AuthRow,
  type Platform,
} from "./shop-auth-api";
import { platformLabel } from "./ShopAuthOverview";

export type Editor = { type: "bulk" } | { type: "single"; row?: AuthRow };
type Props = {
  editor: Editor;
  data: AuthList;
  shops: ShopIdentity[];
  close: () => void;
  save: (fresh: AuthList) => void;
};

async function readFile(file: File) {
  if (!file?.size || file.size > 1024 * 1024 || !/\.(xlsx|csv)$/i.test(file.name)) {
    throw new Error("请选择不超过 1 MiB 的 Excel（.xlsx）或 CSV 文件。");
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("无法读取文件，请重新选择。"));
    reader.readAsDataURL(file);
  });
}

function cancel(ticket: string) {
  if (ticket) void shopAuth.cancel(ticket).catch(() => {});
}

export default function ShopAuthDialog({ editor, data, shops, close, save }: Props) {
  const bulk = editor.type === "bulk";
  const row = bulk ? undefined : editor.row;
  const existing = row?.status === "active" || row?.status === "paused";
  const [platform, setPlatform] = useState<Platform>(row?.platform || "ozon");
  const [register, setRegister] = useState(false);
  const [source, setSource] = useState(existing ? "keep" : "manual");
  const [preview, show] = useState<AuthPreview>();
  const [selected, choose] = useState(new Set<number>());
  const [linkOK, checkLink] = useState(false);
  const [adOK, checkAd] = useState(false);
  const [loading, wait] = useState(false);
  const [saving, lock] = useState(false);
  const [error, fail] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  const ticket = useRef("");
  const live = useRef(false);
  useEffect(() => {
    const el = modal.current!;
    el.showModal();
    live.current = true;
    return () => {
      live.current = false;
      cancel(ticket.current);
      el.close();
    };
  }, []);
  const linkedCodes = new Set(data.rows.map((r) => r.shopCode));
  const choices = shops.filter(
    (s) =>
      s.status !== "history" &&
      (platform === "ozon" ? /^ozon$/i : /^(wildberries|wb)$/i).test(s.platform.replace(/[\s_-]/g, "")),
  );
  const legacy = data.legacy.filter((l) => l.enabled && (!row?.sellerId || l.clientId === row.sellerId));
  const needWB = platform === "wb" && !register && (bulk || source !== "keep");
  const ready = preview?.rows.filter((r) => !r.error && !r.pending) || [];
  const needsLink = ready.some((r) => selected.has(r.index) && r.linking);
  const hasAds = ready.some((r) => selected.has(r.index) && r.adClientId);
  const active = !!preview && !preview.done && !error;
  function back() {
    cancel(ticket.current);
    ticket.current = "";
    fail("");
    show(undefined);
    checkAd(false);
    checkLink(false);
    choose(new Set());
  }
  async function template() {
    fail("");
    wait(true);
    try {
      const { base64 } = await shopAuth.template(platform);
      if (!live.current) return;
      const bytes = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
      const href = URL.createObjectURL(
        new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      );
      const a = document.createElement("a");
      a.href = href;
      a.download = platformLabel[platform] + "店铺授权模板.xlsx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (e) {
      fail(e instanceof Error ? e.message : "下载失败，请重试");
    } finally {
      wait(false);
    }
  }
  async function start(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    const element = e.currentTarget;
    const form = new FormData(element);
    const field = (key: string) => String(form.get(key) || "").trim();
    const batch: AuthBatch = { wbConfirmed: form.has("wbConfirmed") };
    fail("");
    wait(true);
    try {
      if (bulk) {
        const file = form.get("file") as File;
        batch.file = { platform, fileName: file.name, base64: await readFile(file) };
      } else {
        const input: AuthInput = {
          platform,
          code: field("code"),
          name: field("name"),
          shopCode: field("shopCode"),
          id: row?.id,
          version: row?.version,
          registerOnly: register,
        };
        if (!register && platform === "ozon") {
          if (source === "legacy") input.legacyId = field("legacyId");
          if (source === "manual") {
            input.apiKey = field("apiKey");
            input.clientId = field("clientId");
          }
          input.adClientId = field("adClientId");
          input.adSecret = field("adSecret");
          if (!!input.adSecret !== !!input.adClientId) throw new Error("广告账号和密钥需要同时填写。");
        }
        if (needWB) {
          input.tokenType = field("tokenType") as AuthInput["tokenType"];
          input.token = field("token");
        }
        batch.rows = [input];
      }
      if (!live.current) return;
      let next = await shopAuth.preview(batch);
      if (!live.current) {
        cancel(next.ticket);
        return;
      }
      // Preserve non-sensitive fields for corrections, never repopulate secrets.
      for (const input of element.querySelectorAll<HTMLInputElement>('input[type="password"],input[type="file"]'))
        input.value = "";
      ticket.current = next.ticket;
      show(next);
      while (!next.done) {
        await new Promise((resolve) => setTimeout(resolve, 900));
        if (!live.current || !ticket.current) return;
        next = await shopAuth.poll(ticket.current);
        if (!live.current || !ticket.current) return;
        show(next);
      }
      choose(
        new Set(
          next.rows.filter((r) => !r.error && !r.pending && (!!row || r.action !== "更新授权")).map((r) => r.index),
        ),
      );
    } catch (e) {
      fail(e instanceof Error ? e.message : "授权预览失败，请重试。");
    } finally {
      wait(false);
    }
  }
  async function confirm() {
    if (!preview?.done || !selected.size || saving || (hasAds && !adOK) || (needsLink && !linkOK)) return;
    lock(true);
    fail("");
    try {
      const list = await shopAuth.confirm(preview.ticket, [...selected], adOK, linkOK);
      ticket.current = "";
      if (live.current) save(list);
    } catch (e) {
      fail(e instanceof Error ? e.message : "保存失败，请重新预览。");
    } finally {
      lock(false);
    }
  }
  return (
    <dialog
      ref={modal}
      className="sa-dialog"
      aria-labelledby="sa-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) close();
      }}
    >
      <div className="sa-row">
        <h2 id="sa-dialog-title">
          {preview ? "核对授权信息" : bulk ? "批量导入授权" : row ? "配置店铺授权" : "新增店铺授权"}
        </h2>
        <button type="button" className="sa-close" aria-label="关闭授权窗口" disabled={saving} onClick={close}>
          <X size={18} />
        </button>
      </div>
      <form id="sa-form" hidden={!!preview} autoComplete="off" onSubmit={start}>
        <fieldset disabled={loading || !!preview}>
          {row ? (
            <b>
              {platformLabel[platform]} · {row.code}
            </b>
          ) : (
            <div className="sa-choices">
              {(["ozon", "wb"] as const).map((p) => (
                <button
                  type="button"
                  aria-pressed={p === platform}
                  key={p}
                  onClick={() => {
                    setPlatform(p);
                    setSource("manual");
                    fail("");
                  }}
                >
                  {platformLabel[p]}
                </button>
              ))}
              {!bulk && (
                <label className="sa-check">
                  <input type="checkbox" checked={register} onChange={(e) => setRegister(e.target.checked)} />
                  仅登记店铺
                </label>
              )}
            </div>
          )}
          {bulk ? (
            <div key={platform} className="sa-file">
              <button type="button" className="ghost-button" onClick={() => void template()}>
                <Download size={15} />
                下载 {platformLabel[platform]} 模板
              </button>
              <label>
                选择授权文件
                <input type="file" name="file" accept=".xlsx,.csv" required />
              </label>
              <small>
                支持 .xlsx 或相同表头的 CSV，限 50 行、1 MiB。相同平台和店铺编号将更新已有记录。文件含密钥，请勿转发。
              </small>
            </div>
          ) : (
            <>
              <div className="sa-pair">
                <label>
                  店铺编号
                  <input
                    name="code"
                    required
                    maxLength={80}
                    defaultValue={row?.code}
                    readOnly={!!row}
                    placeholder={"例如 TZ-" + platform.toUpperCase() + "-001"}
                  />
                </label>
                <label>
                  自定义名称（选填）
                  <input name="name" maxLength={160} defaultValue={row?.name} placeholder="保留运营使用的名称" />
                </label>
              </div>
              <label>
                中台店铺档案（选填）
                {row?.shopCode ? (
                  <input readOnly value={row.shopCode} name="shopCode" />
                ) : (
                  <select name="shopCode" key={platform} defaultValue="">
                    <option value="">暂不关联</option>
                    {choices.map((s) => (
                      <option value={s.code} key={s.id} disabled={linkedCodes.has(s.code)}>
                        {s.name} · {s.code} · {s.project || "未分组"}
                        {linkedCodes.has(s.code) ? "（已关联）" : ""}
                      </option>
                    ))}
                  </select>
                )}
              </label>
              {register ? (
                <small>仅保存编号和所选档案。不会调用平台接口，稍后可补充授权。</small>
              ) : (
                <>
                  <label>
                    卖家授权
                    <select value={source} onChange={(e) => setSource(e.target.value)}>
                      {existing && <option value="keep">保留现有授权 · {row.sellerId}</option>}
                      <option value="manual">{platform === "wb" ? "填写 WB 令牌" : "填写卖家密钥"}</option>
                      {platform === "ozon" && (
                        <option value="legacy" disabled={!legacy.length}>
                          引用已有 Ozon 履约连接{legacy.length ? "" : "（暂无可用）"}
                        </option>
                      )}
                    </select>
                  </label>
                  {platform === "ozon" ? (
                    <>
                      {source === "legacy" && (
                        <label>
                          履约连接
                          <select name="legacyId" required defaultValue="">
                            <option value="" disabled>
                              选择已有连接
                            </option>
                            {legacy.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.name} · {l.clientId}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      {source === "manual" && (
                        <div className="sa-pair">
                          <label>
                            卖家 Client ID
                            <input
                              name="clientId"
                              required
                              defaultValue={row?.sellerId}
                              readOnly={!!row?.sellerId}
                              maxLength={160}
                            />
                          </label>
                          <label>
                            卖家 API Key
                            <input
                              name="apiKey"
                              type="password"
                              required
                              autoComplete="new-password"
                              maxLength={4096}
                            />
                          </label>
                        </div>
                      )}
                      <details>
                        <summary>广告授权 · Performance API（选填）</summary>
                        <small>
                          {row?.adClientId
                            ? "已绑定 " + row.adClientId + "。两项留空保留原授权。"
                            : "广告与卖家密钥分开配置，两项须同时填写。"}
                        </small>
                        <div className="sa-pair">
                          <label>
                            广告 Client ID
                            <input name="adClientId" maxLength={160} placeholder={row?.adClientId} />
                          </label>
                          <label>
                            广告 Client Secret
                            <input type="password" name="adSecret" autoComplete="new-password" maxLength={4096} />
                          </label>
                        </div>
                      </details>
                    </>
                  ) : (
                    needWB && (
                      <div className="sa-pair">
                        <label>
                          令牌类型
                          <select name="tokenType" required defaultValue="">
                            <option value="" disabled>
                              按实际签发类型选择
                            </option>
                            <option value="personal">个人</option>
                            <option value="service">服务</option>
                            <option value="basic">基础</option>
                          </select>
                        </label>
                        <label>
                          WB Token
                          <input type="password" name="token" autoComplete="new-password" required maxLength={8192} />
                        </label>
                      </div>
                    )
                  )}
                </>
              )}
            </>
          )}
          {needWB && (
            <div className="sa-tip">
              <small>
                个人令牌限卖家自有程序及自有或租赁设施，不可交给第三方。服务令牌限指定服务，基础令牌权限有限。
              </small>
              <label className="sa-check">
                <input type="checkbox" name="wbConfirmed" required />
                已核对 WB 令牌的主体和适用范围，允许在此部署使用
              </label>
            </div>
          )}
          {!register && <small>请使用只读权限。预览会验证新凭据，密钥不会回显。确认后才保存。</small>}
        </fieldset>
      </form>
      {preview && (
        <div className="sa-preview">
          <p role="status">
            {active
              ? `正在验证 · ${preview.rows.filter((r) => !r.pending).length} / ${preview.rows.length}`
              : preview.done
                ? `共 ${preview.rows.length} 家，可保存 ${ready.length} 家，已选 ${selected.size} 家`
                : "验证中断，请返回重试"}
          </p>
          {ready.some((r) => r.action === "更新授权") && (
            <small className="sa-tip">
              {!row && "请勾选需要更新的已有店铺。"}
              同平台、同编号将更新原记录，空白字段保留原配置。已绑定的档案和卖家身份不会更换。
            </small>
          )}
          {preview.done && ready.length > 1 && (
            <label className="sa-check">
              <input
                type="checkbox"
                disabled={saving}
                checked={ready.length === selected.size}
                onChange={(e) => {
                  checkAd(false);
                  checkLink(false);
                  choose(new Set(e.target.checked ? ready.map((r) => r.index) : []));
                }}
              />
              全选可保存的店铺
            </label>
          )}
          {preview.rows.map((r) => (
            <div className="sa-preview-row" key={r.index}>
              <input
                type="checkbox"
                checked={selected.has(r.index)}
                aria-label={"确认 " + r.code}
                disabled={!preview.done || saving || !!r.error || r.pending}
                onChange={(e) => {
                  const next = new Set(selected);
                  if (e.target.checked) next.add(r.index);
                  else next.delete(r.index);
                  checkAd(false);
                  checkLink(false);
                  choose(next);
                }}
              />
              <div>
                <b>
                  {bulk && `第 ${r.index + 1} 条 · `}
                  {platformLabel[r.platform]} · {r.code} {r.name !== r.code && r.name}
                </b>
                {r.code && (
                  <small>
                    {r.shopCode
                      ? "关联档案 " + r.shopCode + " · " + (shops.find((s) => s.code === r.shopCode)?.name || "")
                      : "未关联档案"}
                  </small>
                )}
                {r.sellerId && (
                  <small>
                    卖家 · {r.sellerName} {r.sellerId}
                  </small>
                )}
                {r.expiresAt && <small>到期 · {new Date(r.expiresAt).toLocaleString("zh-CN")}</small>}
                {r.adClientId && <small>广告 · {r.adClientId}</small>}
                {r.warning && <small data-tone="warning">{r.warning}</small>}
                {r.error && <small data-tone="danger">{r.error}</small>}
              </div>
              <b>{r.pending ? "验证中" : r.error ? "未通过" : r.action}</b>
            </div>
          ))}
          {needsLink && (
            <label className="sa-check sa-tip">
              <input type="checkbox" disabled={saving} checked={linkOK} onChange={(e) => checkLink(e.target.checked)} />
              我已逐项核对所选店铺与中台档案。关联后，档案负责人可看到该店的授权提醒。
            </label>
          )}
          {hasAds && (
            <label className="sa-check sa-tip">
              <input type="checkbox" disabled={saving} checked={adOK} onChange={(e) => checkAd(e.target.checked)} />
              广告验证仅确认能签发短期令牌。我已手工核对广告账户与卖家归属一致。
            </label>
          )}
        </div>
      )}
      {error && (
        <p className="notice danger" role="alert">
          {error}
        </p>
      )}
      <div className="sa-row sa-end">
        <button type="button" className="ghost-button" disabled={saving} onClick={close}>
          取消
        </button>
        {preview ? (
          <>
            {!active && (
              <button type="button" className="ghost-button" disabled={saving} onClick={back}>
                返回修改
              </button>
            )}
            <button
              type="button"
              className="sa-primary"
              disabled={saving || !preview.done || !selected.size || (hasAds && !adOK) || (needsLink && !linkOK)}
              onClick={() => void confirm()}
            >
              {saving ? "保存中…" : "确认保存"}
              {bulk && `（${selected.size}）`}
            </button>
          </>
        ) : (
          <button className="sa-primary" type="submit" form="sa-form" disabled={loading}>
            {loading ? "处理中…" : register ? "预览登记" : "验证并预览"}
          </button>
        )}
      </div>
    </dialog>
  );
}
