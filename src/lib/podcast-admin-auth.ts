import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/mobile-auth";
import { isAdmin } from "@/lib/podcast-queries";

/** null when the caller is an admin, otherwise the error response. */
export async function adminOnly(
  request: Request,
): Promise<NextResponse | null> {
  const session = await getAuthSession(request);
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (!(await isAdmin(session.user.id)))
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  return null;
}
