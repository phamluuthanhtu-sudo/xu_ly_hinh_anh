import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getSessionUser, unauthorized, badRequest } from '@/lib/auth'
import { createNotification } from '@/lib/server/chat'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const { id } = await params
    const comments = await db.momentComment.findMany({
      where: { momentId: id },
      orderBy: { createdAt: 'asc' },
      include: { author: true, parent: { include: { author: true } } },
    })
    return NextResponse.json({
      comments: comments.map((c) => ({
        id: c.id,
        author: { id: c.author.id, name: c.author.name, avatarColor: c.author.avatarColor },
        parentId: c.parentId,
        parentAuthorName: c.parent?.author?.name ?? null,
        content: c.content,
        createdAt: c.createdAt.toISOString(),
      })),
    })
  } catch (e) {
    console.error('comments list error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}

const commentSchema = z.object({
  content: z.string().trim().min(1, 'Bình luận trống').max(500),
  parentId: z.string().optional(),
})

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const { id } = await params
    const moment = await db.moment.findUnique({ where: { id }, include: { author: true } })
    if (!moment) return NextResponse.json({ error: 'Không tìm thấy bài đăng' }, { status: 404 })

    const body = await req.json().catch(() => null)
    const parsed = commentSchema.safeParse(body)
    if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ')

    let parent = null
    if (parsed.data.parentId) {
      parent = await db.momentComment.findUnique({ where: { id: parsed.data.parentId }, include: { author: true } })
      if (!parent || parent.momentId !== id) return badRequest('Bình luận gốc không hợp lệ')
    }

    const comment = await db.momentComment.create({
      data: {
        momentId: id,
        authorId: me.id,
        parentId: parent?.id ?? null,
        content: parsed.data.content,
      },
      include: { author: true, parent: { include: { author: true } } },
    })

    // Notify the moment author (if not me and not replying to myself on own post)
    if (moment.authorId !== me.id) {
      await createNotification(moment.authorId, 'moment_comment', {
        fromUserId: me.id,
        fromName: me.name,
        momentId: id,
        text: `${me.name} đã bình luận bài đăng của bạn`,
        content: comment.content,
      })
    }
    // Notify parent comment author (reply), if different from me and moment author
    if (parent && parent.authorId !== me.id && parent.authorId !== moment.authorId) {
      await createNotification(parent.authorId, 'moment_comment', {
        fromUserId: me.id,
        fromName: me.name,
        momentId: id,
        text: `${me.name} đã trả lời bình luận của bạn`,
        content: comment.content,
      })
    }

    return NextResponse.json({
      comment: {
        id: comment.id,
        author: { id: comment.author.id, name: comment.author.name, avatarColor: comment.author.avatarColor },
        parentId: comment.parentId,
        parentAuthorName: comment.parent?.author?.name ?? null,
        content: comment.content,
        createdAt: comment.createdAt.toISOString(),
      },
    })
  } catch (e) {
    console.error('create comment error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
