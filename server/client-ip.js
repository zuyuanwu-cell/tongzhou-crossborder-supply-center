import { isIP } from "node:net";

export function normalizeIpAddress(value) {
  const address = String(value ?? "").trim().split("%", 1)[0];
  const version = isIP(address);
  if (version === 4) return address;
  if (version !== 6) return "";
  const canonical = new URL("http://[" + address + "]/").hostname.slice(1, -1);
  const mapped = /^::ffff:([a-f0-9]{1,4}):([a-f0-9]{1,4})$/.exec(canonical);
  if (!mapped) return canonical;
  const high = Number.parseInt(mapped[1], 16);
  const low = Number.parseInt(mapped[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join(".");
}

export function createTrustedProxySet(config) {
  return new Set(["127.0.0.1", "::1", ...String(config || "").split(",").map(normalizeIpAddress).filter(Boolean)]);
}

export function resolveRequestIp(req, trustedProxies) {
  const peerIp = normalizeIpAddress(req.socket?.remoteAddress);
  if (!peerIp || !trustedProxies.has(peerIp)) return { clientIp: peerIp, peerIp };
  // Traverse only the part of the chain appended by trusted proxies.
  const forwarded = String(req.headers?.["x-forwarded-for"] || "").split(",").slice(-16);
  for (let index = forwarded.length - 1; index >= 0; index--) {
    const address = normalizeIpAddress(forwarded[index]);
    if (!address) break;
    if (!trustedProxies.has(address)) return { clientIp: address, peerIp };
  }
  return { clientIp: "", peerIp };
}
