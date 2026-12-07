import { NextRequest, NextResponse } from "next/server"
import { timingSafeEqual } from "node:crypto"
import { prisma } from "@/lib/db"

// No built-in fallback: the old default key was public, so anyone could change premium status.
const PUBLIC_DEFAULT_KEY = "serika-internal-auth-key-change-in-production"
// Accounts calls this with its shared service key, which Musicy keeps as SERIKA_ACCOUNTS_INTERNAL_KEY.
const INTERNAL_SERVICE_KEY =
  process.env.AUTH_SERVICE_INTERNAL_KEY || process.env.INTERNAL_SERVICE_KEY || process.env.SERIKA_ACCOUNTS_INTERNAL_KEY || ""

function keyMatches(provided: string | null): boolean {
  if (!provided || !INTERNAL_SERVICE_KEY || INTERNAL_SERVICE_KEY === PUBLIC_DEFAULT_KEY) return false
  const a = Buffer.from(provided)
  const b = Buffer.from(INTERNAL_SERVICE_KEY)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function POST(req: NextRequest) {
  try {
    if (!INTERNAL_SERVICE_KEY || INTERNAL_SERVICE_KEY === PUBLIC_DEFAULT_KEY) {
      console.error("[Internal] sync-premium refused: no service key is set (AUTH_SERVICE_INTERNAL_KEY / SERIKA_ACCOUNTS_INTERNAL_KEY), or it is the public default")
      return NextResponse.json({ error: "Service key not configured", success: false }, { status: 503 })
    }
    if (!keyMatches(req.headers.get("x-service-key"))) {
      return NextResponse.json({ error: "Invalid service key", success: false }, { status: 401 })
    }

    const { email, isPremium, subscriptionStatus } = await req.json()

    if (!email) {
      return NextResponse.json({ error: "email is required", success: false }, { status: 400 })
    }

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    })

    if (!user) {
      return NextResponse.json({ error: "User not found", success: false }, { status: 404 })
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        isPremium: !!isPremium,
        subscriptionStatus: subscriptionStatus || null,
      },
    })

    console.log(`[Internal] Premium status synced for ${email}: isPremium=${isPremium}, status=${subscriptionStatus}`)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error syncing premium status:", error)
    return NextResponse.json({ error: "Internal server error", success: false }, { status: 500 })
  }
}
