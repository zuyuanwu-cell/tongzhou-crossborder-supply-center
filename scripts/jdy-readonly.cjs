// 从生产项目根目录执行 node /tmp/jdy-readonly.cjs。仅发起两次成员详情查询和一次部门列表查询。
const https = require("node:https");
const fs = require("node:fs");
const readline = require("node:readline");
const config = {};
if (fs.existsSync(".env")) {
  for (const line of fs.readFileSync(".env","utf8").split(/\r?\n/)) {
    const match = line.trim().match(/^(JDY_DIRECTORY_KEY|JDY_DIRECTORY_DEPT|JIANYUN_API_KEY|JIANYUN_API_HOST)\s*=\s*(.*)$/);
    if (match) config[match[1]] = match[2].trim().replace(/^(['"])(.*)\1$/, "$2");
  }
}
const setting = name => process.env[name] || config[name] || "";
const key = setting("JDY_DIRECTORY_KEY") || setting("JIANYUN_API_KEY");
const host = setting("JIANYUN_API_HOST").replace(/\/+$/,"");
if (!key || (host && host !== "https://api.jiandaoyun.com")) {
  console.error("未发现可用密钥或接口地址不是简道云官方地址，未发出请求。");
  process.exit(2);
}
function query(path,body){
  return new Promise(resolve=>{
    const fail=()=>resolve({problem:"请求失败"});
    const req=https.request("https://api.jiandaoyun.com/api/v5/corp/"+path,{
      method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},rejectUnauthorized:true
    },res=>{
      let text="";
      res.setEncoding("utf8");
      res.on("error",fail);
      res.on("aborted",fail);
      res.on("data",part=>{text+=part;if(text.length>16000000)req.destroy(new Error())});
      res.on("end",()=>{
        let payload;
        try{payload=JSON.parse(text)}catch{}
        const code=Number.isInteger(payload?.code)?payload.code:null;
        if(res.statusCode!==200 || !payload || code || (payload.code!=null && code===null)){
          resolve({problem:"HTTP "+res.statusCode+(code!==null?" 接口码 "+code:"")+"，未确认"});
        } else resolve({payload});
      });
    });
    req.setTimeout(12000,()=>req.destroy(new Error()));
    req.on("error",fail);
    req.end(JSON.stringify(body));
  }).catch(()=>({problem:"请求异常"}));
}
function status(u){
  const fields=["status","userStatus"].filter(k=>/^-?\d{1,3}$/.test(String(u[k]))&&["string","number"].includes(typeof u[k]));
  return fields.map(k=>k+"="+JSON.stringify(u[k])).join(" ")||"无可识别的数字状态";
}
async function main(){
  const rl=readline.createInterface({input:process.stdin,output:process.stdout,terminal:false});
  const lines=rl[Symbol.asyncIterator]();
  const ask=async p=>{process.stdout.write(p);return String((await lines.next()).value||"").trim()};
  const a=await ask("已确认在职的简道云 username：");
  const b=await ask("已确认离职的简道云 username：");
  const dept=setting("JDY_DIRECTORY_DEPT") || await ask("共同上级部门编号（留空仅查成员详情）：");
  rl.close();
  if(!a||!b||a===b||(dept&&!/^\d{1,12}$/.test(dept)))throw Error();
  const list=dept?await query("department/user/list",{dept_no:Number(dept),has_child:true}):{problem:"未查询"};
  console.log("\n--- 脱敏结果 ---");
  for(const [label,username] of [["在职",a],["离职",b]]){
    const detail=await query("user/get",{username});
    const u=detail.payload?.user;
    const matches=Array.isArray(list.payload?.users)?list.payload.users.filter(x=>x?.username===username):null;
    const scope=matches?(matches.length===1?status(matches[0]):matches.length?"重复":"未列出"):list.problem||"列表格式待核对";
    const single=u?.username===username?status(u):detail.problem||"未返回匹配的成员";
    console.log(label+"样本　列表 "+scope+"　详情 "+single);
  }
  console.log("--- 结束 ---");
}
main().catch(()=>{console.error("输入或查询异常，未得出结论。");process.exitCode=1});
