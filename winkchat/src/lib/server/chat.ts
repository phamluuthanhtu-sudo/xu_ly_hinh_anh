import { db } from '@/lib/db'

export type MessageDTO = {
  id: string
  conversationId: string
  senderId: string
  senderName: string | null
  senderAvatarColor: string | null
  type: string
  content: string
  images: string[]
  clientMsgId: string | null
  createdAt: string
}

export type ConversationDTO = {
  id: string
  type: string
  name: string | null
  groupAvatarColor: string | null
  title: string
  lastMessage: MessageDTO | null
  unread: number
  members: { userId: string; name: string; username: string; avatarColor: string; role: string }[]
  otherUser: { id: string; name: string; username: string; avatarColor: string } | null
  lastMessageAt: string
}

export function serializeMessage(
  m: {
    id: string
    conversationId: string
    senderId: string
    type: string
    content: string
    images: string | null
    clientMsgId: string | null
    createdAt: Date
    sender?: { id: string; name: string; username: string; avatarColor: string } | null
  } | null,
): MessageDTO | null {
  if (!m) return null
  let images: string[] = []
  if (m.images) {
    try {
      const parsed = JSON.parse(m.images)
      if (Array.isArray(parsed)) images = parsed.filter((x) => typeof x === 'string')
    } catch {
      images = []
    }
  }
  return {
    id: m.id,
    conversationId: m.conversationId,
    senderId: m.senderId,
    senderName: m.sender?.name ?? null,
    senderAvatarColor: m.sender?.avatarColor ?? null,
    type: m.type,
    content: m.content,
    images,
    clientMsgId: m.clientMsgId,
    createdAt: m.createdAt.toISOString(),
  }
}

export async function getConversationsForUser(userId: string): Promise<ConversationDTO[]> {
  const memberships = await db.conversationMember.findMany({
    where: { userId },
    include: {
      lastReadMessage: true,
      conversation: {
        include: {
          members: { include: { user: true } },
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { sender: true },
          },
        },
      },
    },
  })

  const conversations = await Promise.all(
    memberships.map(async (membership) => {
      const conv = membership.conversation
      const members = conv.members.map((mm) => ({
        userId: mm.userId,
        name: mm.user.name,
        username: mm.user.username,
        avatarColor: mm.user.avatarColor,
        role: mm.role,
        lastSeenAt: mm.user.lastSeenAt.toISOString(),
      }))

      let title = conv.name ?? ''
      let otherUser: ConversationDTO['otherUser'] = null
      if (conv.type === 'single') {
        const other = conv.members.find((mm) => mm.userId !== userId)
        if (other) {
          otherUser = {
            id: other.user.id,
            name: other.user.name,
            username: other.user.username,
            avatarColor: other.user.avatarColor,
          }
          title = other.user.name
        }
      }

      // Unread: messages newer than my last read point
      let unread = 0
      const lastReadAt = membership.lastReadMessage?.createdAt
      if (lastReadAt) {
        unread = await db.message.count({
          where: {
            conversationId: conv.id,
            createdAt: { gt: lastReadAt },
            NOT: { senderId: userId },
          },
        })
      } else {
        unread = await db.message.count({
          where: {
            conversationId: conv.id,
            NOT: { senderId: userId },
          },
        })
      }

      return {
        id: conv.id,
        type: conv.type,
        name: conv.name,
        groupAvatarColor: conv.groupAvatarColor,
        title,
        lastMessage: serializeMessage(conv.messages[0] ?? null),
        unread,
        members,
        otherUser,
        lastMessageAt: conv.lastMessageAt.toISOString(),
      }
    }),
  )

  conversations.sort((a, b) => (a.lastMessageAt < b.lastMessageAt ? 1 : -1))
  return conversations
}

export async function ensureSingleConversation(userA: string, userB: string) {
  const existing = await db.conversation.findFirst({
    where: {
      type: 'single',
      AND: [{ members: { some: { userId: userA } } }, { members: { some: { userId: userB } } }],
    },
  })
  if (existing) return existing

  const conversation = await db.conversation.create({
    data: {
      type: 'single',
      members: {
        create: [{ userId: userA }, { userId: userB }],
      },
    },
  })
  return conversation
}

export async function createNotification(
  userId: string,
  type: string,
  payload: Record<string, unknown>,
  room?: string,
) {
  const notification = await db.notification.create({
    data: {
      userId,
      type,
      payload: JSON.stringify(payload),
    },
  })
  const { notifySocket } = await import('@/lib/auth')
  await notifySocket('notification', room ?? `user:${userId}`, {
    id: notification.id,
    type: notification.type,
    payload: notification.payload,
    createdAt: notification.createdAt.toISOString(),
  })
  return notification
}
