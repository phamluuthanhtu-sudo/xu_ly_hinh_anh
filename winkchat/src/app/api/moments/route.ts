import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getSessionUser, unauthorized, badRequest, notifySocket } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const limit = Math.min(Number(req.nextUrl.searchParams.get('limit') ?? 10) || 10, 30)
    const cursor = req.nextUrl.searchParams.get('cursor')
    const authorId = req.nextUrl.searchParams.get('authorId') // profile filter

    // Feed = self + accepted friends
    const friendships = await db.friendship.findMany({
      where: {
        status: 'accepted',
        OR: [{ requesterId: me.id }, { addresseeId: me.id }],
      },
      select: { requesterId: true, addresseeId: true },
    })
    const authorIds = [me.id, ...friendships.map((f) => (f.requesterId === me.id ? f.addresseeId : f.requesterId))]
    const feedAuthors = authorId ? authorIds.filter((id) => id === authorId) : authorIds

    let where: { authorId: { in: string[] }; createdAt?: { lt: Date } } = { authorId: { in: feedAuthors } }
    if (cursor) {
      try {
        const decoded = JSON.parse(Buffer.from(cursor, 'base64').toString('utf-8'))
        where = { ...where, createdAt: { lt: new Date(decoded.createdAt) } }
      } catch {
        return badRequest('Cursor không hợp lệ')
      }
    }

    const moments = await db.moment.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        author: true,
        likes: { include: { user: true } },
        comments: { orderBy: { createdAt: 'asc' }, include: { author: true, parent: true } },
      },
    })

    const hasMore = moments.length === limit
    let nextCursor: string | null = null
    if (hasMore && moments.length > 0) {
      const oldest = moments[moments.length - 1]
      nextCursor = Buffer.from(JSON.stringify({ createdAt: oldest.createdAt.toISOString() })).toString('base64')
    }

    return NextResponse.json({
      moments: moments.map((m) => ({
        id: m.id,
        author: {
          id: m.author.id,
          name: m.author.name,
          username: m.author.username,
          avatarColor: m.author.avatarColor,
        },
        content: m.content,
        images: (() => {
          try {
            const p = JSON.parse(m.images)
            return Array.isArray(p) ? p : []
          } catch {
            return []
          }
        })(),
        createdAt: m.createdAt.toISOString(),
        likeCount: m.likes.length,
        likedByMe: m.likes.some((l) => l.userId === me.id),
        likes: m.likes.map((l) => ({ userId: l.userId, name: l.user.name })),
        comments: m.comments.map((c) => ({
          id: c.id,
          author: { id: c.author.id, name: c.author.name, avatarColor: c.author.avatarColor },
          parentId: c.parentId,
          parentAuthorName: c.parent?.author?.name ?? null,
          content: c.content,
          createdAt: c.createdAt.toISOString(),
        })),
      })),
      nextCursor,
      hasMore,
    })
  } catch (e) {
    console.error('moments feed error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}

const createSchema = z.object({
  content: z.string().max(2000).optional(),
  images: z.array(z.string()).max(9).optional(),
})

export async function POST(req: NextRequest) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const body = await req.json().catch(() => null)
    const parsed = createSchema.safeParse(body)
    if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ')
    const { content, images } = parsed.data

    const trimmed = (content ?? '').trim()
    if (!trimmed && (!images || images.length === 0)) {
      return badRequest('Bài đăng trống')
    }

    const moment = await db.moment.create({
      data: {
        authorId: me.id,
        content: trimmed,
        images: JSON.stringify(images ?? []),
      },
    })

    // Tell friends to refresh their feed (no persistent notification for feed posts)
    const friendships = await db.friendship.findMany({
      where: {
        status: 'accepted',
        OR: [{ requesterId: me.id }, { addresseeId: me.id }],
      },
      select: { requesterId: true, addresseeId: true },
    })
    const friendIds = friendships.map((f) => (f.requesterId === me.id ? f.addresseeId : f.requesterId))
    for (const fid of friendIds) {
      await notifySocket('moments_updated', `user:${fid}`, { momentId: moment.id, fromUserId: me.id })
    }

    return NextResponse.json({
      moment: {
        id: moment.id,
        author: { id: me.id, name: me.name, username: me.username, avatarColor: me.avatarColor },
        content: moment.content,
        images,
        createdAt: moment.createdAt.toISOString(),
        likeCount: 0,
        likedByMe: false,
        likes: [],
        comments: [],
      },
    })
  } catch (e) {
    console.error('create moment error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
