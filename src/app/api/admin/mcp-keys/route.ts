import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { generateMcpKey, MCP_KEY_PREFIX } from "@/lib/mcp/admin-server";
import { isAdminUser } from "@/lib/track-import";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id)
    return {
      error: NextResponse.json({ message: "Unauthorized" }, { status: 401 }),
    };
  if (!(await isAdminUser(session.user.id))) {
    return {
      error: NextResponse.json({ message: "Forbidden" }, { status: 403 }),
    };
  }
  return { userId: session.user.id };
}

const mask = (key: string) =>
  `${key.slice(0, MCP_KEY_PREFIX.length + 4)}…${key.slice(-4)}`;

/** The signed-in admin's MCP keys (masked). */
export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  const keys = await prisma.apiKey.findMany({
    where: { userId: auth.userId, key: { startsWith: MCP_KEY_PREFIX } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({
    keys: keys.map((k) => ({
      id: k.id,
      name: k.name,
      preview: mask(k.key),
      createdAt: k.createdAt,
      lastUsed: k.lastUsed,
    })),
  });
}

/** Mint a key. The full key is returned only here. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  const body = await request.json().catch(() => ({}));
  const name =
    String(body?.name || "")
      .trim()
      .slice(0, 60) || "MCP";
  const created = await prisma.apiKey.create({
    data: { name: `MCP: ${name}`, key: generateMcpKey(), userId: auth.userId },
  });
  return NextResponse.json({
    id: created.id,
    name: created.name,
    key: created.key,
  });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  const id = request.nextUrl.searchParams.get("id");
  if (!id)
    return NextResponse.json({ message: "id is required" }, { status: 400 });
  const { count } = await prisma.apiKey.deleteMany({
    where: { id, userId: auth.userId, key: { startsWith: MCP_KEY_PREFIX } },
  });
  if (count === 0)
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  return NextResponse.json({ success: true });
}
