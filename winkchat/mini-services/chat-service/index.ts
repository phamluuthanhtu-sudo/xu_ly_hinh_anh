import { createServer, IncomingMessage, ServerResponse } from 'http'
import { Server as IOServer, Socket } from 'socket.io'
import { PrismaClient } from '@prisma/client'

const PORT = 3003
const DATABASE_URL = process.env.DATABASE_URL || 'file:./db/custom.db'
const INTERNAL_SECRET = process.env.INTERNAL_SECRET || 'dev-internal-secret'

const prisma = new PrismaClient({
  datasources: { db: { url: DATABASE_URL } },
  log: ['error'],
})

// Enable WAL + busy timeout so Next.js and this service can share the SQLite file
async function initDb() {
  try {
    await prisma.$queryRawUnsafe('PRAGMA journal_mode=WAL;')
    await prisma.$queryRawUnsafe('PRAGMA busy_timeout=5000;')
  } catch (e) {
    console.error('PRAGMA init failed', e)
  }
}

type MessagePayload = {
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

function serializeMessage(m: {
  id: string
  conversationId: string
  senderId: string
  type: string
  content: string
  images: string | null
  clientMsgId: string | null
  createdAt: Date
  sender?: { id: string; name: string; username: string; avatarColor: string } | null
}): MessagePayload {
  let images: string[] = []
  if (m.images) {
    try {
      const p = JSON.parse(m.images)
      if (Array.isArray(p)) images = p.filter((x: unknown) => typeof x === 'string')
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

// Presence: userId -> set of socket ids
const onlineUsers = new Map<string, Set<string>>()
// Typing auto-expiry timers: `${conversationId}:${userId}` -> Timer
const typingTimers = new Map<string, ReturnType<typeof setTimeout>>()

const httpServer = createServer((req: IncomingMessage, res: ServerResponse) => {
  const urlPath = (req.url ?? '').split('?')[0]
  if (req.method === 'POST' && urlPath === '/notify') {
    let body = ''
    req.on('data', (chunk: Buffer) => {
      body += chunk.toString()
    })
    req.on('end', () => {
      try {
        if (req.headers['x-internal-secret'] !== INTERNAL_SECRET) {
          res.writeHead(401)
          res.end(JSON.stringify({ error: 'unauthorized' }))
          return
        }
        const data = JSON.parse(body)
        const { event, room, users, payload } = data
        if (event && payload) {
          if (typeof room === 'string') {
            io.to(room).emit(event, payload)
          } else if (Array.isArray(users)) {
            for (const uid of users) io.to(`user:${uid}`).emit(event, payload)
          }
        }
        res.writeHead(200)
        res.end(JSON.stringify({ ok: true }))
      } catch (e) {
        res.writeHead(400)
        res.end(JSON.stringify({ error: 'bad request' }))
      }
    })
    return
  }
  res.writeHead(404)
  res.end()
})

const io = new IOServer(httpServer, {
  // Default path '/socket.io' - the gateway routes by XTransformPort query, not path.
  // (A custom path '/' would make engine.io swallow every HTTP request incl. /notify.)
  cors: { origin: '*', methods: ['GET', 'POST'] },
  pingTimeout: 60000,
  pingInterval: 25000,
  maxHttpBufferSize: 1e6,
})

io.use(async (socket, next) => {
  try {
    const token = (socket.handshake.auth as { token?: string })?.token
    if (!token) return next(new Error('missing token'))
    const user = await prisma.user.findUnique({ where: { token } })
    if (!user) return next(new Error('invalid token'))
    socket.data.userId = user.id
    socket.data.name = user.name
    next()
  } catch (e) {
    next(new Error('auth failed'))
  }
})

/** Broadcast to every member's personal room. Personal rooms are joined at
 * connect time, so this works even for conversations created after connect. */
async function emitToConversationMembers(conversationId: string, event: string, payload: unknown, excludeUserIds: Set<string> = new Set()) {
  const members = await prisma.conversationMember.findMany({
    where: { conversationId },
    select: { userId: true },
  })
  for (const m of members) {
    if (excludeUserIds.has(m.userId)) continue
    io.to(`user:${m.userId}`).emit(event, payload)
  }
}

io.on('connection', async (socket: Socket) => {
  const userId = socket.data.userId as string
  const name = socket.data.name as string

  // Presence bookkeeping
  const wasOnline = onlineUsers.has(userId)
  if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set())
  onlineUsers.get(userId)!.add(socket.id)

  // Join personal room only (stable across conversation creation)
  await socket.join(`user:${userId}`)

  // Broadcast presence transitions
  if (!wasOnline) {
    io.emit('presence', { userId, online: true })
  }
  // Send presence snapshot to this client
  socket.emit('presence_snapshot', { onlineUserIds: Array.from(onlineUsers.keys()) })

  socket.on(
    'send_message',
    async (
      data: {
        conversationId: string
        type?: string
        content?: string
        images?: string[]
        clientMsgId?: string
      },
      ack?: (response: { ok: boolean; clientMsgId?: string; message?: MessagePayload; error?: string }) => void,
    ) => {
      try {
        const conversationId = data?.conversationId
        if (typeof conversationId !== 'string') return ack?.({ ok: false, error: 'bad request' })

        const type = ['text', 'image', 'emoji'].includes(data.type ?? '') ? (data.type as string) : 'text'
        const content = typeof data.content === 'string' ? data.content.slice(0, 4000) : ''
        const images = Array.isArray(data.images) ? data.images.filter((x) => typeof x === 'string').slice(0, 9) : []
        const clientMsgId = typeof data.clientMsgId === 'string' ? data.clientMsgId.slice(0, 64) : undefined

        const membership = await prisma.conversationMember.findUnique({
          where: { conversationId_userId: { conversationId, userId } },
        })
        if (!membership) return ack?.({ ok: false, error: 'not a member' })

        if ((type === 'text' || type === 'emoji') && !content.trim()) {
          return ack?.({ ok: false, error: 'empty message' })
        }
        if (type === 'image' && images.length === 0) {
          return ack?.({ ok: false, error: 'missing images' })
        }

        // Idempotent: same clientMsgId returns the stored message
        if (clientMsgId) {
          const existing = await prisma.message.findFirst({
            where: { senderId: userId, clientMsgId },
            include: { sender: true },
          })
          if (existing) {
            const payload = serializeMessage(existing)
            await emitToConversationMembers(conversationId, 'new_message', { message: payload }, new Set([userId]))
            return ack?.({ ok: true, clientMsgId, message: payload })
          }
        }

        const message = await prisma.message.create({
          data: {
            conversationId,
            senderId: userId,
            type,
            content: type === 'image' ? content : content.trim(),
            images: type === 'image' ? JSON.stringify(images) : null,
            clientMsgId: clientMsgId ?? null,
          },
          include: { sender: true },
        })

        await prisma.conversation.update({
          where: { id: conversationId },
          data: { lastMessageAt: message.createdAt },
        })
        // Sender has obviously read their own message
        await prisma.conversationMember.update({
          where: { conversationId_userId: { conversationId, userId } },
          data: { lastReadMessageId: message.id },
        })

        const payload = serializeMessage(message)
        // Deliver to all members EXCEPT the sender (sender gets the ack).
        // Dedup on client handles the rare overlap.
        await emitToConversationMembers(conversationId, 'new_message', { message: payload }, new Set([userId]))
        ack?.({ ok: true, clientMsgId, message: payload })
      } catch (e) {
        console.error('send_message error', e)
        ack?.({ ok: false, error: 'server error' })
      }
    },
  )

  socket.on('typing', async (data: { conversationId: string; isTyping?: boolean }) => {
    try {
      const conversationId = data?.conversationId
      if (typeof conversationId !== 'string') return
      const isTyping = !!data.isTyping
      const typingPayload = { conversationId, userId, name, isTyping }
      await emitToConversationMembers(conversationId, 'typing', typingPayload, new Set([userId]))
      const key = `${conversationId}:${userId}`
      const timer = typingTimers.get(key)
      if (timer) clearTimeout(timer)
      if (isTyping) {
        // Auto stop after 8s of no updates
        typingTimers.set(
          key,
          setTimeout(() => {
            typingTimers.delete(key)
            emitToConversationMembers(
              conversationId,
              'typing',
              { conversationId, userId, name, isTyping: false },
              new Set([userId]),
            ).catch(() => {})
          }, 8000),
        )
      }
    } catch (e) {
      console.error('typing error', e)
    }
  })

  socket.on('read_message', async (data: { conversationId: string }) => {
    try {
      const conversationId = data?.conversationId
      if (typeof conversationId !== 'string') return
      const membership = await prisma.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId, userId } },
      })
      if (!membership) return
      const latest = await prisma.message.findFirst({
        where: { conversationId },
        orderBy: { createdAt: 'desc' },
      })
      if (latest) {
        await prisma.conversationMember.update({
          where: { conversationId_userId: { conversationId, userId } },
          data: { lastReadMessageId: latest.id },
        })
        await emitToConversationMembers(
          conversationId,
          'read',
          { conversationId, userId, lastReadMessageId: latest.id },
          new Set([userId]),
        )
      }
    } catch (e) {
      console.error('read_message error', e)
    }
  })

  socket.on('disconnect', () => {
    const set = onlineUsers.get(userId)
    if (set) {
      set.delete(socket.id)
      if (set.size === 0) {
        onlineUsers.delete(userId)
        io.emit('presence', { userId, online: false })
        // Record last seen
        prisma.user
          .update({ where: { id: userId }, data: { lastSeenAt: new Date() } })
          .catch((e) => console.error('lastSeen update failed', e))
      }
    }
  })

  socket.on('error', (err) => {
    console.error(`socket error (${socket.id}):`, err)
  })
})

initDb().then(() => {
  httpServer.listen(PORT, () => {
    console.log(`[chat-service] listening on port ${PORT} (socket.io + /notify)`)
  })
})
