import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  authenticateMcpRequest,
  createAdminMcpServer,
} from "@/lib/mcp/admin-server";
import { getAppUrl } from "@/lib/seo";

export const maxDuration = 300;
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Admin MCP endpoint (Streamable HTTP, stateless JSON responses).
 *
 *   claude mcp add --transport http musicy https://music.serika.dev/api/mcp \
 *     --header "Authorization: Bearer musicy_mcp_…"
 *
 * Keys are created in Admin → Upload → MCP access.
 */
function jsonRpcError(
  status: number,
  message: string,
  headers: Record<string, string> = {},
) {
  return new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      error: { code: -32001, message },
      id: null,
    }),
    { status, headers: { "Content-Type": "application/json", ...headers } },
  );
}

function originAllowed(request: Request): boolean {
  // Streamable HTTP servers must reject cross-origin browser requests
  // (DNS-rebinding protection). Non-browser clients send no Origin.
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(getAppUrl()).origin;
  } catch {
    return false;
  }
}

async function handle(request: Request): Promise<Response> {
  if (!originAllowed(request)) return jsonRpcError(403, "Origin not allowed");

  const admin = await authenticateMcpRequest(request);
  if (!admin) {
    return jsonRpcError(
      401,
      "Missing or invalid Musicy MCP key (create one in Admin → Upload → MCP access)",
      {
        "WWW-Authenticate": 'Bearer realm="musicy-admin-mcp"',
      },
    );
  }

  const server = createAdminMcpServer(admin);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless: each request stands alone
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    // JSON responses are fully buffered by now; release the per-request server.
    void server.close();
  }
}

export async function POST(request: Request) {
  return handle(request);
}

// Stateless server: no standalone SSE stream and no sessions to delete.
export async function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}

export async function DELETE() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
