import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { setAlbumTags } from '@/lib/genres'
import {
  ConflictError,
  CreditError,
  claimVersion,
  creditsFromAdminBody,
  getAlbumCredits,
  setAlbumCredits,
} from '@/lib/credits'

interface RouteContext {
  params: Promise<{ id: string }>
}

async function requireAdmin() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  const adminUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true },
  })
  if (adminUser?.role !== 'ADMIN')
    return NextResponse.json({ message: 'Forbidden - Admin access required' }, { status: 403 })
  return null
}

// The edit form loads the album's credits and the version it edits from here.
export async function GET(_request: NextRequest, { params }: RouteContext) {
  const denied = await requireAdmin()
  if (denied) return denied
  const { id } = await params
  const album = await prisma.album.findUnique({
    where: { id },
    select: { id: true, title: true, updatedAt: true },
  })
  if (!album) return NextResponse.json({ message: 'Album not found' }, { status: 404 })
  const credits = (await getAlbumCredits(prisma, id)).map((c) => ({
    artistId: c.artist.id,
    name: c.artist.name,
    role: c.role,
    joinPhrase: c.joinPhrase,
  }))
  return NextResponse.json({ ...album, credits })
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const adminUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true }
    })

    if (!adminUser || adminUser.role !== 'ADMIN') {
      return NextResponse.json({ message: 'Forbidden - Admin access required' }, { status: 403 })
    }

    const { id } = await params
    const body = await request.json()
    const { title, description, coverImageUrl, genre, isPublic, albumType, releaseDate, expectedUpdatedAt } = body

    // Credits: `artists` (ordered) replaces them; a legacy `artistId` sets the lead.
    const credits = await creditsFromAdminBody(await getAlbumCredits(prisma, id), body)
    const lead = credits ? (credits.find((c) => (c.role ?? 'primary') === 'primary') ?? credits[0]) : null

    // Check the unique constraint [title, artistId] against the (new) lead.
    if (lead || title) {
      const current = await prisma.album.findUnique({ where: { id }, select: { artistId: true, title: true } })
      const existing = await prisma.album.findFirst({
        where: {
          title: { equals: title || current?.title || '', mode: 'insensitive' },
          artistId: lead?.artistId ?? current?.artistId,
          id: { not: id },
        },
      })
      if (existing) {
        return NextResponse.json({ message: 'An album with this title already exists for that artist' }, { status: 409 })
      }
    }

    const updateData: any = {
      ...(title !== undefined && { title: title?.trim() || undefined }),
      ...(description !== undefined && { description: description || null }),
      ...(coverImageUrl !== undefined && { coverImageUrl: coverImageUrl || null }),
      ...(typeof isPublic === 'boolean' && { isPublic }),
      ...(albumType && { albumType }),
    }

    // Handle releaseDate - allow null to unset
    if (releaseDate !== undefined) {
      updateData.releaseDate = releaseDate ? new Date(releaseDate) : null
    }

    const updatedAlbum = await prisma.$transaction(async (tx) => {
      // Reject a save based on an older version instead of overwriting.
      await claimVersion(tx, 'album', id, expectedUpdatedAt)
      // Tags first so the returned row already carries the new primary genre.
      if (genre !== undefined) await setAlbumTags(tx, id, genre)
      await tx.album.update({ where: { id }, data: updateData })
      if (credits) await setAlbumCredits(tx, id, credits)
      return tx.album.findUniqueOrThrow({ where: { id } })
    })

    return NextResponse.json(updatedAlbum)
  } catch (error) {
    if (error instanceof ConflictError) {
      return NextResponse.json({ message: error.message, current: error.current }, { status: 409 })
    }
    if (error instanceof CreditError) {
      return NextResponse.json({ message: error.message }, { status: error.status })
    }
    console.error('Error updating album:', error)
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const adminUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true }
    })

    if (!adminUser || adminUser.role !== 'ADMIN') {
      return NextResponse.json({ message: 'Forbidden - Admin access required' }, { status: 403 })
    }

    const { id } = await params

    const album = await prisma.album.findUnique({
      where: { id },
      select: { id: true, title: true }
    })

    if (!album) {
      return NextResponse.json({ message: 'Album not found' }, { status: 404 })
    }

    await prisma.album.delete({
      where: { id },
    })

    return NextResponse.json({ message: 'Album deleted successfully' })
  } catch (error) {
    console.error('Error deleting album:', error)
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 })
  }
}
