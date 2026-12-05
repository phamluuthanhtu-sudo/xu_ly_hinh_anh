import { NextRequest, NextResponse } from 'next/server'
import { clearTokenCookie, getSessionUser } from '@/lib/auth'

export async function POST(req: NextRequest) {
  const user = await getSessionUser(req)
  if (user) {
    // Rotate token so the old one becomes invalid
    try {
      const { randomBytes } = await import('crypto')
      const { db } = await import('@/lib/db')
      await db.user.update({ where: { id: user.id }, data: { token: randomBytes(32).toString('hex') } })
    } catch {
      // ignore
    }
  }
  const res = NextResponse.json({ ok: true })
  return clearTokenCookie(res)
}
