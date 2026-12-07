import { createHmac } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { readFile, rename, writeFile } from "node:fs/promises";
import { fetch } from "undici";
import { imageDimensions, renderRasterThumbnail } from "./raster-thumbnail.js";

const maxImageBytes = 10 * 1024 * 1024;
const thumbnailSide = 384;
const imagePath = "/api/wms/product-attribute-images/";
const mimeByExtension = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

function trustedSource(value) {
  try {
    const url = new URL(value);
    return url.origin === "https://files.jiandaoyun.com" && !url.username && !url.password && url.pathname !== "/" ? url : null;
  } catch {
    return null;
  }
}

function imageExtension(data) {
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "jpg";
  if (data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP") return "webp";
  if (["GIF87a", "GIF89a"].includes(data.toString("ascii", 0, 6))) return "gif";
  return "";
}

export function createWmsProductImages({ directory, publicOrigin, secret, fetchImage = fetch }) {
  const origin = new URL(publicOrigin);
  if (origin.protocol !== "https:" || !secret) throw new Error("WMS 商品图片需要 HTTPS 外部地址和签名密钥。");

  function sourceKey(value) {
    const url = trustedSource(value);
    return url ? createHmac("sha256", secret).update(url.origin + url.pathname).digest("hex") : "";
  }

  function existing(key) {
    if (!/^[a-f0-9]{64}$/.test(key)) return "";
    const ext = Object.keys(mimeByExtension).find((type) => existsSync(resolve(directory, key + "." + type)));
    return ext ? new URL(imagePath + key + "." + ext, origin).href : "";
  }

  const pending = new Map();

  async function publish(value) {
    const url = trustedSource(value);
    if (!url) throw new Error("商品主图来源未被授权。");
    const key = sourceKey(value);
    const previous = existing(key);
    if (previous) return previous;
    if (!pending.has(key)) pending.set(key, download(url, key).finally(() => pending.delete(key)));
    return pending.get(key);
  }

  async function download(url, key) {
    const response = await fetchImage(url, { redirect: "error", signal: AbortSignal.timeout(15000) });
    if (!response.ok || !response.body || Number(response.headers.get("content-length")) > maxImageBytes) {
      await response.body?.cancel();
      throw new Error("无法读取主图或图片超过 10 MB。");
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > maxImageBytes) throw new Error("主图超过 10 MB。");
      chunks.push(Buffer.from(chunk));
    }
    const bytes = Buffer.concat(chunks);
    const extension = imageExtension(bytes);
    if (!extension) throw new Error("主图需为 JPEG、PNG、WebP 或 GIF。");
    mkdirSync(directory, { recursive: true });
    const path = resolve(directory, key + "." + extension);
    const temp = path + "." + process.pid + ".tmp";
    writeFileSync(temp, bytes, { mode: 0o600 });
    renameSync(temp, path);
    return existing(key);
  }

  const resizing = new Map();
  const resizeLanes = [Promise.resolve(), Promise.resolve(), Promise.resolve()];
  let nextLane = 0;

  async function thumbnailFile(path, type) {
    if (type !== "jpg" && type !== "png") return null;
    const target = path + ".preview-" + thumbnailSide + ".png";
    if (existsSync(target)) return target;
    if (resizing.has(path)) return resizing.get(path);
    const lane = nextLane;
    nextLane = (nextLane + 1) % resizeLanes.length;
    const work = resizeLanes[lane].then(async () => {
      const original = await readFile(path);
      const size = imageDimensions(original);
      if (!size || (size.width <= thumbnailSide && size.height <= thumbnailSide)) return null;
      const preview = await renderRasterThumbnail(original, size, thumbnailSide);
      if (!preview || preview.length >= original.length) return null;
      const temporary = target + "." + process.pid + ".tmp";
      await writeFile(temporary, preview, { mode: 0o600 });
      await rename(temporary, target);
      return target;
    }).catch(() => null).finally(() => resizing.delete(path));
    resizeLanes[lane] = work;
    resizing.set(path, work);
    return work;
  }

  async function servePrivate(req, res, value, authorize, { thumbnail = false } = {}) {
    let location;
    try { location = await publish(value); }
    catch { return false; }
    if (!authorize()) return false;
    const filename = new URL(location).pathname.slice(imagePath.length);
    const type = filename.split(".")[1];
    const originalPath = resolve(directory, filename);
    const preview = thumbnail ? await thumbnailFile(originalPath, type) : null;
    if (!authorize()) return false;
    const path = preview || originalPath;
    res.writeHead(200, {
      "Content-Type": preview ? "image/png" : mimeByExtension[type],
      "Content-Length": statSync(path).size,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    if (req.method === "HEAD") res.end();
    else createReadStream(path).on("error", () => res.destroy()).pipe(res);
    return true;
  }

  function serve(req, res, pathname) {
    if (!pathname.startsWith(imagePath)) return false;
    const name = pathname.slice(imagePath.length);
    const type = /^[a-f0-9]{64}\.(jpg|png|webp|gif)$/.exec(name)?.[1];
    const path = type ? resolve(directory, name) : "";
    if (!path || !existsSync(path) || !["GET", "HEAD"].includes(req.method)) {
      res.writeHead(404).end();
      return true;
    }
    res.writeHead(200, {
      "Content-Type": mimeByExtension[type],
      "Content-Length": statSync(path).size,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    });
    if (req.method === "HEAD") res.end();
    else createReadStream(path).on("error", () => res.destroy()).pipe(res);
    return true;
  }

  return { sourceKey, existing, publish, serve, servePrivate, previewUrl: (value) => trustedSource(value)?.href || "" };
}
