import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { badRequest, hashPassword, generateToken, publicUser, setTokenCookie } from '@/lib/auth'

const schema = z.object({
  username: z
    .string()
    .min(3, 'Tên đăng nhập tối thiểu 3 ký tự')
    .max(20, 'Tên đăng nhập tối đa 20 ký tự')
    .regex(/^[a-zA-Z0-9_]+$/, 'Chỉ cho phép chữ, số và dấu gạch dưới'),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự').max(72),
  name: z.string().trim().min(1).max(30).optional(),
})

// Bảng màu xác định cho avatar
const PALETTE = ['#07C160', '#E67E22', '#9B59B6', '#E74C3C', '#16A085', '#2980B9', '#8E44AD', '#D35400', '#C0392B', '#27AE60']

function colorFromString(s: string): string {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return PALETTE[h % PALETTE.length]
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)
    const parsed = schema.safeParse(body)
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ')
    }
    const { username, password, name } = parsed.data
    const normalized = username.toLowerCase()

    const existing = await db.user.findUnique({ where: { username: normalized } })
    if (existing) {
      return badRequest('Tên đăng nhập đã tồn tại')
    }

    const token = generateToken()
    const user = await db.user.create({
      data: {
        username: normalized,
        passwordHash: hashPassword(password),
        name: name?.trim() || username,
        avatarColor: colorFromString(normalized),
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
