import { type NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { findDuplicateAlbums, mergeAlbums } from '@/lib/admin-merge/albums'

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

// POST: merge duplicates (see mergeAlbums)
export async function POST(request: NextRequest) {
  const denied = await forbidden()
  if (denied) return denied
  const body = await request.json().catch(() => ({}))
  return mergeAlbums(body)
}

// GET: find duplicates (see findDuplicateAlbums)
export async function GET() {
  const denied = await forbidden()
  if (denied) return denied
  return findDuplicateAlbums()
}
