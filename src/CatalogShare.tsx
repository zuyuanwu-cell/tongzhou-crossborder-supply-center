import React from "react";
import { ExternalLink, Link2, X } from "lucide-react";
import { resolveApiUrl, type CatalogProduct } from "./api";
import "./catalog-share.css";

type ShareLink = {
  id: string;
  label: string;
  createdBy: string;
  createdAt: number;
  expiresAt: number;
  status: "active" | "expired" | "revoked";
  showPrice: boolean;
  productCount: number;
  opens: number;
  lastOpenAt: number | null;
  visits?: { openedAt: number; source: string }[];
};

type SharedProduct = Pick<CatalogProduct, "id" | "sku" | "name" | "nameEn" | "brand" | "country" | "category" | "specification" | "unit" | "publicDescription" | "sellingPoints" | "sellingPointsEn" | "imageUrl" | "distributionPrice" | "distributionCurrency">;

type SharePayload = {
  label: string;
  expiresAt: number;
  showPrice: boolean;
  products: SharedProduct[];
  total: number;
  page: number;
  pageSize: number;
};

const adminPath = "/api/admin/catalog-shares";
const dateTime = (time: number) => new Date(time).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });
const productSku = (product: CatalogProduct) => (product.sku || product.skuNo || "").trim().toUpperCase();

async function shareRequest<T>(path: string, options: RequestInit = {}, admin = false): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body) headers.set("Content-Type", "application/json");
  if (admin) {
    const token = localStorage.getItem("tongzhou_auth_token");
    if (token) headers.set("Authorization", "Bearer " + token);
  }
  const response = await fetch(resolveApiUrl(path), { ...options, headers, credentials: "include", cache: "no-store" });
  const payload = await response.json();
  if (!response.ok) throw Object.assign(new Error(payload.message || "读取分享失败。"), { status: response.status });
  return payload as T;
}

export function CatalogShareDialog({ products, onClose }: { products: CatalogProduct[]; onClose: () => void }) {
  const dialog = React.useRef<HTMLDialogElement>(null);
  const copyInput = React.useRef<HTMLInputElement>(null);
  const [links, setLinks] = React.useState<ShareLink[]>([]);
  const [all, setAll] = React.useState(false);
  const [showPrice, setShowPrice] = React.useState(false);
  const [label, setLabel] = React.useState("");
  const [keyword, setKeyword] = React.useState("");
  const [brand, setBrand] = React.useState("");
  const [skus, setSkus] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [generated, setGenerated] = React.useState("");
  const candidates = [...new Map(products.filter(item => item.channel === "分销" && productSku(item)).map(item => [productSku(item), item])).values()];
  const brands = [...new Set(candidates.map(item => item.brand).filter(Boolean))].sort();
  const shown = candidates.filter(item => (!brand || item.brand === brand) &&
    (!keyword.trim() || [item.sku, item.name, item.brand].some(text => String(text || "").toLowerCase().includes(keyword.trim().toLowerCase()))));

  async function refresh() {
    const result = await shareRequest<{ links: ShareLink[] }>(adminPath, {}, true);
    setLinks(result.links);
  }

  React.useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    void refresh().catch(error => setMessage(error.message));
  }, []);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setGenerated("");
    try {
      const result = await shareRequest<{ url: string }>(adminPath, {
        method: "POST", body: JSON.stringify({ label, all, skus: all ? [] : skus, showPrice }),
      }, true);
      setGenerated(result.url);
      await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "创建分享失败。"); }
    finally { setBusy(false); }
  }

  async function revoke(link: ShareLink) {
    if (!window.confirm("撤销「" + link.label + "」？撤销后访问者将无法继续读取。")) return;
    setBusy(true);
    setMessage("");
    try {
      await shareRequest(adminPath + "/" + link.id, { method: "DELETE" }, true);
      setGenerated(value => value.includes("/" + link.id + "#") ? "" : value);
      await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "撤销失败。"); }
    finally { setBusy(false); }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(generated);
      setMessage("已复制分享链接。");
    } catch {
      copyInput.current?.select();
      setMessage("请复制已选中的链接。");
    }
  }

  return (
    <dialog className="catalog-share-dialog" ref={dialog} aria-labelledby="catalog-share-title" onCancel={onClose}>
      <header className="catalog-share-dialog-header">
        <div><h2 id="catalog-share-title">产品库临时分享</h2><p>链接有效 24 小时，转发后持有链接的人也可查看。</p></div>
        <button className="ghost-button" type="button" aria-label="关闭临时分享" onClick={onClose}><X size={18} /></button>
      </header>
      <form className="catalog-share-form" onSubmit={create}>
        <label>分享备注<input value={label} maxLength={120} placeholder="客户或用途" onChange={event => setLabel(event.target.value)} /></label>
        <label className="catalog-share-check"><input type="checkbox" checked={all} onChange={event => setAll(event.target.checked)} />分享当前全部分销产品</label>
        {!all ? <div className="catalog-share-picker">
          <div className="catalog-share-filter">
            <input aria-label="搜索可分享产品" placeholder="搜索产品或 SKU" value={keyword} onChange={event => setKeyword(event.target.value)} />
            <select aria-label="选择分享品牌" value={brand} onChange={event => setBrand(event.target.value)}>
              <option value="">全部品牌</option>{brands.map(item => <option key={item}>{item}</option>)}
            </select>
            <button type="button" className="ghost-button" disabled={!shown.length} onClick={() => setSkus(current => [...new Set([...current, ...shown.map(productSku)])])}>选中筛选结果</button>
          </div>
          <div className="catalog-share-product-select">
            {shown.map(item => <label className="catalog-share-check" key={productSku(item)}><input type="checkbox" checked={skus.includes(productSku(item))} onChange={event => setSkus(current => event.target.checked ? [...current, productSku(item)] : current.filter(sku => sku !== productSku(item)))} /><strong>{productSku(item)}</strong> {item.name}</label>)}
            {!shown.length && <p>暂无符合条件的分销产品。</p>}
          </div>
          <div className="catalog-share-selection"><span>已选 {skus.length} 个 SKU</span><button type="button" className="ghost-button" disabled={!skus.length} onClick={() => setSkus([])}>清空</button></div>
        </div> : null}
        <label className="catalog-share-check"><input type="checkbox" checked={showPrice} onChange={event => setShowPrice(event.target.checked)} />允许此链接查看分销价</label>
        <div><button type="submit" className="sync-button" disabled={busy || (all ? !candidates.length : !skus.length)}><Link2 size={16} />生成链接</button></div>
      </form>
      {generated && <div className="catalog-share-generated"><input ref={copyInput} readOnly aria-label="生成的临时链接" value={generated} /><button type="button" className="ghost-button" onClick={copy}>复制链接</button></div>}
      {message && <p role="status">{message}</p>}
      <section className="catalog-share-history" aria-label="分享记录">
        <h3>分享记录</h3>
        {!links.length && <p>暂无分享记录。</p>}
        {links.map(link => <article key={link.id}>
          <div><strong>{link.label}</strong><span>{link.productCount} 个产品版本 · {link.showPrice ? "展示分销价" : "仅产品资料"} · {link.createdBy}</span><span>创建 {dateTime(link.createdAt)} · 到期 {dateTime(link.expiresAt)}（北京时间）</span></div>
          <div><span>{link.status === "active" ? "有效" : link.status === "revoked" ? "已撤销" : "已到期"} · 打开 {link.opens} 次</span>
            {link.visits && link.visits.length > 0 && <details><summary>最近访问</summary>{link.visits.map((visit, index) => <span key={index}>{dateTime(visit.openedAt)} · {visit.source}</span>)}</details>}
            {link.status === "active" && <button type="button" className="ghost-button" disabled={busy} onClick={() => void revoke(link)}>撤销</button>}
          </div>
        </article>)}
      </section>
    </dialog>
  );
}

export function SharedCatalogPage({ shareId }: { shareId: string }) {
  const prefix = "/api/catalog-share/" + encodeURIComponent(shareId) + "/";
  const [payload, setPayload] = React.useState<SharePayload | null>(null);
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [searchInput, setSearchInput] = React.useState("");
  const [query, setQuery] = React.useState({ page: 1, search: "" });
  const exchange = React.useRef<Promise<unknown> | null>(null);
  const rawToken = React.useRef(window.location.hash.slice(1));

  React.useEffect(() => {
    const controller = new AbortController();
    if (!exchange.current && rawToken.current) {
      exchange.current = shareRequest(prefix + "session", { method: "POST", body: JSON.stringify({ token: rawToken.current }) });
      rawToken.current = "";
      window.history.replaceState(null, "", window.location.pathname);
    }
    setLoading(true);
    setError("");
    const search = new URLSearchParams({ page: String(query.page), q: query.search });
    void Promise.resolve(exchange.current).then(() => shareRequest<SharePayload>(prefix + "products?" + search.toString(), { signal: controller.signal }))
      .then(result => { if (!controller.signal.aborted) setPayload(result); })
      .catch(reason => {
        if (controller.signal.aborted) return;
        setPayload(null);
        setError(reason instanceof Error ? reason.message : "暂时无法读取分享。");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [prefix, query]);

  React.useEffect(() => {
    if (!payload) return;
    const timer = window.setTimeout(() => {
      setPayload(null);
      setError("分享链接已到期，请联系发送人。");
    }, Math.max(0, payload.expiresAt - Date.now()));
    const onFocus = () => setQuery(current => ({ ...current }));
    window.addEventListener("focus", onFocus);
    return () => { window.clearTimeout(timer); window.removeEventListener("focus", onFocus); };
  }, [payload]);

  return <main className="shared-catalog">
    <header className="shared-catalog-header">
      <div><img src="/tongzhou-logo.png" alt="" /><div><h1>同舟产品库</h1>{payload && <p>{payload.label} · 有效至 {dateTime(payload.expiresAt)}（北京时间）</p>}</div></div>
      <a href="/login" className="ghost-button"><ExternalLink size={15} />中台登录</a>
    </header>
    {error && <p className="notice warning" role="alert">{error}</p>}
    {loading && !payload && <p role="status">正在读取共享产品资料…</p>}
    {payload && <section>
      <form className="shared-catalog-search" onSubmit={event => { event.preventDefault(); setQuery({ page: 1, search: searchInput.trim() }); }}>
        <input type="search" placeholder="搜索产品、品牌或 SKU" aria-label="搜索共享产品" value={searchInput} maxLength={100} onChange={event => setSearchInput(event.target.value)} />
        <button type="submit" className="sync-button">搜索</button>
        <span>{payload.total} 个产品版本</span>
      </form>
      {payload.products.length === 0 && <p>没有匹配的产品。</p>}
      <div className="shared-catalog-grid">{payload.products.map((product, index) => <article key={product.id || product.sku + "-" + index}>
        <div className="shared-catalog-image">{product.imageUrl && <img alt={product.name} src={resolveApiUrl(product.imageUrl)} loading="lazy" />}</div>
        <div className="shared-catalog-body">
          <small>{[product.brand, product.category, product.country].filter(Boolean).join(" · ")}</small>
          <h2>{product.name || product.nameEn}</h2><p>{product.sku}{product.specification ? " · " + product.specification : ""}</p>
          {(product.publicDescription || product.sellingPoints) && <details><summary>产品资料</summary><p>{product.publicDescription}</p><p>{product.sellingPoints}</p></details>}
          {payload.showPrice && product.distributionPrice !== undefined && <strong>分销价 {product.distributionPrice.toLocaleString("zh-CN")} {product.distributionCurrency}</strong>}
        </div>
      </article>)}</div>
      {payload.total > payload.pageSize && <nav className="shared-catalog-pages" aria-label="共享产品分页">
        <button className="ghost-button" type="button" disabled={loading || payload.page <= 1} onClick={() => setQuery(current => ({ ...current, page: current.page - 1 }))}>上一页</button>
        <span>第 {payload.page} 页</span>
        <button className="ghost-button" type="button" disabled={loading || payload.page * payload.pageSize >= payload.total} onClick={() => setQuery(current => ({ ...current, page: current.page + 1 }))}>下一页</button>
      </nav>}
    </section>}
  </main>;
}
