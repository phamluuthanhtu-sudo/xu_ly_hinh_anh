import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser, unauthorized, badRequest } from '@/lib/auth'

/**
 * GET /api/users/qr?token=xxxxx
 * Resolves a "add friend" QR token (or a full URL containing ?add=token)
 * into the target user + my current friendship with them.
 * Used by the QR scanner and the ?add= deep link.
 */
export async function GET(req: NextRequest) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    let raw = (req.nextUrl.searchParams.get('token') ?? '').trim()
    if (!raw) return badRequest('Thiếu mã QR')

    // Accept a full URL like https://host/?add=token
    if (raw.includes('://') || raw.startsWith('/?')) {
      try {
        const url = new URL(raw.startsWith('/?') ? `http://localhost${raw}` : raw)
        const add = url.searchParams.get('add')
        if (add) raw = add
      } catch {
        // fallthrough: treat as raw token
      }
    }

    if (!/^[a-zA-Z0-9_-]{5,64}$/.test(raw)) {
      return NextResponse.json({ error: 'Mã QR không hợp lệ' }, { status: 404 })
    }

    const user = await db.user.findUnique({ where: { qrToken: raw } })
    if (!user) return NextResponse.json({ error: 'Mã QR không hợp lệ hoặc đã hết hạn' }, { status: 404 })

    const friendship = await db.friendship.findFirst({
      where: {
        OR: [
          { requesterId: me.id, addresseeId: user.id },
          { requesterId: user.id, addresseeId: me.id },
        ],
      },
    })

    let status = 'none'
    if (friendship) {
      if (friendship.status === 'accepted') status = 'accepted'
      else if (friendship.status === 'pending') status = friendship.requesterId === me.id ? 'pending_out' : 'pending_in'
    }

    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        avatarColor: user.avatarColor,
        bio: user.bio,
      },
      friendship: status,
      isMe: user.id === me.id,
    })
  } catch (e) {
    console.error('qr resolve error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
