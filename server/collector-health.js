// Heartbeats are untrusted. Store counters, known store ids and state codes only.
const day = 86400000;
const number = (v,max=100) => Number.isFinite(v) && v>=0 && v<=max ? v : null;
const list = a => Array.isArray(a) ? a : [];
export function runtimeHealth(node, health, stores, now) {
  if (health?.windowProtocol !== 1) return {};
  const output = {windowProtocol:1};
  const ids = new Set(stores.map(s=>s.storeId));
  const time = ms => Number.isSafeInteger(ms) && ms>0 && ms<=now+60000 ? ms : 0;
  const r = health.resources;
  if (r && ["normal","slow","paused"].includes(r.state) && number(r.cpu)!==null && number(r.memory)!==null) {
    const pausedSince = r.state==="paused" ? time(r.pausedSince) || now : 0;
    const processes = [...String(r.processes || "").slice(0,240).matchAll(/([\p{L}\p{N}_.-]{1,32})×(\d{1,5}) (\d{1,3}(?:\.\d)?)%/gu)]
      .slice(0,6).map(m=>({name:m[1],count:+m[2],cpu:number(+m[3])})).filter(x=>x.cpu!==null);
    const own = String(r.ownCpu || "").slice(0,128).match(/(?:合计|主进程) (\d{1,3}(?:\.\d)?)%$/);
    output.resources = {at:time(r.at),cpu:r.cpu,memory:r.memory,state:r.state,pausedSince,
      alert:!pausedSince ? 0 : now-pausedSince>=1800000 ? 2 : now-pausedSince>=600000 ? 1 : 0,
      recoveredAt:time(r.recoveredAt),highSince:time(r.highSince),inspectedAt:time(r.inspectedAt),
      processes,ownCpu:own?number(+own[1]):null};
    const history = list(node.resourceHistory).filter(p=>p.at>now-day);
    const prev=history.at(-1);
    // Retain state transitions and five minute peaks without growing heartbeat responses.
    const bucket = Math.floor(now / 300000);
    if (!prev || Math.floor(prev.at/300000)!==bucket || prev.state!==r.state) {
      history.push({at:now,cpu:r.cpu,memory:r.memory,state:r.state});
    } else {
      prev.cpu = Math.max(prev.cpu,r.cpu);
      prev.memory = Math.max(prev.memory,r.memory);
    }
    node.resourceHistory=history.slice(-1440);
  }
  const w=health.windows;
  if (w && typeof w==="object") {
    const items=list(w.items).slice(0,500).filter(x=>ids.has(x?.id) &&
      ["active","operator","waiting","residue","protected"].includes(x.state)).map(x=>({
        id:x.id,state:x.state,since:time(Date.parse(x.openedAt || x.since)),expiresAt:number(x.expiresAt,now+day),
        reason:["login","manual_verification"].includes(x.reason)?x.reason:"window"
      }));
    output.windows={items, total:number(w.total,10000),checkedAt:time(w.checkedAt),recovered:number(w.recovered,10000),
      pending:[...new Set(list(w.pending).slice(0,500).filter(id=>ids.has(id)))],
      events:list(w.events).slice(-20).filter(e=>ids.has(e?.id) && time(e.at)>now-day &&
        ["closed","unconfirmed"].includes(e.result)).map(e=>({id:e.id,result:e.result,at:e.at}))};
  }
  return output;
}
