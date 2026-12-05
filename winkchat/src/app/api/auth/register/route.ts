import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import {
  badRequest,
  hashPassword,
  generateToken,
  publicUser,
  setTokenCookie,
  classifyIdentifier,
  usernameFromEmail,
} from '@/lib/auth'
import { rateLimit, clientIp, tooManyRequests } from '@/lib/rate-limit'

const schema = z.object({
  // Accept the new `identifier` (phone / Gmail / username) and keep
  // the legacy `username` field for backwards compatibility.
  identifier: z.string().min(3).max(72).optional(),
  username: z.string().min(3).max(72).optional(),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự').max(72),
  name: z.string().trim().min(1).max(30).optional(),
})

// Simple deterministic palette for avatar colors
const PALETTE = ['#07C160', '#E67E22', '#9B59B6', '#E74C3C', '#16A085', '#2980B9', '#8E44AD', '#D35400', '#C0392B', '#27AE60']

function colorFromString(s: string): string {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return PALETTE[h % PALETTE.length]
}

export async function POST(req: NextRequest) {
  // Anti brute-force: 10 registrations / hour / IP (relaxed in dev for testing)
  const isDev = process.env.NODE_ENV !== 'production'
  const rl = rateLimit(`register:${clientIp(req)}`, isDev ? 200 : 10, 60 * 60 * 1000)
  if (!rl.ok) return tooManyRequests(rl.retryAfter)

  try {
    const body = await req.json().catch(() => null)
    const parsed = schema.safeParse(body)
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ')
    }
    const { password, name } = parsed.data
    const rawIdentifier = (parsed.data.identifier ?? parsed.data.username ?? '').trim()
    if (!rawIdentifier) return badRequest('Vui lòng nhập SĐT, Gmail hoặc tên đăng nhập')

    const ident = classifyIdentifier(rawIdentifier)
    if (!ident) {
      return badRequest('Tài khoản không hợp lệ. Dùng SĐT (0xxxxxxxxx), Gmail hoặc tên đăng nhập (3-20 ký tự)')
    }

    let phone: string | null = null
    let email: string | null = null
    let username: string
    let displayName: string

    if (ident.kind === 'phone') {
      phone = ident.value
      username = `sdt${ident.value}` // stable, unique because the phone is unique
      displayName = name?.trim() || phone
    } else if (ident.kind === 'email') {
      email = ident.value
      username = usernameFromEmail(ident.value)
      displayName = name?.trim() || ident.value.split('@')[0]
    } else {
      username = ident.value
      displayName = name?.trim() || ident.value
    }

    // Ensure username uniqueness (derived usernames from email may collide)
    let finalUsername = username
    for (let attempt = 0; attempt < 6; attempt++) {
      const exists = await db.user.findUnique({ where: { username: finalUsername } })
      if (!exists) break
      if (attempt === 5) return badRequest('Tên đăng nhập đã tồn tại, vui lòng chọn tên khác')
      finalUsername = `${username.slice(0, 12)}${Math.floor(1000 + Math.random() * 9000)}`
    }

    if (phone) {
      const existsPhone = await db.user.findUnique({ where: { phone } })
      if (existsPhone) return badRequest('Số điện thoại này đã được đăng ký')
    }
    if (email) {
      const existsEmail = await db.user.findUnique({ where: { email } })
      if (existsEmail) return badRequest('Gmail này đã được đăng ký')
    }

    const token = generateToken()
    const user = await db.user.create({
      data: {
        username: finalUsername,
        phone,
        email,
        passwordHash: hashPassword(password),
        name: displayName,
        avatarColor: colorFromString(finalUsername),
        token,
        bio: '',
      },
    })

    const res = NextResponse.json({ user: publicUser(user) })
    return setTokenCookie(res, token)
  } catch (e) {
    console.error('register error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
