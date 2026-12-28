import assert from "node:assert/strict";
import { randomUUID, createHmac } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isolatedPermissionServer } from "./isolated-permission-server.mjs";
import { protectAfterSalesConfig } from "../server/after-sales-openbot.js";
const app=isolatedPermissionServer();
const key=randomUUID(),workerKey="b".repeat(64);
const conf={enabled:true,url:"https://signal.openbot.run/v1/webhooks/mock-as-test",secret:"whsec_"+"x".repeat(43),
  workerKey,revision:randomUUID(),routes:[{id:"example",name:"示例仓",chat:"示例群",sender:"仓管"}]};
const loader=join(app.cacheDir,"load.mjs");
writeFileSync(loader,'process.env.INTEGRATION_CREDENTIAL_ENCRYPTION_KEY='+JSON.stringify(key)+';');
writeFileSync(join(app.cacheDir,"after-sales-openbot.bin"),protectAfterSalesConfig(conf,key));
try {
  app.startServer({preload:pathToFileURL(loader).href});await app.waitForServer();
  const path="/api/after-sales/openbot/";
  const status=await app.call(app.admin,path+"status");
  assert.equal(status.enabled,true);
  assert(!JSON.stringify(status).includes(workerKey));
  await app.call("",path+"worker","POST",{op:"list"},401);
  const body=JSON.stringify({op:"list",timestamp:Date.now(),nonce:randomUUID()});
  const headers={"content-type":"application/json","x-tongzhou-signature":createHmac("sha256",workerKey).update(body).digest("hex")};
  const post=()=>fetch(app.baseUrl+path+"worker",{method:"POST",body,headers});
  const res=await post();
  assert.equal(res.status,200);assert.deepEqual((await res.json()).records,[]);
  assert.equal((await post()).status,409);
  assert([401,403].includes((await fetch(app.baseUrl+path+"status")).status));
  const page=await fetch(app.baseUrl+path+"attachment");
  assert.equal(page.status,200);assert((await page.text()).includes("下载原文件"));
  await app.call("",path+"download","POST",{grant:"invalid"},404);
  console.log("PASS 售后 Webhook HTTP 身份隔离、管理权限、签名与防重放");
}finally{await app.stopServer();}
