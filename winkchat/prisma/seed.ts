/* Seed demo data for WinkChat. Run: bun prisma/seed.ts */
import { randomBytes, scryptSync } from 'crypto'
import { PrismaClient } from '@prisma/client'
import sharp from 'sharp'
import { mkdir } from 'fs/promises'
import path from 'path'

const DATABASE_URL = process.env.DATABASE_URL || 'file:./db/custom.db'
const prisma = new PrismaClient({ datasources: { db: { url: DATABASE_URL } }, log: ['error'] })

const PALETTE = ['#07C160', '#E67E22', '#9B59B6', '#E74C3C', '#16A085', '#2980B9', '#8E44AD', '#D35400', '#C0392B', '#27AE60']

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${hash}`
}

function colorFromString(s: string): string {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return PALETTE[h % PALETTE.length]
}

const mins = (n: number) => n * 60 * 1000
const now = Date.now()

async function makeSeedImage(id: string, c1: string, c2: string, label: string): Promise<string> {
  const uploadsDir = path.join(process.cwd(), 'public', 'uploads')
  await mkdir(uploadsDir, { recursive: true })
  const filename = `seed_${id}.jpg`
  const svg = `<svg width="800" height="600" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${c1}"/>
      <stop offset="100%" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect width="800" height="600" fill="url(#g)"/>
  <circle cx="620" cy="140" r="90" fill="rgba(255,255,255,0.25)"/>
  <circle cx="150" cy="480" r="140" fill="rgba(255,255,255,0.15)"/>
  <circle cx="400" cy="520" r="60" fill="rgba(255,255,255,0.2)"/>
  <text x="400" y="320" font-family="Arial, sans-serif" font-size="72" fill="rgba(255,255,255,0.92)" text-anchor="middle" font-weight="bold">${label}</text>
</svg>`
  await sharp(Buffer.from(svg)).jpeg({ quality: 82 }).toFile(path.join(uploadsDir, filename))
  return `/uploads/${filename}`
}

async function main() {
  console.log('Seeding WinkChat demo data...')

  // Wipe existing data (demo only)
  await prisma.notification.deleteMany()
  await prisma.message.deleteMany()
  await prisma.conversationMember.deleteMany()
  await prisma.conversation.deleteMany()
  await prisma.momentComment.deleteMany()
  await prisma.momentLike.deleteMany()
  await prisma.moment.deleteMany()
  await prisma.friendship.deleteMany()
  await prisma.user.deleteMany()

  // ---------- Users ----------
  const userDefs = [
    { username: 'minhnguyen', name: 'Nguyễn Minh', bio: 'Coffee riêng buồn ☕', phone: '0901234567', email: 'minhnguyen@gmail.com' },
    { username: 'thuha', name: 'Thu Hà', bio: 'Sống là để trải nghiệm', phone: '0912345678', email: 'thuha@gmail.com' },
    { username: 'quocbao', name: 'Quốc Bảo', bio: 'Code mỗi ngày', phone: '0923456789', email: 'quocbao@gmail.com' },
    { username: 'linhchi', name: 'Linh Chi', bio: 'Yêu màu hồng 💗', phone: '0934567890', email: 'linhchi@gmail.com' },
    { username: 'hoangnam', name: 'Hoàng Nam', bio: 'Gym & game', phone: '0945678901', email: 'hoangnam@gmail.com' },
    { username: 'maianh', name: 'Mai Anh', bio: 'Du lịch là đam mê ✈️', phone: '0956789012', email: 'maianh@gmail.com' },
    { username: 'vantuan', name: 'Văn Tuấn', bio: 'Âm nhạc là cuộc sống 🎵', phone: '0967890123', email: 'vantuan@gmail.com' },
    { username: 'phuongvy', name: 'Phương Vy', bio: ' foodie chính hiệu 🍜', phone: '0978901234', email: 'phuongvy@gmail.com' },
  ]

  const users: Record<string, { id: string; name: string; username: string }> = {}
  for (const def of userDefs) {
    const user = await prisma.user.create({
      data: {
        username: def.username,
        phone: def.phone,
        email: def.email,
        passwordHash: hashPassword('123456'),
        name: def.name,
        bio: def.bio,
        avatarColor: colorFromString(def.username),
        token: randomBytes(32).toString('hex'),
        lastSeenAt: new Date(now - mins(3)),
      },
    })
    users[def.username] = { id: user.id, name: user.name, username: user.username }
  }
  console.log(`Created ${userDefs.length} users (password: 123456)`)

  // ---------- Friendships ----------
  const friendPairs = [
    ['minhnguyen', 'thuha'],
    ['minhnguyen', 'quocbao'],
    ['minhnguyen', 'linhchi'],
    ['minhnguyen', 'hoangnam'],
    ['minhnguyen', 'maianh'],
    ['thuha', 'maianh'],
    ['thuha', 'linhchi'],
    ['quocbao', 'linhchi'],
    ['quocbao', 'hoangnam'],
    ['linhchi', 'hoangnam'],
    ['maianh', 'phuongvy'],
  ]
  for (const [a, b] of friendPairs) {
    await prisma.friendship.create({
      data: { requesterId: users[a].id, addresseeId: users[b].id, status: 'accepted' },
    })
  }
  // Pending requests for the demo inbox
  await prisma.friendship.create({
    data: { requesterId: users.vantuan.id, addresseeId: users.minhnguyen.id, status: 'pending' },
  })
  await prisma.friendship.create({
    data: { requesterId: users.phuongvy.id, addresseeId: users.thuha.id, status: 'pending' },
  })
  await prisma.notification.create({
    data: {
      userId: users.minhnguyen.id,
      type: 'friend_request',
      payload: JSON.stringify({
        fromUserId: users.vantuan.id,
        fromName: users.vantuan.name,
        text: `${users.vantuan.name} muốn kết bạn với bạn`,
      }),
    },
  })
  console.log(`Created ${friendPairs.length} friendships + 2 pending requests`)

  // ---------- Seed images ----------
  const img1 = await makeSeedImage('sunset', '#F6D365', '#FDA085', 'Sunset')
  const img2 = await makeSeedImage('ocean', '#43E97B', '#38F9D7', 'Ocean')
  const img3 = await makeSeedImage('mountain', '#A18CD1', '#FBC2EB', 'Mountain')
  const img4 = await makeSeedImage('coffee', '#C79081', '#DFA579', 'Coffee')
  const img5 = await makeSeedImage('forest', '#134E5E', '#71B280', 'Forest')
  const img6 = await makeSeedImage('night', '#42275A', '#734B6D', 'Night')
  console.log('Generated 6 seed images')

  // ---------- Conversations ----------
  async function createSingle(a: string, b: string, messages: { from: string; type?: string; content: string; images?: string[]; minsAgo: number }[], unreadForA = 0) {
    const conversation = await prisma.conversation.create({
      data: {
        type: 'single',
        members: { create: [{ userId: users[a].id }, { userId: users[b].id }] },
      },
    })
    const lastMsgIdBySender: Record<string, string> = {}
    let lastAt = new Date(now - mins(messages[messages.length - 1].minsAgo))
    for (const m of messages) {
      const created = await prisma.message.create({
        data: {
          conversationId: conversation.id,
          senderId: users[m.from].id,
          type: m.type ?? 'text',
          content: m.content,
          images: m.images ? JSON.stringify(m.images) : null,
          createdAt: new Date(now - mins(m.minsAgo)),
        },
      })
      lastMsgIdBySender[m.from] = created.id
      lastAt = created.createdAt
    }
    // Default: mark both as fully read; unreadForA leaves A behind by N messages
    const aMessages = messages.map((m, i) => ({ ...m, i })).filter((m) => m.from !== a)
    const unreadTarget = aMessages[Math.max(0, aMessages.length - unreadForA - 1)]
    const readUpTo = unreadForA > 0 && unreadTarget ? now - mins(unreadTarget.minsAgo) : now
    for (const uid of [users[a].id, users[b].id]) {
      const sender = uid === users[a].id ? a : b
      const own = messages.filter((m) => m.from === sender)
      let lastReadId: string | null = null
      if (unreadForA > 0 && uid === users[a].id) {
        // A reads only up to `readUpTo`
        const visible = [...messages].filter((m) => now - mins(m.minsAgo) >= readUpTo)
        const lastVisible = visible[visible.length - 1]
        // last read message = the latest message at/before that time not authored by A? keep simple: latest visible of any sender
        if (lastVisible) {
          const rec = await prisma.message.findFirst({
            where: { conversationId: conversation.id, createdAt: { lte: new Date(readUpTo) } },
            orderBy: { createdAt: 'desc' },
          })
          lastReadId = rec?.id ?? null
        }
      } else {
        lastReadId = lastMsgIdBySender[sender] ?? null
        // For B use latest overall message
        const rec = await prisma.message.findFirst({
          where: { conversationId: conversation.id },
          orderBy: { createdAt: 'desc' },
        })
        lastReadId = rec?.id ?? lastReadId
      }
      await prisma.conversationMember.update({
        where: { conversationId_userId: { conversationId: conversation.id, userId: uid } },
        data: { lastReadMessageId: lastReadId },
      })
    }
    await prisma.conversation.update({ where: { id: conversation.id }, data: { lastMessageAt: lastAt } })
    return conversation
  }

  await createSingle('minhnguyen', 'thuha', [
    { from: 'thuha', content: 'Chào Minh! Cuối tuần này rảnh không?', minsAgo: 300 },
    { from: 'minhnguyen', content: 'Rảnh nè, có kế hoạch gì sao?', minsAgo: 298 },
    { from: 'thuha', content: 'Mình định đi triển lãm ảnh, đi cùng nhé', minsAgo: 296 },
    { from: 'minhnguyen', type: 'emoji', content: '🎉🎉🎉', minsAgo: 295 },
    { from: 'thuha', content: 'Vậy 9h sáng chủ nhật nhé, mình đợi ở cổng', minsAgo: 294 },
    { from: 'minhnguyen', content: 'Deal! Cảm ơn Hà nha', minsAgo: 120 },
    { from: 'thuha', content: 'Ừm, nhớ dậy sớm đó nghen 😄', minsAgo: 118 },
    { from: 'thuha', content: 'Mình vừa xem xong phim hay lắm, hôm nào kể cho nghe', minsAgo: 32 },
  ])

  const quocbaoConv = await createSingle('minhnguyen', 'quocbao', [
    { from: 'quocbao', content: 'Ê Minh, code node đó fix xong chưa?', minsAgo: 480 },
    { from: 'minhnguyen', content: 'Xong rồi nè, mai deploy luôn', minsAgo: 475 },
    { from: 'quocbao', type: 'emoji', content: '👍', minsAgo: 474 },
    { from: 'minhnguyen', content: 'Chiều cà phê không?', minsAgo: 200 },
    { from: 'quocbao', content: 'Ok, 5h ở quán quen nhé', minsAgo: 199 },
    { from: 'quocbao', type: 'image', content: 'Góc quán đẹp lắm nè', images: [img4], minsAgo: 18 },
    { from: 'quocbao', content: 'Em cà phê ngon mê ly 😎', minsAgo: 17 },
    { from: 'quocbao', content: 'Đi sớm nha, giữ bàn giùm', minsAgo: 16 },
  ], 3)

  await createSingle('minhnguyen', 'linhchi', [
    { from: 'linhchi', content: 'Minh ơi, bài hát hôm qua mình gửi hay quá', minsAgo: 720 },
    { from: 'minhnguyen', content: 'Đúng đó, nghe cả ngày luôn 🎧', minsAgo: 715 },
    { from: 'linhchi', type: 'emoji', content: '🎵🎶🎵', minsAgo: 714 },
    { from: 'linhchi', content: 'Tối nay nghe tiếp không?', minsAgo: 700 },
    { from: 'minhnguyen', content: 'Để mai nhé, tối nay bận chút việc', minsAgo: 690 },
  ])

  await createSingle('minhnguyen', 'hoangnam', [
    { from: 'hoangnam', content: 'Sáng mai đi gym không bro?', minsAgo: 1440 },
    { from: 'minhnguyen', content: 'Đi! 6h sáng nhé', minsAgo: 1438 },
    { from: 'hoangnam', content: 'Oke, ngủ sớm nha 💪', minsAgo: 1435 },
  ])

  await createSingle('thuha', 'maianh', [
    { from: 'maianh', content: 'Hà ơi, mình vừa book vé Đà Lạt xong!', minsAgo: 400 },
    { from: 'thuha', content: 'Wow đi mấy ngày vậy?', minsAgo: 395 },
    { from: 'maianh', content: '4 ngày 3 đêm nè ✈️', minsAgo: 394 },
    { from: 'thuha', content: 'Ghiền quá, chụp nhiều ảnh cho mình xem nha', minsAgo: 390 },
    { from: 'maianh', type: 'image', content: 'Chuyến trước chụp nè', images: [img1, img3], minsAgo: 380 },
  ])

  // ---------- Group conversation ----------
  const group = await prisma.conversation.create({
    data: {
      type: 'group',
      name: 'Câu lạc bộ Cà phê ☕',
      groupAvatarColor: '#E67E22',
      members: {
        create: [
          { userId: users.minhnguyen.id, role: 'owner' },
          { userId: users.thuha.id, role: 'member' },
          { userId: users.quocbao.id, role: 'member' },
          { userId: users.linhchi.id, role: 'member' },
        ],
      },
    },
  })

  const groupMsgs = [
    { from: 'system', type: 'system', content: 'Nguyễn Minh đã tạo nhóm', minsAgo: 500 },
    { from: 'minhnguyen', content: 'Chào mọi người! Nhóm cà phê chính thức ra mắt 🎉', minsAgo: 499 },
    { from: 'thuha', content: 'Woa cuối cùng cũng có group riêng', minsAgo: 498 },
    { from: 'quocbao', type: 'emoji', content: '☕☕☕', minsAgo: 497 },
    { from: 'linhchi', content: 'Quán mới mở ở đường Nguyễn Huệ nghe đồn lắm nè', minsAgo: 300 },
    { from: 'minhnguyen', type: 'image', content: 'Cửơng sống quán cà phê', images: [img2, img5], minsAgo: 250 },
    { from: 'thuha', content: 'Đẹp ghê! Cuối tuần mình đi thử nha', minsAgo: 240 },
    { from: 'quocbao', content: 'Cho mình xin địa chỉ với', minsAgo: 90 },
    { from: 'linhchi', content: 'Để tối mình gửi vị trí qua', minsAgo: 85 },
  ]

  for (const m of groupMsgs) {
    await prisma.message.create({
      data: {
        conversationId: group.id,
        senderId: m.from === 'system' ? users.minhnguyen.id : users[m.from].id,
        type: m.type,
        content: m.content,
        images: (m as { images?: string[] }).images ? JSON.stringify((m as { images?: string[] }).images) : null,
        createdAt: new Date(now - mins(m.minsAgo)),
      },
    })
  }
  // Mark members as read up to some point (leave a couple unread for demo)
  const groupLastMsg = await prisma.message.findFirst({
    where: { conversationId: group.id },
    orderBy: { createdAt: 'desc' },
  })
  for (const username of ['minhnguyen', 'thuha', 'quocbao', 'linhchi']) {
    await prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId: group.id, userId: users[username].id } },
      data: { lastReadMessageId: groupLastMsg?.id ?? null },
    })
  }
  await prisma.conversation.update({
    where: { id: group.id },
    data: { lastMessageAt: groupLastMsg?.createdAt ?? new Date() },
  })
  console.log('Created 6 conversations (1 group + 5 single) with messages')

  // ---------- Moments ----------
  const momentDefs = [
    { author: 'thuha', content: 'Buổi chiều bình yên bên hồ Tây 🌇', images: [img1], minsAgo: 60, likes: ['minhnguyen', 'quocbao', 'linhchi'], comments: [
      { author: 'minhnguyen', content: 'Cảnh đẹp quá Hà ơi!', minsAgo: 55 },
      { author: 'linhchi', content: 'Sao chụp nghệ thế 😍', minsAgo: 50 },
      { author: 'thuha', content: 'Cảm ơn mọi người nha', minsAgo: 45, replyTo: 0 },
    ] },
    { author: 'quocbao', content: 'Deploy xong, tối nay được ngủ sớm 😌 Deploy lần này mượt hơn dự kiến nhiều. Cảm ơn cả team đã support mình nhé!', images: [], minsAgo: 240, likes: ['minhnguyen', 'hoangnam'], comments: [
      { author: 'hoangnam', content: 'Pro quá Bảo ơi', minsAgo: 230 },
    ] },
    { author: 'maianh', content: 'Đà Lạt mình đến rồi nè! Thời tiết mát ghê 🍃', images: [img3, img6], minsAgo: 400, likes: ['thuha', 'minhnguyen', 'linhchi', 'quocbao'], comments: [
      { author: 'thuha', content: 'Ghiền quá, chụp thêm đi cô ơi', minsAgo: 390 },
      { author: 'maianh', content: 'Tối nay lên đồi chụp sao luôn', minsAgo: 380, replyTo: 0 },
    ] },
    { author: 'linhchi', content: 'Hôm nay học làm bánh mì khô thành công 🥖', images: [img4], minsAgo: 700, likes: ['thuha', 'minhnguyen'], comments: [] },
    { author: 'hoangnam', content: 'Chân thon trở lại rồi bros 💪 Cả tháng chăm chỉ cuối cùng cũng có kết quả!', images: [img5], minsAgo: 1000, likes: ['quocbao', 'minhnguyen', 'linhchi'], comments: [
      { author: 'quocbao', content: 'Dậy 5h sáng đúng không 😄', minsAgo: 990 },
      { author: 'hoangnam', content: 'Đúng rồi, giỏi ghê', minsAgo: 985, replyTo: 0 },
    ] },
    { author: 'minhnguyen', content: 'Sáng nay thử pha cà phê bằng phương pháp mới, hương vị khác hẳn ☕', images: [img2], minsAgo: 1300, likes: ['thuha', 'quocbao'], comments: [
      { author: 'thuha', content: 'Cà phê pha trộn đúng gu mình', minsAgo: 1290 },
    ] },
  ]

  for (const def of momentDefs) {
    const moment = await prisma.moment.create({
      data: {
        authorId: users[def.author].id,
        content: def.content,
        images: JSON.stringify(def.images),
        createdAt: new Date(now - mins(def.minsAgo)),
      },
    })
    for (const liker of def.likes) {
      await prisma.momentLike.create({
        data: { momentId: moment.id, userId: users[liker].id, createdAt: new Date(now - mins(def.minsAgo - 5)) },
      })
    }
    for (const c of def.comments) {
      const parent = c.replyTo !== undefined ? (await prisma.momentComment.findFirst({
        where: { momentId: moment.id, authorId: users[def.comments[c.replyTo].author].id },
      })) : null
      await prisma.momentComment.create({
        data: {
          momentId: moment.id,
          authorId: users[c.author].id,
          parentId: parent?.id ?? null,
          content: c.content,
          createdAt: new Date(now - mins(c.minsAgo)),
        },
      })
    }
  }
  console.log(`Created ${momentDefs.length} moments with likes & comments`)

  // Notifications for likes/comments on minhnguyen's post
  await prisma.notification.create({
    data: {
      userId: users.minhnguyen.id,
      type: 'moment_like',
      payload: JSON.stringify({
        fromUserId: users.thuha.id,
        fromName: users.thuha.name,
        text: 'Thu Hà đã thích bài đăng của bạn',
      }),
      createdAt: new Date(now - mins(1290)),
    },
  })

  console.log('Seed completed! Login with e.g. minhnguyen / 123456')
}

main()
  .catch((e) => {
    console.error('Seed failed:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
