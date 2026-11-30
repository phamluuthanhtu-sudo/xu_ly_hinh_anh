import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser, unauthorized } from '@/lib/auth'

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const { id } = await params
    const moment = await db.moment.findUnique({ where: { id } })
    if (!moment) return NextResponse.json({ error: 'Không tìm thấy bài đăng' }, { status: 404 })
    if (moment.authorId !== me.id) return unauthorized()

    await db.moment.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('delete moment error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
