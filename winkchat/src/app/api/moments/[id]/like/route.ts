import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser, unauthorized, badRequest } from '@/lib/auth'
import { createNotification } from '@/lib/server/chat'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const { id } = await params
    const moment = await db.moment.findUnique({ where: { id }, include: { author: true } })
    if (!moment) return NextResponse.json({ error: 'Không tìm thấy bài đăng' }, { status: 404 })

    const existing = await db.momentLike.findUnique({
      where: { momentId_userId: { momentId: id, userId: me.id } },
    })

    if (existing) {
      await db.momentLike.delete({ where: { id: existing.id } })
      const likeCount = await db.momentLike.count({ where: { momentId: id } })
      return NextResponse.json({ liked: false, likeCount })
    }

    await db.momentLike.create({ data: { momentId: id, userId: me.id } })
    const likeCount = await db.momentLike.count({ where: { momentId: id } })

    if (moment.authorId !== me.id) {
      await createNotification(moment.authorId, 'moment_like', {
        fromUserId: me.id,
        fromName: me.name,
        momentId: id,
        text: `${me.name} đã thích bài đăng của bạn`,
      })
    }

    return NextResponse.json({ liked: true, likeCount })
  } catch (e) {
    console.error('like moment error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
