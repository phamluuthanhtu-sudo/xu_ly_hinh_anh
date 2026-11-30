import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { badRequest, verifyPassword, generateToken, publicUser, setTokenCookie } from '@/lib/auth'

const schema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
})

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)
    const parsed = schema.safeParse(body)
    if (!parsed.success) return badRequest('Thiếu tên đăng nhập hoặc mật khẩu')

    const user = await db.user.findUnique({ where: { username: parsed.data.username.toLowerCase() } })
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return NextResponse.json({ error: 'Tên đăng nhập hoặc mật khẩu không đúng' }, { status: 401 })
    }

    const token = generateToken()
    await db.user.update({ where: { id: user.id }, data: { token, lastSeenAt: new Date() } })

    const res = NextResponse.json({ user: publicUser({ ...user, token }) })
    return setTokenCookie(res, token)
  } catch (e) {
    console.error('login error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
