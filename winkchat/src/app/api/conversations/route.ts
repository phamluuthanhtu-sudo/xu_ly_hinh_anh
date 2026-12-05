import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getSessionUser, unauthorized, badRequest } from '@/lib/auth'
import { getConversationsForUser, ensureSingleConversation } from '@/lib/server/chat'

export async function GET(req: NextRequest) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const conversations = await getConversationsForUser(me.id)
    return NextResponse.json({ conversations })
  } catch (e) {
    console.error('conversations list error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}

const createSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('single'), userId: z.string() }),
  z.object({ type: z.literal('group'), name: z.string().trim().min(1, 'Tên nhóm không được trống').max(30), memberIds: z.array(z.string()).min(1, 'Chọn ít nhất 1 thành viên') }),
])

export async function POST(req: NextRequest) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const body = await req.json().catch(() => null)
    const parsed = createSchema.safeParse(body)
    if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ')

    if (parsed.data.type === 'single') {
      const target = await db.user.findUnique({ where: { id: parsed.data.userId } })
      if (!target) return NextResponse.json({ error: 'Không tìm thấy người dùng' }, { status: 404 })
      const conversation = await ensureSingleConversation(me.id, target.id)
      // Nudge the other user's clients to refresh their conversation list
      const { notifySocket } = await import('@/lib/auth')
      await notifySocket('conversation_updated', `user:${target.id}`, { conversationId: conversation.id, reason: 'new_conversation' })
      const conversations = await getConversationsForUser(me.id)
      return NextResponse.json({ conversationId: conversation.id, conversations })
    }

    // Group
    const { name, memberIds } = parsed.data
    const uniqueIds = Array.from(new Set(memberIds.filter((id) => id !== me.id)))
    const members = await db.user.findMany({ where: { id: { in: uniqueIds } } })
    if (members.length === 0) return badRequest('Không có thành viên hợp lệ')

    const me_ = await db.user.findUnique({ where: { id: me.id } })
    const conversation = await db.conversation.create({
      data: {
        type: 'group',
        name,
        groupAvatarColor: '#07C160',
        members: {
          create: [
            { userId: me.id, role: 'owner' },
            ...members.map((u) => ({ userId: u.id, role: 'member' })),
          ],
        },
        messages: {
          create: {
            senderId: me.id,
            type: 'system',
            content: `${me_?.name ?? me.name} đã tạo nhóm`,
          },
        },
      },
    })

    // Notify members to refresh their conversation list
    const { notifySocket } = await import('@/lib/auth')
    for (const u of members) {
      await notifySocket('conversation_updated', `user:${u.id}`, { conversationId: conversation.id, reason: 'added_to_group' })
    }

    const conversations = await getConversationsForUser(me.id)
    return NextResponse.json({ conversationId: conversation.id, conversations })
  } catch (e) {
    console.error('create conversation error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
