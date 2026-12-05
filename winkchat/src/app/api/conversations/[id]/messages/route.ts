import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getSessionUser, unauthorized, badRequest } from '@/lib/auth'
import { serializeMessage } from '@/lib/server/chat'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const { id } = await params
    const member = await db.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId: id, userId: me.id } },
    })
    if (!member) return unauthorized()

    const limit = Math.min(Number(req.nextUrl.searchParams.get('limit') ?? 30) || 30, 100)
    const cursor = req.nextUrl.searchParams.get('cursor')

    let where: { conversationId: string; createdAt?: { lt: Date }; OR?: unknown[] } = { conversationId: id }
    if (cursor) {
      try {
        const decoded = JSON.parse(Buffer.from(cursor, 'base64').toString('utf-8'))
        const cursorDate = new Date(decoded.createdAt)
        const cursorId = decoded.id
        where = {
          conversationId: id,
          OR: [
            { createdAt: { lt: cursorDate } },
            { createdAt: cursorDate, id: { lt: cursorId } },
          ],
        } as typeof where
      } catch {
        return badRequest('Cursor không hợp lệ')
      }
    }

    const messages = await db.message.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: { sender: true },
    })

    const hasMore = messages.length === limit
    const ordered = [...messages].reverse() // ascending for display
    let nextCursor: string | null = null
    if (hasMore && messages.length > 0) {
      const oldest = messages[messages.length - 1]
      nextCursor = Buffer.from(JSON.stringify({ createdAt: oldest.createdAt.toISOString(), id: oldest.id })).toString('base64')
    }

    return NextResponse.json({
      messages: ordered.map((m) => serializeMessage(m)),
      nextCursor,
      hasMore,
    })
  } catch (e) {
    console.error('messages list error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}

const sendSchema = z.object({
  type: z.enum(['text', 'image', 'emoji']).default('text'),
  content: z.string().max(4000).default(''),
  images: z.array(z.string()).max(9).optional(),
  clientMsgId: z.string().max(64).optional(),
})

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const { id } = await params
    const member = await db.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId: id, userId: me.id } },
    })
    if (!member) return unauthorized()

    const body = await req.json().catch(() => null)
    const parsed = sendSchema.safeParse(body)
    if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ')
    const { type, content, images, clientMsgId } = parsed.data

    if (type === 'text' || type === 'emoji') {
      if (!content.trim()) return badRequest('Tin nhắn trống')
    }
    if (type === 'image' && (!images || images.length === 0)) {
      return badRequest('Thiếu ảnh')
    }

    // Idempotent send
    if (clientMsgId) {
      const existing = await db.message.findFirst({
        where: { senderId: me.id, clientMsgId },
        include: { sender: true },
      })
      if (existing) return NextResponse.json({ message: serializeMessage(existing), duplicated: true })
    }

    const message = await db.message.create({
      data: {
        conversationId: id,
        senderId: me.id,
        type,
        content: type === 'image' ? content : content.trim(),
        images: type === 'image' ? JSON.stringify(images ?? []) : null,
        clientMsgId: clientMsgId ?? null,
      },
      include: { sender: true },
    })

    await db.conversation.update({ where: { id }, data: { lastMessageAt: message.createdAt } })
    await db.conversationMember.update({
      where: { conversationId_userId: { conversationId: id, userId: me.id } },
      data: { lastReadMessageId: message.id },
    })

    // Push to other online members so they get the message instantly
    const otherMembers = await db.conversationMember.findMany({
      where: { conversationId: id, userId: { not: me.id } },
      select: { userId: true },
    })
    if (otherMembers.length > 0) {
      const { notifySocket } = await import('@/lib/auth')
      const dto = serializeMessage(message)
      await notifySocket('new_message', null, { message: dto }, otherMembers.map((m) => m.userId))
    }

    return NextResponse.json({ message: serializeMessage(message) })
  } catch (e) {
    console.error('send message error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
