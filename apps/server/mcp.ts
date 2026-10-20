import type { AgentResult, AgentTool } from "@franklin-board/react/agent";

/**
 * The Model Context Protocol, tools only, as plain JSON-RPC: one dispatcher behind both transports
 * (Streamable HTTP at /mcp, and stdio through scripts/franklin-mcp.mjs).
 */
export const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
type Message = { jsonrpc?: unknown; id?: string | number | null; method?: unknown; params?: Record<string, unknown> };
export interface McpSession { client?: { name?: string; title?: string; version?: string } | null }
export interface McpServer {
  info: { name: string; title: string; version: string };
  instructions: string;
  tools: readonly AgentTool[];
  callTool(name: string, args: unknown, agent: string): Promise<Omit<AgentResult, "summary">>;
}
/** "claude-code" → "Claude Code": how an agent is named on the board. */
export function agentName(client: McpSession["client"]) {
  if (client?.title) return client.title;
  const words = (client?.name ?? "").split(/[-_\s]+/).filter(Boolean);
  return words.length ? words.map(word => word[0].toUpperCase() + word.slice(1)).join(" ") : "Agent";
}
export function createMcpDispatcher(server: McpServer) {
  const names = new Set(server.tools.map(tool => tool.name));
  const reply = (id: Message["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
  const error = (id: Message["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
  /** One message in, its response out; null for notifications and client responses. */
  return async function dispatch(raw: unknown, session: McpSession = {}) {
    const message = raw as Message;
    if (!message || typeof message !== "object" || message.jsonrpc !== "2.0") return error(null, -32600, "Invalid request");
    const { id, method, params } = message;
    if (typeof method !== "string" || id === undefined || id === null) return null;
    try {
      switch (method) {
        case "initialize": {
          session.client = (params?.clientInfo as McpSession["client"]) ?? null;
          const requested = params?.protocolVersion;
          return reply(id, { protocolVersion: typeof requested === "string" && PROTOCOL_VERSIONS.includes(requested) ? requested : PROTOCOL_VERSIONS[0],
            capabilities: { tools: { listChanged: false } }, serverInfo: server.info, instructions: server.instructions });
        }
        case "ping": return reply(id, {});
        case "tools/list": return reply(id, { tools: server.tools });
        case "tools/call": {
          const name = params?.name;
          if (typeof name !== "string" || !names.has(name)) return error(id, -32602, `Unknown tool: ${String(name)}`);
          return reply(id, await server.callTool(name, params?.arguments ?? {}, agentName(session.client)));
        }
        default: return error(id, -32601, `Method not found: ${method}`);
      }
    } catch (failure) { return error(id, -32603, failure instanceof Error ? failure.message : String(failure)); }
  };
}
