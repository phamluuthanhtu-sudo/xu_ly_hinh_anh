import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser, unauthorized } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const me = await getSessionUser(req)
  if (!me) return unauthorized()
  try {
    const search = (req.nextUrl.searchParams.get('search') ?? '').trim().toLowerCase()
    if (!search || search.length < 1) {
      return NextResponse.json({ users: [] })
    }

    // Fetch my friendships to map relationship status
    const myFriendships = await db.friendship.findMany({
      where: { OR: [{ requesterId: me.id }, { addresseeId: me.id }] },
    })

    // Search by name / @username / phone number / email
    const digits = search.replace(/\D/g, '')
    const orConditions: Record<string, object>[] = [
      { username: { contains: search } },
      { name: { contains: search } },
      { email: { contains: search } },
    ]
    if (digits.length >= 2) orConditions.push({ phone: { contains: digits } })

    const users = await db.user.findMany({
      where: {
        id: { not: me.id },
        OR: orConditions,
      },
      take: 20,
      orderBy: { username: 'asc' },
    })

    const relOf = (userId: string): string => {
      const f = myFriendships.find((x) => x.requesterId === userId || x.addresseeId === userId)
      if (!f) return 'none'
      if (f.status === 'accepted') return 'accepted'
      if (f.status === 'pending') return f.requesterId === me.id ? 'pending_out' : 'pending_in'
      return 'none'
    }

    return NextResponse.json({
      users: users.map((u) => ({
        id: u.id,
        username: u.username,
        name: u.name,
        avatarColor: u.avatarColor,
        bio: u.bio,
        friendship: relOf(u.id),
      })),
    })
  } catch (e) {
    console.error('users search error', e)
    return NextResponse.json({ error: 'Lỗi máy chủ' }, { status: 500 })
  }
}
