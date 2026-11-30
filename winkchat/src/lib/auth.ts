import { randomBytes, scryptSync, timingSafeEqual } from 'crypto'
import { db } from '@/lib/db'
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

export const TOKEN_COOKIE = 'wink_token'
export const TOKEN_MAX_AGE = 60 * 60 * 24 * 30 // 30 days

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${hash}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  try {
    const candidate = scryptSync(password, salt, 64)
    const expected = Buffer.from(hash, 'hex')
    if (candidate.length !== expected.length) return false
    return timingSafeEqual(candidate, expected)
  } catch {
    return false
  }
}

export function generateToken(): string {
  return randomBytes(32).toString('hex')
}

export type SessionUser = {
  id: string
  username: string
  name: string
  avatarColor: string
  bio: string
  token: string
}

export function publicUser(user: {
  id: string
  username: string
  name: string
  avatarColor: string
  bio?: string
  token: string
}): SessionUser {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    avatarColor: user.avatarColor,
    bio: user.bio ?? '',
    token: user.token,
  }
}

export async function getSessionUser(req: NextRequest) {
  const authHeader = req.headers.get('authorization') || ''
  let token: string | null = null
  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7)
  }
  if (!token) {
    token = req.cookies.get(TOKEN_COOKIE)?.value ?? null
  }
  if (!token) return null
  try {
    const user = await db.user.findUnique({ where: { token } })
    return user
  } catch {
    return null
  }
}

export function unauthorized(): NextResponse {
  return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
}

export function badRequest(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 400 })
}

export function setTokenCookie(res: NextResponse, token: string): NextResponse {
  res.cookies.set(TOKEN_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: TOKEN_MAX_AGE,
    path: '/',
  })
  return res
}

export function clearTokenCookie(res: NextResponse): NextResponse {
  res.cookies.set(TOKEN_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 0,
    path: '/',
  })
  return res
}

/** Notify socket service để đẩy real-time events cho clients.
 * Nhắm vào room ("user:xxx") hoặc danh sách userIds. */
export async function notifySocket(event: string, room: string, payload: unknown): Promise<void>
export async function notifySocket(event: string, room: string | null, payload: unknown, users?: string[]): Promise<void>
export async function notifySocket(event: string, room: string | null, payload: unknown, users?: string[]): Promise<void> {
  try {
    const res = await fetch('http://127.0.0.1:3003/notify', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-internal-secret': process.env.INTERNAL_SECRET ?? 'dev-internal-secret',
      },
      body: JSON.stringify({ event, room, users, payload }),
    })
    if (!res.ok) {
      console.warn('notifySocket responded', res.status)
    }
  } catch {
    // Socket service offline không fatal: REST vẫn hoạt động.
  }
}
