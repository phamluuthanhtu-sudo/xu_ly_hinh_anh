import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser, unauthorized } from '@/lib/auth'

// DELETE /api/friends/:userId - unfriend / cancel request by the OTHER USER's id
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const { id: otherUserId } = await params
    const friendship = await db.friendship.findFirst({
      where: {
        OR: [
          { requesterId: me.id, addresseeId: otherUserId },
          { requesterId: otherUserId, addresseeId: me.id },
        ],
      },
    })
    if (!friendship) {
      return NextResponse.json({ error: 'Không tìm thấy mối quan hệ' }, { status: 404 })
    }
    await db.friendship.delete({ where: { id: friendship.id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('delete friendship error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
