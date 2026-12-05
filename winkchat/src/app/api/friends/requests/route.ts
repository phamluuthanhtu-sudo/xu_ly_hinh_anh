import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getSessionUser, unauthorized, badRequest } from '@/lib/auth'
import { createNotification } from '@/lib/server/chat'

export async function GET(req: NextRequest) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const rows = await db.friendship.findMany({
      where: {
        status: 'pending',
        OR: [{ requesterId: me.id }, { addresseeId: me.id }],
      },
      include: { requester: true, addressee: true },
      orderBy: { createdAt: 'desc' },
    })

    const incoming = rows
      .filter((r) => r.addresseeId === me.id)
      .map((r) => ({
        id: r.id,
        user: {
          id: r.requester.id,
          username: r.requester.username,
          name: r.requester.name,
          avatarColor: r.requester.avatarColor,
        },
        createdAt: r.createdAt.toISOString(),
      }))

    const outgoing = rows
      .filter((r) => r.requesterId === me.id)
      .map((r) => ({
        id: r.id,
        user: {
          id: r.addressee.id,
          username: r.addressee.username,
          name: r.addressee.name,
          avatarColor: r.addressee.avatarColor,
        },
        createdAt: r.createdAt.toISOString(),
      }))

    return NextResponse.json({ incoming, outgoing })
  } catch (e) {
    console.error('friend requests error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}

const postSchema = z.object({
  username: z.string().optional(),
  userId: z.string().optional(),
})

export async function POST(req: NextRequest) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const body = await req.json().catch(() => null)
    const parsed = postSchema.safeParse(body)
    if (!parsed.success) return badRequest('Dữ liệu không hợp lệ')

    let target = null
    if (parsed.data.userId) {
      target = await db.user.findUnique({ where: { id: parsed.data.userId } })
    } else if (parsed.data.username) {
      target = await db.user.findUnique({ where: { username: parsed.data.username.toLowerCase() } })
    }
    if (!target) return NextResponse.json({ error: 'Không tìm thấy người dùng' }, { status: 404 })
    if (target.id === me.id) return badRequest('Không thể kết bạn với chính mình')

    const existing = await db.friendship.findFirst({
      where: {
        OR: [
          { requesterId: me.id, addresseeId: target.id },
          { requesterId: target.id, addresseeId: me.id },
        ],
      },
    })

    if (existing) {
      if (existing.status === 'accepted') return badRequest('Hai bạn đã là bạn bè')
      if (existing.status === 'pending') {
        if (existing.requesterId === me.id) return badRequest('Lời mời đã được gửi trước đó')
        // They already requested me - auto accept
        const accepted = await db.friendship.update({
          where: { id: existing.id },
          data: { status: 'accepted' },
        })
        await createNotification(existing.requesterId, 'friend_accept', {
          fromUserId: me.id,
          fromName: me.name,
          text: `${me.name} đã chấp nhận lời mời kết bạn`,
        })
        return NextResponse.json({ friendship: { id: accepted.id, status: 'accepted' }, autoAccepted: true })
      }
      // rejected before -> allow re-request
      const friendship = await db.friendship.update({
        where: { id: existing.id },
        data: { status: 'pending', requesterId: me.id, addresseeId: target.id },
      })
      await createNotification(target.id, 'friend_request', {
        fromUserId: me.id,
        fromName: me.name,
        text: `${me.name} muốn kết bạn với bạn`,
      })
      return NextResponse.json({ friendship: { id: friendship.id, status: 'pending' } })
    }

    const friendship = await db.friendship.create({
      data: { requesterId: me.id, addresseeId: target.id, status: 'pending' },
    })
    await createNotification(target.id, 'friend_request', {
      fromUserId: me.id,
      fromName: me.name,
      text: `${me.name} muốn kết bạn với bạn`,
    })
    return NextResponse.json({ friendship: { id: friendship.id, status: 'pending' } })
  } catch (e) {
    console.error('send friend request error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
