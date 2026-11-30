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
  phone: string | null
  email: string | null
  qrToken: string
  name: string
  avatarColor: string
  bio: string
  token: string
}

export function publicUser(user: {
  id: string
  username: string
  phone?: string | null
  email?: string | null
  qrToken?: string
  name: string
  avatarColor: string
  bio?: string
  token: string
}): SessionUser {
  return {
    id: user.id,
    username: user.username,
    phone: user.phone ?? null,
    email: user.email ?? null,
    qrToken: user.qrToken ?? '',
    name: user.name,
    avatarColor: user.avatarColor,
    bio: user.bio ?? '',
    token: user.token,
  }
}

// ---------- Identifier helpers: login/register by phone / Gmail / username ----------

export type IdentifierKind = 'phone' | 'email' | 'username'
export type Identifier = { kind: IdentifierKind; value: string }

/** Normalize a Vietnamese mobile number to 0xxxxxxxxx. Returns null when invalid. */
export function normalizePhone(input: string): string | null {
  let s = input.replace(/[\s.\-()]/g, '')
  if (s.startsWith('+84')) s = '0' + s.slice(3)
  else if (s.startsWith('84') && s.length === 11) s = '0' + s.slice(2)
  return /^0(3|5|7|8|9)\d{8}$/.test(s) ? s : null
}

/** Normalize an email address. Returns null when invalid. */
export function normalizeEmail(input: string): string | null {
  const s = input.trim().toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 72 ? s : null
}

/** Classify a login/register identifier as phone, email or username. */
export function classifyIdentifier(input: string): Identifier | null {
  const raw = input.trim()
  if (!raw) return null
  const phone = normalizePhone(raw)
  if (phone) return { kind: 'phone', value: phone }
  const email = normalizeEmail(raw)
  if (email) return { kind: 'email', value: email }
  const username = raw.toLowerCase()
  if (/^[a-z0-9_]{3,20}$/.test(username)) return { kind: 'username', value: username }
  return null
}

/** Derive a unique-looking username from an email local part. */
export function usernameFromEmail(email: string): string {
  let base = email.split('@')[0].replace(/[^a-z0-9_]/g, '')
  if (!base || /^[0-9]/.test(base)) base = 'u' + base
  if (base.length < 3) base = base + 'user'
  return base.slice(0, 16)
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

/** Notify the socket service so it can push real-time events to clients.
 * Target either a room ("user:xxx") or a list of userIds. */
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
    // Socket service offline is non-fatal: REST still works.
  }
}
