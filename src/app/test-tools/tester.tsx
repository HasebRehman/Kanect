"use client";
import { useState } from "react";

export function ToolTester() {
  const [tool, setTool] = useState("list_labels");
  const [query, setQuery] = useState("is:unread");
  const [messageId, setMessageId] = useState("");
  const [output, setOutput] = useState("");
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true); setOutput("");
    try {
      const args = tool === "search_emails" ? { query, max_results: 5 } : tool === "read_email" ? { message_id: messageId } : {};
      const response = await fetch("/api/mcp", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: tool, arguments: args } }) });
      const data = await response.json();
      const content = data.result?.content?.[0]?.text;
      let result = data;
      if (content) { try { result = JSON.parse(content); } catch { result = content; } }
      setOutput(JSON.stringify(result, null, 2));
    } catch { setOutput("Could not reach the tools endpoint. Please try again."); }
    finally { setBusy(false); }
  }
  return <div className="space-y-5">
    <p className="text-muted-foreground">Results may contain private email data. Nothing is saved in this page or written to the console.</p>
    <label className="block">Tool<select className="ml-3 rounded border p-2" value={tool} onChange={e => { setTool(e.target.value); setOutput(""); }}><option value="list_labels">List labels</option><option value="search_emails">Search emails</option><option value="read_email">Read email</option></select></label>
    {tool === "search_emails" && <label className="block">Gmail search<input className="ml-3 rounded border p-2" value={query} onChange={e => setQuery(e.target.value)} /></label>}
    {tool === "read_email" && <label className="block">Message ID<input className="ml-3 rounded border p-2" value={messageId} onChange={e => setMessageId(e.target.value)} /></label>}
    <button onClick={run} disabled={busy} className="rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">{busy ? "Loading..." : "Run tool"}</button>
    <pre role="status" className="max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded border p-4 text-sm">{output || "Choose a tool and click Run tool."}</pre>
  </div>;
}
