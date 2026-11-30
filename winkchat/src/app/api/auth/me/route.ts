import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getSessionUser, unauthorized, badRequest, publicUser } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req)
  if (!user) return unauthorized()
  return NextResponse.json({ user: publicUser(user) })
}

const patchSchema = z.object({
  name: z.string().trim().min(1, 'Tên không được trống').max(30).optional(),
  bio: z.string().max(120).optional(),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
})

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser(req)
  if (!user) return unauthorized()
  try {
    const body = await req.json().catch(() => null)
    const parsed = patchSchema.safeParse(body)
    if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ')

    const updated = await db.user.update({
      where: { id: user.id },
      data: parsed.data,
    })
    return NextResponse.json({ user: publicUser(updated) })
  } catch (e) {
    console.error('patch me error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
