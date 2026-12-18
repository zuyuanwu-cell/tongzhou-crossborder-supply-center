import { createReadStream,createWriteStream,readFileSync,openSync,closeSync,readSync,statSync,appendFileSync } from "node:fs";
import { randomBytes,createCipheriv,createDecipheriv } from "node:crypto";
import { pipeline } from "node:stream/promises";
const [, , mode, path, keyfile]=process.argv;
const key=readFileSync(keyfile);
if (mode==="seal") {
  const iv=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",key,iv);
  const out=createWriteStream(path,{flags:"wx",mode:0o600});
  out.write(iv);
  await pipeline(process.stdin,cipher,out);
  appendFileSync(path,cipher.getAuthTag());
} else if (mode==="open") {
  const size=statSync(path).size;
  if (size<29) throw Error("Invalid archive");
  const fd=openSync(path,"r"), iv=Buffer.alloc(12), tag=Buffer.alloc(16);
  readSync(fd,iv,0,12,0); readSync(fd,tag,0,16,size-16); closeSync(fd);
  const cipher=createDecipheriv("aes-256-gcm",key,iv);
  cipher.setAuthTag(tag);
  // Write only to a private temporary file. Never extract before successful authentication.
  await pipeline(createReadStream(path,{start:12,end:size-17}),cipher,process.stdout);
} else throw Error("Expected seal or open");
