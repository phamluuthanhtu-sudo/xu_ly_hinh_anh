import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser, unauthorized } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const friendships = await db.friendship.findMany({
      where: {
        status: 'accepted',
        OR: [{ requesterId: me.id }, { addresseeId: me.id }],
      },
      include: {
        requester: true,
        addressee: true,
      },
    })

    const friends = friendships.map((f) => {
      const other = f.requesterId === me.id ? f.addressee : f.requester
      return {
        id: other.id,
        username: other.username,
        name: other.name,
        avatarColor: other.avatarColor,
        bio: other.bio,
        lastSeenAt: other.lastSeenAt.toISOString(),
      }
    })

    friends.sort((a, b) => a.name.localeCompare(b.name, 'vi'))
    return NextResponse.json({ friends })
  } catch (e) {
    console.error('friends list error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
