import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser, unauthorized } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const notifications = await db.notification.findMany({
      where: { userId: me.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })
    const unread = notifications.filter((n) => !n.read).length
    return NextResponse.json({
      notifications: notifications.map((n) => ({
        id: n.id,
        type: n.type,
        payload: n.payload,
        read: n.read,
        createdAt: n.createdAt.toISOString(),
      })),
      unread,
    })
  } catch (e) {
    console.error('notifications error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    await db.notification.updateMany({ where: { userId: me.id, read: false }, data: { read: true } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('read notifications error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
