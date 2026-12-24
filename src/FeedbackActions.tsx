import { useState } from "react";
import { History, MessageSquarePlus } from "lucide-react";
import { FeedbackDialog } from "./FeedbackDialog";

export function FeedbackActions({page,manager}:{page:string;manager:boolean}) {
  const [mode,setMode] = useState<"notes"|"feedback"|null>(null);
  return <>
    <button className="fb-action" type="button" aria-haspopup="dialog" title="更新日志" aria-label="更新日志" onClick={()=>setMode("notes")}>
      <History size={17}/><span>更新日志</span>
    </button>
    <button className="fb-action fb-action-write" type="button" aria-haspopup="dialog" title="意见反馈" aria-label="意见反馈" onClick={()=>setMode("feedback")}>
      <MessageSquarePlus size={17}/><span>意见反馈</span>
    </button>
    {mode && <FeedbackDialog mode={mode} page={page} manager={manager} close={()=>setMode(null)} />}
  </>;
}
