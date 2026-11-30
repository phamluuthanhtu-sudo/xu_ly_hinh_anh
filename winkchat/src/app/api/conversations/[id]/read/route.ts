import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser, unauthorized } from '@/lib/auth'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const { id } = await params
    const member = await db.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId: id, userId: me.id } },
    })
    if (!member) return unauthorized()

    const latest = await db.message.findFirst({
      where: { conversationId: id },
      orderBy: { createdAt: 'desc' },
    })
    if (latest) {
      await db.conversationMember.update({
        where: { conversationId_userId: { conversationId: id, userId: me.id } },
        data: { lastReadMessageId: latest.id },
      })
    }
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('mark read error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
