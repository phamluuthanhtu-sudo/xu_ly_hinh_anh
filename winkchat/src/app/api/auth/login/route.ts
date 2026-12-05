import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import {
  badRequest,
  verifyPassword,
  generateToken,
  publicUser,
  setTokenCookie,
  classifyIdentifier,
} from '@/lib/auth'
import { rateLimit, clientIp, tooManyRequests } from '@/lib/rate-limit'

const schema = z.object({
  identifier: z.string().min(1).max(72).optional(),
  username: z.string().min(1).max(72).optional(), // legacy field
  password: z.string().min(1).max(72),
})

export async function POST(req: NextRequest) {
  // Anti brute-force: 15 login attempts / 5 minutes / IP (relaxed in dev for testing)
  const isDev = process.env.NODE_ENV !== 'production'
  const rl = rateLimit(`login:${clientIp(req)}`, isDev ? 200 : 15, 5 * 60 * 1000)
  if (!rl.ok) return tooManyRequests(rl.retryAfter)

  try {
    const body = await req.json().catch(() => null)
    const parsed = schema.safeParse(body)
    if (!parsed.success) return badRequest('Thiếu tài khoản hoặc mật khẩu')

    const raw = (parsed.data.identifier ?? parsed.data.username ?? '').trim()
    const { password } = parsed.data
    if (!raw) return badRequest('Thiếu tài khoản hoặc mật khẩu')

    // Try phone -> email -> username
    let user = null
    const ident = classifyIdentifier(raw)
    if (ident?.kind === 'phone') {
      user = await db.user.findUnique({ where: { phone: ident.value } })
    } else if (ident?.kind === 'email') {
      user = await db.user.findUnique({ where: { email: ident.value } })
    }
    if (!user && ident?.kind === 'username') {
      user = await db.user.findUnique({ where: { username: ident.value } })
    }
    // Fallback for legacy/odd input: try as username
    if (!user) {
      user = await db.user.findUnique({ where: { username: raw.toLowerCase() } })
    }

    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json({ error: 'Tài khoản hoặc mật khẩu không đúng' }, { status: 401 })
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
