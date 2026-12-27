import assert from "node:assert/strict";
import { authorizationState, buildCenter, changeCenter, ownerAt, recordTransfers } from "../server/shop-management.js";
import { normalizeShopDirectorySettings, buildShopDirectory } from "../server/shop-directory.js";
import { selfIds } from "../server/ru-warehouse-scope.js";

const t="2026-12-31T16:00:00.000Z", now=Date.parse(t);
assert.equal(authorizationState({kind:"ms",expiresAt:"2027-01-01 00:00:00",state:"active"},now),"日期已过待核实");
assert.equal(authorizationState({kind:"dd",expiresAt:"2027-01-05T08:00",state:"active"},now),"即将到期");
assert.equal(authorizationState({kind:"dd",state:"unknown"},now),"待核实");
assert.equal(authorizationState({kind:"sn",state:"manual"},now),"手工店铺");
const orders=["RUOZ6001","HORUWB3002","RUWB3002"].map(shopName=>({shopName,platform:shopName.includes("OZ")?"ozon":"wildberries",warehouseId:selfIds[1],country:"俄罗斯"}));
const raw=buildShopDirectory({orders});
const key=raw.shops.find(s=>s.rawName==="RUOZ6001").key;
const old=normalizeShopDirectorySettings({shopAssignments:{[key]:{ownerId:"old",ownerName:"前任",projectGroup:"A"}}});
const input={directory:{...raw,canManage:true},master:[{shopId:"55",platform:"ozon",site:"OZON",shopNick:"new"}],
  settings:old,admin:true,warehouses:[],register:{codes:{RUOZ6001:[{},{}]},reserved:["RUOZ6052"],
    rules:{channels:{TZ:"同舟"},markets:{RU:"俄罗斯"},types:{"6":"本土"},platforms:{OZ:"Ozon"}}}};
const data=buildCenter(input), row=data.records.find(s=>s.key===key);
assert.equal(data.grants.filter(g=>g.kind==="dd"&&g.label==="待核实").length,3);
assert.equal(data.records.find(s=>s.rawName==="HORUWB3002").code,"");
assert.equal(data.reviews.length,1);
assert(row.issues.includes("编码重复"));
const body={key,action:"profile",market:"RU",ownerId:"new",projectGroup:"B",kind:"6",channel:"TZ",identity:"01234567",
  fingerprint:row.fingerprint,version:data.version};
const args={data,settings:old,body,user:{username:"reviewer"},accounts:[{id:"new",role:"direct",displayName:"接手人"}]};
assert.throws(()=>changeCenter(args),/冲突/);
body.confirmed=true;body.note="核对完毕";
assert.throws(()=>changeCenter({...args,data:{...data,admin:false}}),/管理员/);
const next=changeCenter(args);
recordTransfers(old,next,t);
assert.equal(next.shopCenter.profiles[key].alias,"TZ-运营-接手人-RUOZ6001-01234567");
const log=next.shopCenter.history;
assert.equal(ownerAt(log,key,"2026-12-31T15:59:59Z").ownerId,"old");
assert.equal(ownerAt(log,key,t).ownerId,"new");
assert.equal(ownerAt(log,key,"2026-12-31"),null);
assert.equal(ownerAt(log,key,""),null);
const virtual=data.records.find(s=>s.virtual);
const created=changeCenter({...args,body:{...body,key:virtual.key,newShop:true,fingerprint:virtual.fingerprint}});
assert.equal(created.shopCenter.profiles[virtual.key].code,"RUOZ6053");
assert.equal(old.shopCenter,undefined);
console.log("shop center checks passed");
