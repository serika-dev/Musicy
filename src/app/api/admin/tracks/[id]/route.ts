import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth/next'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { setTrackTags } from '@/lib/genres'
import {
  ConflictError,
  CreditError,
  claimVersion,
  creditsFromAdminBody,
  getTrackCredits,
  setTrackCredits,
} from '@/lib/credits'

interface RouteContext {
  params: Promise<{ id: string }>
}

// Lightweight status check, used by the admin upload UI to poll rendition
// progress for a track right after publishing it.
export async function GET(_request: NextRequest, { params }: RouteContext) {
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
  const track = await prisma.track.findUnique({
    where: { id },
    select: { id: true, title: true, renditionStatus: true, updatedAt: true },
  })

  if (!track) {
    return NextResponse.json({ message: 'Track not found' }, { status: 404 })
  }

  // The edit form loads credits and the version it edits from here.
  const credits = (await getTrackCredits(prisma, id)).map((c) => ({
    artistId: c.artist.id,
    name: c.artist.name,
    role: c.role,
    joinPhrase: c.joinPhrase,
  }))
  return NextResponse.json({ ...track, credits })
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    // Check if user is admin
    const adminUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true }
    })

    if (!adminUser || adminUser.role !== 'ADMIN') {
      return NextResponse.json({ message: 'Forbidden - Admin access required' }, { status: 403 })
    }

    const { id } = await params
    const body = await request.json()
    const { isPublic, title, genre, year, trackNumber, albumId, coverImageUrl, expectedUpdatedAt } = body

    // Credits: `artists` (ordered) replaces them; a legacy `artistId` sets the lead.
    const credits = await creditsFromAdminBody(await getTrackCredits(prisma, id), body)
    const lead = credits ? (credits.find((c) => (c.role ?? 'primary') === 'primary') ?? credits[0]) : null

    // Check the unique constraint [title, artistId] against the (new) lead.
    if (lead || title) {
      const current = await prisma.track.findUnique({ where: { id }, select: { artistId: true, title: true } })
      const existing = await prisma.track.findFirst({
        where: {
          title: { equals: title || current?.title || '', mode: 'insensitive' },
          artistId: lead?.artistId ?? current?.artistId,
          id: { not: id },
        },
      })
      if (existing) {
        return NextResponse.json({ message: 'A track with this title already exists for that artist' }, { status: 409 })
      }
    }

    const updateData: any = {
      ...(typeof isPublic === 'boolean' && { isPublic }),
      ...(title !== undefined && { title: title?.trim() || undefined }),
      ...(year !== undefined && { year: year ? parseInt(String(year)) : null }),
      ...(trackNumber !== undefined && { trackNumber: trackNumber ? parseInt(String(trackNumber)) : null }),
      ...(coverImageUrl !== undefined && { coverImageUrl: coverImageUrl || null }),
    }

    // Handle albumId separately - allow null to unset album
    if (albumId !== undefined) {
      updateData.albumId = albumId || null
    }

    const updatedTrack = await prisma.$transaction(async (tx) => {
      // A save based on an older version (a stale form after an MCP edit)
      // is rejected instead of overwriting the newer data.
      await claimVersion(tx, 'track', id, expectedUpdatedAt)
      // Tags first so the returned row already carries the new primary genre.
      if (genre !== undefined) await setTrackTags(tx, id, genre)
      await tx.track.update({ where: { id }, data: updateData })
      if (credits) await setTrackCredits(tx, id, credits)
      return tx.track.findUniqueOrThrow({
        where: { id },
        select: {
          id: true,
          title: true,
          isPublic: true,
          genre: true,
          year: true,
          trackNumber: true,
          artistId: true,
          artistDisplay: true,
          albumId: true,
          coverImageUrl: true,
          updatedAt: true,
        },
      })
    })

    return NextResponse.json(updatedTrack)
  } catch (error) {
    if (error instanceof ConflictError) {
      return NextResponse.json({ message: error.message, current: error.current }, { status: 409 })
    }
    if (error instanceof CreditError) {
      return NextResponse.json({ message: error.message }, { status: error.status })
    }
    console.error('Error updating track:', error)
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    // Check if user is admin
    const adminUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true }
    })

    if (!adminUser || adminUser.role !== 'ADMIN') {
      return NextResponse.json({ message: 'Forbidden - Admin access required' }, { status: 403 })
    }

    const { id } = await params

    // Check if track exists
    const track = await prisma.track.findUnique({
      where: { id },
      select: { id: true, title: true, filePath: true }
    })

    if (!track) {
      return NextResponse.json({ message: 'Track not found' }, { status: 404 })
    }

    // Delete track (cascade will handle related records)
    await prisma.track.delete({
      where: { id },
    })

    // TODO: Also delete the actual audio file from R2 storage
    // You can use the deleteFileFromR2 function here

    return NextResponse.json({ message: 'Track deleted successfully' })
  } catch (error) {
    console.error('Error deleting track:', error)
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 })
  }
}
