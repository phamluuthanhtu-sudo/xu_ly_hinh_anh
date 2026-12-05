import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getSessionUser, unauthorized, badRequest } from '@/lib/auth'
import { notifySocket } from '@/lib/auth'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const { id } = await params
    const member = await db.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId: id, userId: me.id } },
    })
    if (!member) return unauthorized()

    const members = await db.conversationMember.findMany({
      where: { conversationId: id },
      include: { user: true },
    })

    return NextResponse.json({
      members: members.map((m) => ({
        userId: m.userId,
        name: m.user.name,
        username: m.user.username,
        avatarColor: m.user.avatarColor,
        role: m.role,
        lastSeenAt: m.user.lastSeenAt.toISOString(),
      })),
    })
  } catch (e) {
    console.error('members list error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}

const addSchema = z.object({ userIds: z.array(z.string()).min(1) })

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const { id } = await params
    const member = await db.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId: id, userId: me.id } },
    })
    if (!member) return unauthorized()

    const conversation = await db.conversation.findUnique({ where: { id } })
    if (!conversation || conversation.type !== 'group') return badRequest('Chỉ nhóm chat mới thêm được thành viên')

    const body = await req.json().catch(() => null)
    const parsed = addSchema.safeParse(body)
    if (!parsed.success) return badRequest('Dữ liệu không hợp lệ')

    const existingMembers = await db.conversationMember.findMany({ where: { conversationId: id }, select: { userId: true } })
    const existingIds = new Set(existingMembers.map((m) => m.userId))
    const newIds = Array.from(new Set(parsed.data.userIds.filter((uid) => !existingIds.has(uid))))
    if (newIds.length === 0) return badRequest('Thành viên đã ở trong nhóm')

    const newUsers = await db.user.findMany({ where: { id: { in: newIds } } })
    if (newUsers.length === 0) return badRequest('Không có thành viên hợp lệ')

    await db.conversationMember.createMany({
      data: newUsers.map((u) => ({ conversationId: id, userId: u.id, role: 'member' })),
    })

    await db.message.create({
      data: {
        conversationId: id,
        senderId: me.id,
        type: 'system',
        content: `${me.name} đã thêm ${newUsers.map((u) => u.name).join(', ')} vào nhóm`,
      },
    })

    for (const u of newUsers) {
      await notifySocket('conversation_updated', `user:${u.id}`, { conversationId: id, reason: 'added_to_group' })
    }

    return NextResponse.json({ ok: true, added: newUsers.length })
  } catch (e) {
    console.error('add members error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
