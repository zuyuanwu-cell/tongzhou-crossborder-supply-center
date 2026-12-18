import { open,unlink } from "node:fs/promises";
import { renameSync } from "node:fs";
import { randomUUID } from "node:crypto";

// Limit main-thread work to one batch. A failed or superseded snapshot must never
// replace the currently published file. Check the revision immediately before rename.
export async function publishOrderSnapshot(path,payload,current) {
  const { orders, ...head } = payload;
  if (!Array.isArray(orders)) throw Error("Missing order snapshot");
  const tmp = path+"."+randomUUID()+".tmp";
  let file = await open(tmp,"wx",0o600);
  try {
    const prefix = JSON.stringify(head).slice(0,-1);
    await file.writeFile(prefix+(prefix==="{"?"":",")+'"orders":[');
    for(let start=0;start<orders.length;start+=1000) {
      if (!current()) return false;
      const chunk = JSON.stringify(orders.slice(start,start+1000));
      await file.writeFile((start?",":"")+chunk.slice(1,-1));
    }
    await file.writeFile("]}");
    await file.sync();
    await file.close(); file=null;
    if(!current()) return false;
    renameSync(tmp,path);
    return true;
  } finally {
    await file?.close();
    await unlink(tmp).catch(e=>{ if(e.code!=="ENOENT") throw e; });
  }
}
