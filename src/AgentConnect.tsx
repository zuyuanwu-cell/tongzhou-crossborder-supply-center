import React from "react";
import {
  ArrowUpRight,
  Box,
  Check,
  ChevronRight,
  Code2,
  Copy,
  KeyRound,
  Plug,
  Plus,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import type { AgentApiKey } from "./api";
import "./agent-connect.css";

const clients = ["Codex", "Cursor", "VS Code", "Claude Code", "WorkBuddy", "其他 Agent"] as const;
const icons = [Terminal, Box, Code2, Sparkles, Plug, Plus];
type Client = (typeof clients)[number];
function connection(client: Client, url: string) {
  const variable = "TONGZHOU_AGENT_TOKEN";
  const header = { Authorization: "Bearer ${env:TONGZHOU_AGENT_TOKEN}" };
  const server = { url, headers: header };
  const vs = { type: "http", url, headers: { Authorization: "Bearer ${input:tongzhou-key}" } };
  const inputs = [
    { type: "promptString", id: "tongzhou-key", description: "同舟 Agent API Key", password: true },
  ];
  const prompt = `请帮我在 ${client} 配置名为 tongzhou 的只读 MCP 服务（Streamable HTTP），地址为 ${url}。使用 Bearer 认证，${client === "VS Code" ? "用密码输入框引用密钥" : "从本地环境变量 " + variable + " 引用密钥"}。不要读取、打印或要求我在聊天中发送密钥。先展示配置方案，等我确认后再修改，保留已有配置。连接后仅检查工具列表中是否存在 tongzhou_search，不查询业务数据。`;
  const encoded = encodeURIComponent(prompt);
  const promptUri =
    client === "Codex"
      ? "codex://threads/new?prompt=" + encoded
      : client === "Cursor"
        ? "cursor://anysphere.cursor-deeplink/prompt?text=" + encoded
        : undefined;
  const install =
    client === "Cursor"
      ? "cursor://anysphere.cursor-deeplink/mcp/install?name=tongzhou&config=" +
        encodeURIComponent(btoa(JSON.stringify(server)))
      : client === "VS Code"
        ? "vscode:mcp/install?" + encodeURIComponent(JSON.stringify({ name: "tongzhou", ...vs, inputs }))
        : undefined;
  const config =
    client === "Codex"
      ? `codex mcp add tongzhou --url "${url}" --bearer-token-env-var ${variable}`
      : client === "VS Code"
        ? JSON.stringify({ inputs, servers: { tongzhou: vs } }, null, 2)
        : JSON.stringify(
            {
              mcpServers: {
                tongzhou:
                  client === "Claude Code"
                    ? { type: "http", url, headers: { Authorization: "Bearer ${TONGZHOU_AGENT_TOKEN}" } }
                    : server,
              },
            },
            null,
            2,
          );
  return { prompt, promptUri, install, config };
}

export function AgentConnect({
  keys,
  loading,
  resources,
  owner,
  url,
  manage,
  copy,
  format,
}: {
  keys: AgentApiKey[];
  loading: boolean;
  resources?: { label: string; type: string }[];
  owner: string;
  url: string;
  manage: () => void;
  copy: (value: string, message: string) => Promise<void>;
  format: (date: string) => string;
}) {
  const [client, choose] = React.useState<Client>("Codex");
  const [id, select] = React.useState("");
  const active = keys.filter((k) => k.status === "active" && (k.scopes || k.scope.split(/[ ,]+/)).includes("agent:read"));
  const key = active.find((k) => k.id === id) || active[0];
  const { prompt, promptUri, install, config } = connection(client, url);
  const safe = /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)(:|\/))/.test(url);
  const ready = key && resources?.length && safe;
  return (
    <section className="panel tz-connect">
      <aside>
        <button className="sync-button" onClick={manage}>
          <Plus size={16} />
          创建连接
        </button>
        <h4>可用密钥 · {active.length}</h4>
        {active.map((k) => (
          <button className="tz-key" key={k.id} aria-pressed={key === k} onClick={() => select(k.id)}>
            <KeyRound size={16} />
            <span>
              {k.name}
              <small>{k.keyPrefix}</small>
            </span>
            <ChevronRight size={14} />
          </button>
        ))}
        {!active.length && <small>{loading ? "读取中…" : "尚无可用的 Agent API Key"}</small>}
        <button className="tz-manage" onClick={manage}>
          管理全部密钥 <ArrowUpRight size={14} />
        </button>
      </aside>
      <article>
        <header>
          <h2>{key?.name || "连接你的 AI 助手"}</h2>
          <span>
            <ShieldCheck size={15} /> MCP 只读
          </span>
        </header>
        <p>
          以 <b>{owner}</b> 的身份查询
          {key
            ? ` · 到期时间 ${format(key.expiresAt)} · 最近使用 ${key.lastUsedAt ? format(key.lastUsedAt) : "尚未使用"}`
            : " · 请先创建并保存 Agent API Key"}
        </p>
        <h3>可查询的数据</h3>
        <div className="tz-resources">
          {resources?.map((r) => (
            <span key={r.type} title={r.type}>
              <Check size={15} />
              {r.label}
            </span>
          ))}
          {!resources?.length &&
            (loading
              ? "读取中…"
              : resources
                ? "当前账号没有可查询的资源"
                : "未获取到 MCP 能力，请检查服务版本或刷新页面。")}
        </div>
        <h3>选择本地 Agent</h3>
        <div className="tz-clients">
          {clients.map((name, i) => {
            const Icon = icons[i];
            return (
              <button key={name} aria-pressed={client === name} onClick={() => choose(name)}>
                <Icon size={17} />
                {name}
              </button>
            );
          })}
        </div>
        <div className="tz-guide">
          <strong>
            {client} · {promptUri ? "预填连接提示词" : install ? "导入 MCP 配置" : "手动连接"}
          </strong>
          <p>
            {client === "VS Code"
              ? "安装后在 VS Code 的密码提示框输入 API Key。"
              : "将所选密钥保存到本机环境变量 TONGZHOU_AGENT_TOKEN，重启客户端使其生效。"}
            {(client === "WorkBuddy" || client === "其他 Agent") &&
              "请先确认客户端支持远程 HTTP 和环境变量，配置模板需按客户端调整。"}
          </p>
          {!safe && <p>请通过 HTTPS 站点连接。</p>}
          {ready ? (
            <>
              <div className="tz-actions">
                {promptUri && (
                  <a className="sync-button" href={promptUri}>
                    打开 {client} 并预填 <ArrowUpRight size={16} />
                  </a>
                )}
                {install && (
                  <a className={promptUri ? "ghost-button" : "sync-button"} href={install}>
                    在 {client} 中安装 <ArrowUpRight size={16} />
                  </a>
                )}
                <button
                  className={promptUri || install ? "ghost-button" : "sync-button"}
                  onClick={() => void copy(prompt, "提示词已复制，可粘贴到本地 Agent。")}
                >
                  <Copy size={15} />
                  复制提示词
                </button>
              </div>
              {(promptUri || install) && (
                <small>唤起取决于客户端版本和浏览器授权。请在客户端核对内容，未打开时可手动复制。</small>
              )}
            </>
          ) : !key && !loading ? (
            <button className="sync-button" onClick={manage}>
              创建 API Key
            </button>
          ) : null}
        </div>
        <details>
          <summary>查看连接提示词</summary>
          <p>{prompt}</p>
        </details>
        <details>
          <summary>{client === "Codex" ? "使用 Codex CLI" : "手动配置 · JSON"}</summary>
          <pre>{config}</pre>
          <button className="ghost-button" onClick={() => void copy(config, "已复制配置模板。")}>
            复制模板
          </button>
        </details>
        <div className="tz-url">
          <code>{url}</code>
          <button onClick={() => void copy(url, "MCP 地址已复制。")}>
            <Copy size={14} />
            复制地址
          </button>
        </div>
        <small>
          选择密钥仅用于核对身份和有效期。链接、提示词与模板均不含密钥，实际身份由客户端配置决定。请勿在对话中发送密钥。
        </small>
      </article>
    </section>
  );
}
