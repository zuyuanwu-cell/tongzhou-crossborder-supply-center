import { createHmac } from "node:crypto";
import { fetch } from "undici";

// The relay is fixed. Neither incoming Host headers nor user text select an outbound destination.
export const route = /^https:\/\/signal\.openbot\.run\/v1\/webhooks\/([a-zA-Z0-9_-]{8,128})(?:\/([a-zA-Z0-9_-]{16,256}={0,2}))?$/;
const mac = (key,value) => createHmac("sha256",key).update(value).digest();

export class OpenBotError extends Error {
  constructor(message,status=400) { super(message);this.status=status; }
}
export function credentials(input) {
  let url=String(input.url||"").trim();
  if(url.startsWith("signal.openbot.run/"))url="https://"+url;
  const parts=route.exec(url);
  if(!parts)throw new OpenBotError("请粘贴 OpenBot 提供的完整 Webhook 地址，检查域名和路径。");
  const secret=String(input.secret||"").trim();
  if(parts[2] && secret)throw new OpenBotError("带密钥的 URL 无需再填签名密钥。");
  if(!parts[2] && !/^whsec_[a-zA-Z0-9+/_-]{32,128}={0,2}$/.test(secret))
    throw new OpenBotError("普通地址需要配套的签名密钥，请从 OpenBot 重新复制。");
  return {url,secret};
}
export async function postOpenBot(config,payload,deliveryId,controller,{transport=fetch,now=Date.now}={}){
  const body=JSON.stringify(payload);
  if(Buffer.byteLength(body)>65536)return 413;
  const timestamp=String(Math.floor(now()/1000));
  const headers={"Content-Type":"application/json","X-OpenBot-Delivery-Id":deliveryId,"X-OpenBot-Timestamp":timestamp};
  if(config.secret)headers["X-OpenBot-Signature"]="sha256="+mac(config.secret,timestamp+"."+deliveryId+"."+body).toString("hex");
  const timeout=setTimeout(()=>controller.abort(),12000);
  try {
    const response=await transport(config.url,{method:"POST",headers,body,redirect:"error",signal:controller.signal});
    await response.body?.cancel().catch(()=>{});
    return response.status;
  } catch {return 0;}
  finally {clearTimeout(timeout);}
}
