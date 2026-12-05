"use strict";

const { addDays } = require("./sites");

const WALLET_PATH = "/portal/marketing/pas/wallet?tab=ads_credit_bill_label";
const TAB_SELECTOR = ".eds-tabs__nav-tabs:has(>.eds-tabs__nav-tab:nth-child(3))>.eds-tabs__nav-tab:nth-child(2)";
const NEXT_SELECTOR = ".free-credit-container .eds-pager__button-next";
const RECENT_DAYS = 7;
const HEADINGS = {
  tab: ["free ads credit", "free ads credits", "免费广告额度", "免費廣告額度", "saldo iklan gratis", "kredit iklan percuma"],
  amount: ["amount", "数量", "數量", "金额", "金額", "jumlah", "nominal", "amaun"],
  date: ["received date", "date received", "收到日期", "接收日期", "领取日期", "領取日期", "tanggal diterima", "tarikh diterima"],
  source: ["received from", "收到自", "收到来源", "來源", "diterima dari", "diterima daripada"],
  empty: ["no data", "暂无数据", "無資料", "ไม่มีข้อมูล", "tidak ada data", "tiada data"],
};
const CURRENCY_AFFIX = {
  IDR: /IDR|Rp|印尼盾|印尼卢比|卢比/gi,
  MYR: /MYR|RM|马来西亚林吉特|林吉特/gi,
  SGD: /SGD|S\$|\$|新加坡元/gi,
  PHP: /PHP|₱|菲律宾比索/gi,
  THB: /THB|฿|泰铢/gi,
  VND: /VND|₫|đ|越南盾/gi,
  TWD: /TWD|NT\$|新台幣|台币/gi,
  BRL: /BRL|R\$|雷亚尔/gi,
  MXN: /MXN|MX\$|\$|墨西哥比索/gi,
};

function parseAmount(raw, currency) {
  const affix = CURRENCY_AFFIX[currency];
  if (!affix) return null;
  const value = String(raw || "").normalize("NFKC").replace(affix, "").trim();
  if (!/^\+?\d[\d.,\s]*$/.test(value)) return null;
  const compact = value.replace(/[+\s]/g, "");
  let normalized = compact;
  if (/^\d{1,3}([,.]\d{3})+$/.test(compact)) {
    normalized = compact.replace(/[,.]/g, "");
  } else if (/^[\d.,]+[,.]\d{1,2}$/.test(compact)) {
    const point = Math.max(compact.lastIndexOf("."), compact.lastIndexOf(","));
    const integer = compact.slice(0, point);
    if (!/^\d+$|^\d{1,3}([,.]\d{3})+$/.test(integer)) return null;
    normalized = integer.replace(/[,.]/g, "") + "." + compact.slice(point + 1);
  }
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const cents = Math.round(Number(normalized) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

function parseReceivedDate(raw) {
  const value = String(raw || "").normalize("NFKC").trim();
  const yearFirst = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/.exec(value);
  const dayFirst = /^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/.exec(value);
  const [, year, month, day] = yearFirst || (dayFirst ? [value, dayFirst[3], dayFirst[2], dayFirst[1]] : []);
  if (!year) return "";
  const date = year + "-" + month.padStart(2, "0") + "-" + day.padStart(2, "0");
  const millis = Date.parse(date + "T00:00:00Z");
  return Number.isFinite(millis) && new Date(millis).toISOString().slice(0, 10) === date ? date : "";
}

function summarizeCredits(records, dates, today) {
  const sums = new Map();
  for (const { date, cents } of records) {
    const total = sums.get(date) || { cents: 0, grants: 0 };
    sums.set(date, { cents: total.cents + cents, grants: total.grants + 1 });
  }
  const recentStart = addDays(today, -RECENT_DAYS);
  const confirmed = new Map();
  for (const date of dates) {
    const total = sums.get(date);
    // The wallet does not expose a historical coverage date for credits that have disappeared.
    if (date >= today || (!total && date < recentStart)) continue;
    confirmed.set(date, { amount: (total?.cents || 0) / 100, grants: total?.grants || 0 });
  }
  return confirmed;
}

function creditPageBody({ page, allowTab = false, prior = "" }) {
  return `
const visible = (el) => el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
const headings = ${JSON.stringify(HEADINGS)};
const normalize = (v) => String(v || "").normalize("NFKC").trim().toLowerCase();
const selector = ${JSON.stringify(TAB_SELECTOR)};
const expected = ${JSON.stringify({ page, allowTab, prior })};
if (location.pathname.replace(/\\/$/, "") !== "/portal/marketing/pas/wallet") return { status: "wrong-page" };
{
  const containers = [...document.querySelectorAll(".free-credit-container")].filter(visible);
  if (containers.length === 1) {
    const container = containers[0];
    const table = container.querySelector(".free-credit-table");
    const head = [...(table?.querySelectorAll("thead th") || [])].map(el => normalize(el.innerText));
    const amount = head.findIndex(text => headings.amount.includes(text));
    const date = head.findIndex(text => headings.date.includes(text));
    const source = head.findIndex(text => headings.source.includes(text));
    const next = container.querySelector(".eds-pager__button-next");
    const current = Number(container.querySelector(".eds-pager__page.active")?.innerText || 1);
    if (new Set([amount, date, source]).size === 3 && Math.min(amount, date, source) >= 0 &&
        current === expected.page && !visible(container.querySelector(".eds-table__loading"))) {
      const rows = [...table.querySelectorAll("tbody tr")].filter(visible).map(tr => {
        const cells = [...tr.cells];
        return { amount: cells[amount]?.innerText?.trim(), date: cells[date]?.innerText?.trim(), source: cells[source]?.innerText?.trim() };
      });
      const empty = table.classList.contains("eds-table--empty-data") &&
        headings.empty.some(marker => container.innerText.split("\\n").some(line => normalize(line) === marker));
      const fingerprint = JSON.stringify(rows);
      if ((rows.length || empty) && fingerprint !== expected.prior) {
        return { status: "page", rows, next: Boolean(visible(next) && !next.disabled && next.getAttribute("aria-disabled") !== "true"), fingerprint };
      }
    }
  } else if (expected.allowTab && !containers.length) {
    const tabs = [...document.querySelectorAll(selector)].filter(visible);
    if (tabs.length === 1 && headings.tab.includes(normalize(tabs[0].innerText))) return { status: "tab" };
  }
}
return { status: "unavailable" };
`;
}

async function collectShopeeAdCredits({ cli, storeId, origin, currency, dates, today, shouldStop = () => false }) {
  if (!CURRENCY_AFFIX[currency] || dates?.length === 0 || shouldStop()) return new Map();
  await cli.visit({ storeId, url: origin + WALLET_PATH, waitUntil: "domcontentloaded", timeoutMs: 15000 });
  const readPage = async (input) => {
    const body = creditPageBody(input);
    for (let attempt = 0; attempt < 18 && !shouldStop(); attempt += 1) {
      const state = await cli.runInPage(storeId, body, { timeoutMs: 12000, synchronous: true });
      if (state?.status === "page" || state?.status === "tab") return state;
      await new Promise(resolve => setTimeout(resolve, 400));
    }
    return null;
  };
  let snapshot = await readPage({ page: 1, allowTab: true });
  if (snapshot?.status === "tab" && !shouldStop()) {
    await cli.clickElement({ storeId, selector: TAB_SELECTOR, hint: "Free Ads Credit" }, { timeoutMs: 7000 });
    snapshot = await readPage({ page: 1 });
  }
  const records = [];
  const maxPages = dates ? 10 : 100;
  for (let page = 1; page <= maxPages; page += 1) {
    if (shouldStop()) return new Map();
    if (snapshot?.status !== "page") throw new Error("免费广告额度表未加载或表头已变更");
    for (const row of snapshot.rows) {
      const date = parseReceivedDate(row.date);
      const cents = parseAmount(row.amount, currency);
      if (!date || !cents || !row.source) throw new Error("免费广告额度的收到日期、金额或来源无法核对");
      records.push({ date, cents });
    }
    if (!snapshot.next) {
      return summarizeCredits(records, dates || [...new Set(records.map(record => record.date))], today);
    }
    if (page === maxPages) break;
    await cli.clickElement({ storeId, selector: NEXT_SELECTOR, hint: "免费广告额度下一页" }, { timeoutMs: 7000 });
    snapshot = await readPage({ page: page + 1, prior: snapshot.fingerprint });
  }
  throw new Error("免费广告额度超过单次核对页数");
}

module.exports = { collectShopeeAdCredits, creditPageBody, parseAmount, parseReceivedDate, summarizeCredits };
