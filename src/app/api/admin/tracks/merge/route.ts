import { type NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { findDuplicateTracks, mergeTracks } from '@/lib/admin-merge/tracks'

async function forbidden(): Promise<NextResponse | null> {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  }
  const adminUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  })
  if (!adminUser || adminUser.role !== 'ADMIN') {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 })
  }
  return null
}

// POST: merge duplicates (see mergeTracks)
export async function POST(request: NextRequest) {
  const denied = await forbidden()
  if (denied) return denied
  const body = await request.json().catch(() => ({}))
  return mergeTracks(body)
}

// GET: find duplicates (see findDuplicateTracks)
export async function GET() {
  const denied = await forbidden()
  if (denied) return denied
  return findDuplicateTracks()
}
