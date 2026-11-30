import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getSessionUser, unauthorized, badRequest } from '@/lib/auth'
import { createNotification } from '@/lib/server/chat'

const schema = z.object({ action: z.enum(['accept', 'reject']) })

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const { id } = await params
    const body = await req.json().catch(() => null)
    const parsed = schema.safeParse(body)
    if (!parsed.success) return badRequest('Hành động không hợp lệ')

    const friendship = await db.friendship.findUnique({
      where: { id },
      include: { requester: true, addressee: true },
    })
    if (!friendship || friendship.addresseeId !== me.id || friendship.status !== 'pending') {
      return NextResponse.json({ error: 'Không tìm thấy lời mời' }, { status: 404 })
    }

    if (parsed.data.action === 'accept') {
      const updated = await db.friendship.update({
        where: { id },
        data: { status: 'accepted' },
      })
      await createNotification(friendship.requesterId, 'friend_accept', {
        fromUserId: me.id,
        fromName: me.name,
        text: `${me.name} đã chấp nhận lời mời kết bạn`,
      })
      return NextResponse.json({ friendship: { id: updated.id, status: updated.status } })
    }

    await db.friendship.update({ where: { id }, data: { status: 'rejected' } })
    return NextResponse.json({ friendship: { id, status: 'rejected' } })
  } catch (e) {
    console.error('accept friend request error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
