# WinkChat — Ứng dụng nhắn tin + mạng xã hội kiểu WeChat

> Trải nghiệm nhắn tin real-time kết hợp mạng xã hội (Khoảnh khắc/Moments) với giao diện mượt, tối ưu hiệu năng theo phong cách WeChat.

![Stack](https://img.shields.io/badge/Next.js%2016-App%20Router-black) ![TypeScript](https://img.shields.io/badge/TypeScript-5-blue) ![Socket.io](https://img.shields.io/badge/Socket.io-4.8-green) ![Prisma](https://img.shields.io/badge/Prisma-SQLite-teal) ![Zustand](https://img.shields.io/badge/Zustand-5-purple)

## Tính năng

### Tin nhắn (Chat)
- Chat đơn & chat nhóm real-time qua Socket.io
- Gửi text, ảnh (nhiều ảnh), emoji (hiển thị phóng to)
- Typing indicator ("đang nhập..." động 3 chấm)
- Presence online/offline realtime
- Badge số tin chưa đọc + auto mark-read khi mở chat
- Optimistic UI: tin nhắn hiển thị ngay ("Đang gửi...") + ack + idempotent theo clientMsgId
- Cuộn tải lịch sử phân trang cursor, giữ vị trí scroll khi tải thêm
- Auto-scroll xuống cuối chỉ khi user đang ở gần cuối (smart scroll)

### Mạng xã hội (Khoảnh khắc / Moments)
- Feed bài đăng của mình + bạn bè
- Đăng bài text + tối đa 9 ảnh (upload qua sharp, resize 1280px)
- Like (toggle realtime), bình luận + trả lời bình luận
- Bài đăng mới của bạn bè tự động refresh feed qua socket

### Danh bạ
- Gửi/ nhận/ chấp nhận/ từ chối lời mời kết bạn
- Tìm kiếm người dùng theo tên hoặc @username
- Hồ sơ người dùng (bottom sheet), xóa bạn

### Khác
- Đăng ký/đăng nhập bằng token (httpOnly cookie + localStorage)
- Thông báo realtime (like, comment, kết bạn) + toast
- Dark mode, responsive mobile-first (phone frame trên desktop)
- Avatar chữ cái đầu + màu băm (không cần ảnh ngoài)

## Kiến trúc

```
┌────────────────────────────┐   ┌────────────────────────────┐
│  Next.js 16 (port 3000)    │   │  mini-service (port 3003)  │
│  - App Router SPA tại /    │◄──┤  - Socket.io (path mặc     │
│  - API routes /api/*       │   │    định /socket.io)        │
│  - Prisma + SQLite (WAL)   │   │  - Cùng DB SQLite (WAL)    │
│  - Zustand stores          │   │  - Presence/typing/relay   │
└────────────┬───────────────┘   └────────────────────────────┘
             │  POST http://127.0.0.1:3003/notify
             │  (x-internal-secret) — đẩy notification
             │  từ REST API sang socket clients
             ▼
        SQLite (db/custom.db)
```

- **Frontend**: SPA 1 trang (`src/app/page.tsx`) với 4 tab bottom-nav kiểu WeChat: Tin nhắn / Danh bạ / Khám phá / Tôi
- **Realtime**: mini-service Bun riêng (`mini-services/chat-service`) — auth qua token ở handshake, broadcast qua personal rooms `user:{id}` (ổn định khi hội thoại được tạo sau khi connect)
- **Gateway**: Caddy forward theo query `XTransformPort` → client kết nối `io("/?XTransformPort=3003")`

## Cấu trúc thư mục

```
prisma/schema.prisma        # User, Friendship, Conversation, Message, Moment, Notification
prisma/seed.ts              # 8 user demo + hội thoại + moments (mật khẩu: 123456)
mini-services/chat-service/ # Socket.io service + /notify endpoint
src/lib/                    # auth (scrypt+token), api, socket, socket-bridge, format, server/chat
src/store/                  # zustand: auth, chat, contacts, moments, notifications
src/app/page.tsx            # SPA shell + tab navigation
src/app/api/                # REST API (auth, users, friends, conversations, moments, upload, notifications)
src/components/             # auth/ chat/ contacts/ discover/ me/ shared/ (UI WeChat style)
```

## Chạy dự án

```bash
bun install
bun run db:push        # tạo schema
bun run db:seed        # dữ liệu demo
cd mini-services/chat-service && bun run dev   # socket service :3003 (chạy nền)
bun run dev            # Next.js :3000
```

Đăng nhập demo: `minhnguyen` / `123456` (hoặc thuha, quocbao, linhchi, hoangnam, maianh, vantuan, phuongvy)

## Ghi chú hiệu năng (mượt, không lag)

- Zustand selector subscriptions (tránh rerender toàn store), hằng số `EMPTY_TYPERS` tránh infinite loop `useSyncExternalStore`
- `React.memo` cho MessageBubble / ConversationRow / MomentCard
- Optimistic send + dedup (id + clientMsgId), ack timeout 8s
- Ảnh: `loading="lazy"`, `decoding="async"`, sharp resize khi upload
- Debounce 300ms cho tìm kiếm, typing tự hết sau 8s
- Framer-motion chỉ cho transition panel (150-250ms, easeOut)
