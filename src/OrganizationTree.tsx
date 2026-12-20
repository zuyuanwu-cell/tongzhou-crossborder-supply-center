import React, { useEffect, useRef, useState } from "react";
import { Building2, ChevronDown, ChevronRight, FolderKanban, Landmark, Minus, Plus } from "lucide-react";
import type { OrgNode, OrgRoot, OrgSnapshot } from "./api";

const states = { active: "启用中", draft: "草稿", archived: "已归档", vacant: "待接管" };
type Branch = OrgRoot | OrgNode;
type Props = {
  roots: OrgRoot[];
  nodes: OrgNode[];
  people: OrgSnapshot["people"];
  selected: string;
  disabled: boolean;
  query: string;
  chart: boolean;
  choose: (id: string) => void;
};

export function OrganizationTree({ roots, nodes, people, selected, disabled, query, chart, choose }: Props) {
  const [collapsed, collapse] = useState<Set<string>>(new Set());
  const [zoom, setZoom] = useState(100);
  const viewport = useRef<HTMLDivElement>(null);
  const accounts = new Map(people.map((p) => [p.id, p]));
  const children = new Map<string, OrgNode[]>();
  for (const node of nodes) {
    const parent = node.parentId || "default";
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent)!.push(node);
  }
  const keyword = query.trim().toLowerCase();
  const matches = new Set<string>();
  const visible = new Set<string>();
  function filter(branch: Branch): boolean {
    const fields = [branch.name];
    if ("kind" in branch) {
      for (const id of branch.memberIds) {
        const person = accounts.get(id);
        if (person) fields.push(person.displayName, person.username);
      }
    }
    if (fields.join(" ").toLowerCase().includes(keyword)) matches.add(branch.id);
    const found = (children.get(branch.id) || []).map(filter).some(Boolean);
    if (found || matches.has(branch.id)) visible.add(branch.id);
    return visible.has(branch.id);
  }
  roots.forEach(filter);
  useEffect(() => {
    const el = viewport.current;
    const target = el?.querySelector<HTMLElement>(".search-hit, [aria-current=true]");
    if (el && target) {
      const outer = el.getBoundingClientRect(), rect = target.getBoundingClientRect();
      if (rect.left < outer.left || rect.right > outer.right) el.scrollLeft += rect.left - outer.left - 24;
      if (rect.top < outer.top || rect.bottom > outer.bottom) el.scrollTop += rect.top - outer.top - 24;
    }
  }, [chart, selected, keyword, nodes]);
  useEffect(() => {
    const parents = new Map(nodes.map((node) => [node.id, node.parentId || "default"]));
    collapse((old) => {
      const next = new Set(old);
      for (let id = parents.get(selected); id; id = parents.get(id)) next.delete(id);
      return next;
    });
  }, [selected, nodes]);
  function branchView(item: Branch): React.ReactNode {
    const node = "kind" in item ? item : undefined;
    const kind = node?.kind || "root";
    const Icon = !node ? Landmark : kind === "department" ? Building2 : FolderKanban;
    const group = children.get(item.id) || [];
    const shown = group.filter((child) => visible.has(child.id));
    const open = !!keyword || !collapsed.has(item.id);
    const leader = node && accounts.get(node.leaderId);
    const label = !node ? "一级组织" : kind === "department" ? "部门" : "项目组";
    return (
      <li key={item.id}>
        <div className={"org-branch " + kind + (selected === item.id ? " selected" : "")}>
          <button
            className={"org-item" + (keyword && matches.has(item.id) ? " search-hit" : "")}
            disabled={disabled}
            aria-current={selected === item.id}
            onClick={() => choose(item.id)}
            title={item.name}
          >
            <span className="org-item-title"><Icon size={16} /><strong>{item.name}</strong></span>
            {chart && <span className="org-meta">{label} · {node ? node.memberIds.length + " 人" : group.length + " 个直属部门"}</span>}
            {chart && node && <span className="org-meta">负责人　{leader?.displayName || leader?.username || (node.leaderId ? "已失效" : "未指定")}</span>}
            {node && node.status !== "active" && <span className="org-state">{states[node.status]}</span>}
          </button>
          {!!shown.length && !keyword && (
            <button className="org-fold" aria-expanded={open} aria-label={(open ? "收起" : "展开") + item.name}
              onClick={() => collapse((old) => {
                const next = new Set(old);
                if (open) next.add(item.id);
                else next.delete(item.id);
                return next;
              })}>
              {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          )}
        </div>
        {open && !!shown.length && <ul>{shown.map(branchView)}</ul>}
      </li>
    );
  }
  return (
    <div className={chart ? "org-chart" : "org-list"}>
      <div className="org-tree-tools">
        <button onClick={() => collapse(new Set())}>全部展开</button>
        <button disabled={!!keyword} onClick={() => collapse(new Set(children.keys()))}>全部收起</button>
        {chart && <div className="org-zoom">
          <button aria-label="缩小" disabled={zoom <= 50} onClick={() => setZoom(zoom - 10)}><Minus size={14} /></button>
          <button aria-label="恢复原始缩放" onClick={() => setZoom(100)}>{zoom}%</button>
          <button aria-label="放大" disabled={zoom >= 150} onClick={() => setZoom(zoom + 10)}><Plus size={14} /></button>
        </div>}
      </div>
      <div ref={viewport} className="org-viewport" tabIndex={0} aria-label={chart ? "组织流程图" : "组织列表"}>
        {visible.size ? (
          <ul className="org-forest" style={chart ? { zoom: zoom / 100 } as React.CSSProperties : undefined}>
            {roots.filter((root) => visible.has(root.id)).map(branchView)}
          </ul>
        ) : <p>没有匹配的组织或成员</p>}
      </div>
    </div>
  );
}
