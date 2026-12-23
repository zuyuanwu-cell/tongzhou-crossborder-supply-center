import React from "react";
import { Check, Download, FileSpreadsheet, ImagePlus, LoaderCircle, Search, X } from "lucide-react";
import { createAfterSalesTicket, fetchAfterSalesDrafts, saveAfterSalesDraft, syncAfterSalesOrder, uploadAfterSalesFile } from "./api";
import { groupOrders, ImportGroup, matchOrder, responsibilityFor } from "./after-sales-import";
import { readAfterSalesWorkbook } from "./after-sales-workbook";

type Mode = "draft" | "submit";
const describe = (error: unknown) => error instanceof Error ? error.message : "操作失败，请稍后重试";
const yuan = (value?: number) => value == null ? "—" : "¥" + value.toFixed(2);
const canSave = (group: ImportGroup) => Boolean(group.input && !group.error && !group.result);
const canSubmit = (group: ImportGroup) => canSave(group) && !group.pending.length && group.files.length > 0;
const issue = (group: ImportGroup) => group.error || group.pending.join("、");

function exportIssues(groups: ImportGroup[]) {
  const quote = (value: string) => '"' + (/^[=+@\-\t\r]/.test(value.trimStart()) ? "'" : "") + value.replaceAll('"', '""') + '"';
  const rows = [["Excel 行号", "平台后台订单号", "处理结果", "原因"]];
  for (const g of groups.filter(issue)) {
    rows.push([g.rows.map((r) => r.line).join("、"), "'" + g.number, g.result || "未导入", issue(g)]);
  }
  const url = URL.createObjectURL(new Blob(["\uFEFF", rows.map((r) => r.map(quote).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "售后导入问题明细.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Photo({ file }: { file: File }) {
  const [url, setUrl] = React.useState("");
  React.useEffect(() => {
    const src = URL.createObjectURL(file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  return <figure>{url && <img src={url} alt={file.name} />}<figcaption>{file.name}</figcaption></figure>;
}

function Detail({ group }: { group: ImportGroup }) {
  const input = group.input!;
  return <td colSpan={7}><div className="asi-detail">
    <section><b>受影响商品</b>{input.originalItems.filter((item) => item.affectedQty).map((item) =>
      <span key={item.sku}>{item.sku} × {item.affectedQty}　单价 {yuan(item.unitCostCny)}</span>)}
      <span>{input.secondaryReason} · {responsibilityFor(input.primaryReason, input.secondaryReason).label}</span>
      {input.order.operationFee?.status === "confirmed" && <span>仓库实收操作费 {yuan(input.order.packagingFeeCny ?? 0)} · {input.order.operationFee.orderNo}</span>}
      <span>额外承担 {yuan(input.additionalLiabilityCny)} · 客户补回 {yuan(input.customerRecoveryCny)}</span>
      {input.adjustmentReason && <span>{input.adjustmentReason}</span>}
      {input.operatorRemark && <span>备注　{input.operatorRemark}</span>}
    </section>
    <section><b>{input.needsReissue ? "补发商品及收件信息" : "无需补发"}</b>
      {input.reissueItems.map((item) => <span key={item.sku}>{item.sku} × {item.quantity}</span>)}
      {input.needsReissue && <span>{input.customer.recipientInfo || "待补收件信息"}</span>}
    </section>
    <div className="asi-photos">{group.files.map((file) => <Photo key={file.name} file={file} />)}</div>
  </div></td>;
}

export function AfterSalesImport({ teamId, onClose, onChanged }: {
  teamId: string; onClose: () => void; onChanged: () => void;
}) {
  const dialog = React.useRef<HTMLDialogElement>(null);
  const stop = React.useRef(false);
  const writing = React.useRef(false);
  const [book, setBook] = React.useState<File>();
  const [pictures, setPictures] = React.useState<File[]>([]);
  const [groups, setGroups] = React.useState<ImportGroup[]>([]);
  const [unused, setUnused] = React.useState<File[]>([]);
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState("");
  const [confirm, setConfirm] = React.useState<Mode>();
  const [expanded, setExpanded] = React.useState<number>();
  const [issuesOnly, setIssuesOnly] = React.useState(false);
  const [unchecked, setUnchecked] = React.useState(new Set<string>());
  const eligible = groups.filter(canSave);
  const drafts = eligible.filter((g) => !unchecked.has(g.number));
  const ready = drafts.filter(canSubmit);
  const problems = groups.filter(issue);
  const locked = Boolean(busy || confirm);
  const pending = eligible.filter((g) => !canSubmit(g)).length;
  const saved = groups.filter((g) => g.result).length;
  React.useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => { stop.current = true; element.close(); };
  }, []);

  function reset() {
    setUnchecked(new Set());
    setGroups([]); setMessage(""); setError(""); setUnused([]); setExpanded(undefined); setIssuesOnly(false);
  }

  async function preview() {
    if (!book || locked) return;
    reset();
    stop.current = false;
    setBusy("读取模板");
    try {
      const rows = await readAfterSalesWorkbook(book);
      const existing = (await fetchAfterSalesDrafts()).drafts;
      const parsed = groupOrders(rows, pictures, new Set(existing.map((d) => d.orderNumber)));
      const list = parsed.groups;
      let cursor = 0, done = 0;
      async function worker() {
        while (!stop.current && cursor < list.length) {
          const i = cursor++;
          const group = list[i];
          if (!group.error) {
            try {
              for (const file of group.files) {
                try {
                  const bitmap = await createImageBitmap(file, { resizeWidth: 64 });
                  bitmap.close();
                } catch { throw new Error("无法读取图片，请检查 " + file.name); }
              }
              const response = await syncAfterSalesOrder(group.number, AbortSignal.timeout(45000));
              list[i] = matchOrder(group, response, teamId);
            } catch (e) {
              group.error = e instanceof DOMException && e.name === "TimeoutError" ? "同步超时，请重新校验" : describe(e);
            }
          }
          setBusy("核对原单 " + (++done) + " / " + list.length);
        }
      }
      setBusy("核对原单 0 / " + list.length);
      await Promise.all([worker(), worker()]);
      if (stop.current) { setMessage("已停止校验，未写入数据。"); return; }
      setUnused(parsed.unused);
      setGroups(list);
    } catch (e) {
      setError(describe(e));
    } finally { setBusy(""); }
  }

  async function write(mode: Mode) {
    if (writing.current || busy) return;
    writing.current = true;
    stop.current = false;
    setConfirm(undefined); setMessage(""); setError(""); setIssuesOnly(false);
    const selected = mode === "draft" ? drafts : ready;
    let done = 0, failed = 0;
    const next = [...groups];
    try {
      for (const g of selected) {
        if (stop.current) break;
        setBusy((mode === "draft" ? "保存草稿 " : "提交仓库 ") + (done + failed + 1) + " / " + selected.length);
        const index = groups.indexOf(g);
        try {
          const evidenceIds: string[] = [];
          for (const file of g.files) {
            const { upload } = await uploadAfterSalesFile(file, "evidence");
            if (!upload?.mimeType.startsWith("image/")) throw new Error("图片凭证上传失败");
            evidenceIds.push(upload.id);
          }
          const input = { ...g.input!, evidenceIds };
          let result: string;
          if (mode === "draft") {
            const response = await saveAfterSalesDraft({ ...input, orderNumber: g.number });
            result = "已存草稿 " + response.draft.id;
          } else {
            const response = await createAfterSalesTicket(input);
            result = "已提交 " + response.ticket.id + (response.notification?.status === "failed" ? "（通知失败）" : "");
          }
          next[index] = { ...g, result };
          done++;
        } catch (e) {
          next[index] = { ...g, error: describe(e) + "。请核实后重新校验" };
          failed++;
        }
        setGroups([...next]);
      }
      setMessage((mode === "draft" ? "已存草稿 " : "已提交 ") + done + " 单，失败 " + failed + " 单，未处理 " + (selected.length - done - failed) + " 单。");
    } finally {
      writing.current = false; setBusy(""); onChanged();
    }
  }

  return <dialog className="asi" ref={dialog} aria-labelledby="asi-title" onCancel={(e) => { e.preventDefault(); if (!busy) confirm ? setConfirm(undefined) : onClose(); }}>
    <header><div><h2 id="asi-title">批量导入售后单</h2><p>先核对原单和图片，确认后才会上传凭证并写入数据。</p></div>
      <button aria-label="关闭批量导入" disabled={Boolean(busy)} onClick={onClose}><X size={19} /></button></header>
    <div className="asi-body">
      <div className="asi-actions">
        <a download="海外仓售后批量导入模板.xlsx" href="/templates/after-sales-import-v1.xlsx"><Download size={16} />下载模板</a>
        <label><FileSpreadsheet size={17} /><span>{book?.name || "选择 Excel"}</span><input type="file" aria-label="选择 Excel" disabled={locked} accept=".xlsx"
          onChange={(e) => { if (e.target.files?.[0]) { reset(); setPictures([]); setBook(e.target.files[0]); } e.target.value = ""; }} /></label>
        <label><ImagePlus size={17} /><span>{pictures.length ? "已选 " + pictures.length + " 张 · 重新选择" : "批量选择图片"}</span><input type="file" aria-label="批量选择图片" disabled={locked} accept=".png,.jpeg,.jpg,.gif,.webp" multiple
          onChange={(e) => { if (e.target.files?.length) { reset(); setPictures(Array.from(e.target.files)); } e.target.value = ""; }} /></label>
        <button className="asi-primary" disabled={!book || locked} onClick={() => void preview()}><Search size={16} />{groups.length ? "重新校验" : "校验并预览"}</button>
      </div>
      <p className="asi-help">每批最多 200 行，Excel ≤ 5 MB。同一订单多个 SKU 请分行填写。<br />
        <b>每单至少一张图片</b>，可用「订单号.jpg」自动配图，或在 F 列填写文件名，多张用「；」分隔。每张 ≤ 8 MB，每单最多 8 张。</p>
      {busy && <div className="asi-progress" role="status"><LoaderCircle className="spinning" size={17} />{busy}
        <button onClick={(e) => { stop.current = true; e.currentTarget.disabled = true; }}>处理完当前单后停止</button></div>}
      {error && <div className="asi-warning" role="alert">{error}</div>}
      {message && <div className="asi-progress" role="status"><Check size={17} />{message}</div>}
      {unused.length > 0 && <p className="asi-warning">未匹配的 {unused.length} 张图片不会上传。{unused.slice(0, 6).map((file) => file.name).join("、")}{unused.length > 6 && "…"}</p>}
      {groups.length > 0 && <>
        <div className="asi-summary"><b>共 {groups.length} 单</b><span>可提交 {eligible.length - pending}</span><span>仅可存草稿 {pending}</span><span>异常 {groups.length - eligible.length - saved}</span>
          {saved > 0 && <span>已处理 {saved}</span>}
          {problems.length > 0 && <><button onClick={() => setIssuesOnly(!issuesOnly)}>{issuesOnly ? "查看全部" : "只看问题"}</button>
            <button onClick={() => exportIssues(groups)}><Download size={14} />问题明细</button></>}</div>
        <div className="asi-table"><table><thead><tr><th><input type="checkbox" aria-label="全选可导入订单" disabled={locked || issuesOnly || !eligible.length}
          checked={eligible.length > 0 && drafts.length === eligible.length}
          ref={(el) => { if (el) el.indeterminate = drafts.length > 0 && drafts.length < eligible.length; }}
          onChange={(e) => setUnchecked(new Set(e.target.checked ? [] : eligible.map((g) => g.number)))} />行号</th><th>订单号 / 店铺</th><th>仓库 / 原单来源</th><th>分类 / 受影响数量</th><th>图片</th><th>仓库承担</th><th>校验与处理结果</th></tr></thead>
          <tbody>{(issuesOnly ? problems : groups).map((g) => {
            const line = g.rows[0].line;
            const count = g.input?.originalItems.reduce((n, item) => n + item.affectedQty, 0);
            return <React.Fragment key={line}><tr>
              <td><input type="checkbox" aria-label={"选择订单 " + g.number} disabled={!canSave(g) || locked || issuesOnly}
                checked={canSave(g) && !unchecked.has(g.number)}
                onChange={(e) => {
                  const next = new Set(unchecked);
                  if (e.target.checked) next.delete(g.number); else next.add(g.number);
                  setUnchecked(next);
                }} />{g.rows.map((r) => r.line).join("、")}</td>
              <td><b>{g.number || "缺少订单号"}</b><small>{g.input?.order.shopAlias}</small></td>
              <td>{g.input?.warehouseName || "—"}<small>{g.source && (g.source.startsWith("warehouse_wms") ? "仓库 WMS" : "妙手")}</small></td>
              <td>{g.rows[0].cells[1]}<small>{count != null && count + " 件"}</small></td>
              <td>{g.files.length} 张</td><td>{yuan(g.amount)}</td>
              <td><strong className={g.error ? "asi-error" : g.pending.length ? "asi-pending" : "asi-ok"}>{g.result || issue(g) || "可提交"}</strong>
                {g.result && issue(g) && <small>{issue(g)}</small>}
                {g.input && <button className="asi-link" aria-expanded={expanded === line} onClick={() => setExpanded(expanded === line ? undefined : line)}>{expanded === line ? "收起" : "查看详情"}</button>}
              </td></tr>
              {expanded === line && g.input && <tr><Detail group={g} /></tr>}</React.Fragment>;
          })}</tbody></table></div>
      </>}
    </div>
    <footer>{confirm ? <>
      <p>{confirm === "draft" ? "确认保存 " + drafts.length + " 单到个人草稿箱？不会通知仓库。"
        : "确认将 " + ready.length + " 单提交仓库？预计仓库承担 " + yuan(ready.reduce((sum, g) => sum + (g.amount || 0), 0)) + "，其余订单跳过。将按现有设置通知仓库和团队。"}</p>
      <button onClick={() => setConfirm(undefined)}>返回检查</button>
      <button className="asi-primary" onClick={() => void write(confirm)}>{confirm === "draft" ? "确认保存" : "确认提交"}</button>
    </> : <>
      <p>{issuesOnly ? "只看问题时暂停批量操作，请先查看全部。" : "存草稿不会通知仓库。正式提交仅处理校验通过且有图的订单。"}</p>
      <button disabled={!drafts.length || locked || issuesOnly} onClick={() => setConfirm("draft")}>存入草稿箱（{drafts.length}）</button>
      <button className="asi-primary" disabled={!ready.length || locked || issuesOnly} onClick={() => setConfirm("submit")}>提交给仓库（{ready.length}）</button>
    </>}</footer>
  </dialog>;
}
