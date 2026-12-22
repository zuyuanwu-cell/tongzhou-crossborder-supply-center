import type { ShopDailyShopOption } from "../api";

// Keep these aliases aligned with normalizedCountryKey in server/performance-analytics.js.
const names = new Map([
  ["ID", "印度尼西亚"], ["MY", "马来西亚"], ["VN", "越南"], ["RU", "俄罗斯"],
  ["PH", "菲律宾"], ["TH", "泰国"],
]);
const aliases = new Map([
  ["印尼", "ID"], ["INDONESIA", "ID"], ["马来", "MY"], ["MALAYSIA", "MY"],
  ["VIETNAM", "VN"], ["俄罗斯联邦", "RU"], ["RUSSIA", "RU"],
  ["PHILIPPINES", "PH"], ["THAILAND", "TH"],
]);
for (const [code, label] of names) aliases.set(label, code);

export function countryKey(value = "") {
  const token = value.normalize("NFKC").replace(/[\s\p{P}\p{S}_]+/gu, "").toUpperCase();
  return aliases.get(token) || token;
}

export function countryOptions(shops: ShopDailyShopOption[], selected = "") {
  const options = new Map<string, { value: string; label: string; count: number }>();
  for (const shop of shops) {
    const value = countryKey(shop.country);
    if (!value) continue;
    const item = options.get(value) || { value, label: names.get(value) || shop.country, count: 0 };
    item.count++;
    options.set(value, item);
  }
  // An externally supplied filter can outlive its last visible shop. Keep it visible and clearable.
  const active = countryKey(selected);
  if (active && !options.has(active)) options.set(active, { value: active, label: names.get(active) || selected, count: 0 });
  return [...options.values()].sort((a, b) => a.label.localeCompare(b.label, "zh-CN"));
}
