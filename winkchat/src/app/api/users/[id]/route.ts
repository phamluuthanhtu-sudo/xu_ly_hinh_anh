import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser, unauthorized } from '@/lib/auth'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const { id } = await params
    const user = await db.user.findUnique({ where: { id } })
    if (!user) return NextResponse.json({ error: 'Không tìm thấy người dùng' }, { status: 404 })

    const friendship = await db.friendship.findFirst({
      where: {
        OR: [
          { requesterId: me.id, addresseeId: user.id },
          { requesterId: user.id, addresseeId: me.id },
        ],
      },
    })

    let status = 'none'
    if (friendship) {
      if (friendship.status === 'accepted') status = 'accepted'
      else if (friendship.status === 'pending') status = friendship.requesterId === me.id ? 'pending_out' : 'pending_in'
    }

    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        avatarColor: user.avatarColor,
        bio: user.bio,
      },
      friendship: status,
    })
  } catch (e) {
    console.error('user detail error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
