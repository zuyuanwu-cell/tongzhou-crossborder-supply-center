import { execFileSync } from "node:child_process";
import { publicNotes, readReleaseNotes } from "../server/release-notes.js";

const git = (...args) => execFileSync("git",args,{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
const [before,after] = process.argv.slice(2);
const path = "config/release-notes.json";
const fromCommit = commit => publicNotes(JSON.parse(git("show",commit+":"+path)),true);
const notes = after ? fromCommit(after) : await readReleaseNotes(true);
if(!notes.length || new Set(notes.map(n=>n.date)).size!==notes.length)throw Error("更新日志不能为空，同一天请合并记录。");
const describe = item => item.area+" "+item.text;
if(before && after){
  const changed = git("diff","--name-only",before,after,"--","src","server","public","collaboration","index.html","config/feedback-files.json");
  const previous = git("ls-tree","--name-only",before,"--",path) ? fromCommit(before) : [];
  const existing = new Set(previous.flatMap(n=>n.items.map(describe)));
  if(changed && ((previous.length && notes[0].date<previous[0].date) || notes[0].items.every(i=>existing.has(describe(i))))) {
    throw Error("本次发布缺少新的更新说明。请在最新日期下补充一条脱敏后的用户可见变化。");
  }
}
console.log("[release-notes] PASS",notes.length,"dates",notes.reduce((n,r)=>n+r.items.length,0),"items");
