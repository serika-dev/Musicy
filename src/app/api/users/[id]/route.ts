import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function GET(_request: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        // Public: never add email here. /api/user/profile has the signed-in user's own.
        username: true,
        displayName: true,
        avatarUrl: true,
        isPremium: true,
        role: true,
        createdAt: true,
        _count: {
          select: {
            playlists: {
              where: {
                isPublic: true // Only count public playlists
              }
            },
            likedTracks: true,
            // Remove tracks count - users don't directly own tracks, tracks belong to artists
          }
        }
      }
    })

    if (!user) {
      return NextResponse.json({ message: 'User not found' }, { status: 404 })
    }

    return NextResponse.json(user)
  } catch (error) {
    console.error('Error fetching user profile:', error)
    return NextResponse.json({ message: 'Internal server error' }, { status: 500 })
  }
}
