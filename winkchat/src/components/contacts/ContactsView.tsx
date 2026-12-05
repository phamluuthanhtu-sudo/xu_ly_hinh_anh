'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, UserPlus, X, Check, Clock, MessageCircle, QrCode, ScanLine } from 'lucide-react'
import { useContactsStore } from '@/store/contacts'
import { useChatStore } from '@/store/chat'
import { Avatar } from '@/components/shared/Avatar'
import { PageHeader } from '@/components/shared/PageHeader'
import { UserProfileSheet } from './UserProfileSheet'
import { MyQrDialog, ScanQrDialog } from '@/components/shared/QrDialogs'
import { formatRelative } from '@/lib/format'

export function ContactsView() {
  const friends = useContactsStore((s) => s.friends)
  const incoming = useContactsStore((s) => s.incoming)
  const loaded = useContactsStore((s) => s.loaded)
  const fetchFriends = useContactsStore((s) => s.fetchFriends)
  const fetchRequests = useContactsStore((s) => s.fetchRequests)
  const acceptRequest = useContactsStore((s) => s.acceptRequest)
  const rejectRequest = useContactsStore((s) => s.rejectRequest)
  const search = useContactsStore((s) => s.search)
  const searching = useContactsStore((s) => s.searching)
  const searchResults = useContactsStore((s) => s.searchResults)
  const clearSearch = useContactsStore((s) => s.clearSearch)
  const sendRequest = useContactsStore((s) => s.sendRequest)
  const openConversation = useChatStore((s) => s.openConversation)
  const createSingle = useChatStore((s) => s.createSingle)
  const onlineUserIds = useChatStore((s) => s.onlineUserIds)

  const [query, setQuery] = useState('')
  const [sheetUser, setSheetUser] = useState<{ id: string } | null>(null)
  const [scanOpen, setScanOpen] = useState(false)
  const [myQrOpen, setMyQrOpen] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!loaded) fetchFriends()
    fetchRequests()
  }, [loaded, fetchFriends, fetchRequests])

  // Debounced search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    const q = query.trim()
    if (!q) {
      clearSearch()
      return
    }
    debounceRef.current = setTimeout(() => {
      search(q)
    }, 300)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [query, search, clearSearch])

  // Group friends by first letter of name (Vietnamese alphabet)
  const grouped = useMemo(() => {
    const groups = new Map<string, typeof friends>()
    for (const f of friends) {
      const letter = (f.name.trim()[0] ?? '#').toUpperCase()
      if (!groups.has(letter)) groups.set(letter, [])
      groups.get(letter)!.push(f)
    }
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0], 'vi'))
  }, [friends])

  const handleChat = async (userId: string) => {
    const convId = await createSingle(userId)
    if (convId) openConversation(convId)
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Danh bạ"
        right={
          <button
            type="button"
            aria-label="Quét mã QR kết bạn"
            onClick={() => setScanOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-full text-black/60 transition-colors active:bg-black/5 dark:text-white/60 dark:active:bg-white/10"
          >
            <ScanLine size={19} />
          </button>
        }
      />

      {/* Search */}
      <div className="wc-header px-3 pb-2">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black/30 dark:text-white/30" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm bạn bè: tên, @username, SĐT, email"
            aria-label="Tìm người dùng"
            className="h-8 w-full rounded-lg bg-black/[0.06] pl-9 pr-8 text-sm outline-none transition-colors focus:bg-black/[0.08] dark:bg-white/10 dark:focus:bg-white/15"
          />
          {query && (
            <button
              type="button"
              aria-label="Xóa tìm kiếm"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-black/30 dark:text-white/30"
              onClick={() => setQuery('')}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="wc-scroll flex-1 overflow-y-auto overscroll-contain">
        {/* Search results */}
        {query.trim() ? (
          <div>
            {searching && searchResults.length === 0 && (
              <p className="py-8 text-center text-sm text-neutral-400">Đang tìm...</p>
            )}
            {!searching && searchResults.length === 0 && (
              <p className="py-8 text-center text-sm text-neutral-400">Không tìm thấy người dùng "{query.trim()}"</p>
            )}
            {searchResults.map((u) => (
              <div
                key={u.id}
                className="wc-panel flex items-center gap-3 border-b border-black/[0.04] px-4 py-3 dark:border-white/[0.06]"
              >
                <Avatar name={u.name} color={u.avatarColor} size={44} online={onlineUserIds.has(u.id)} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{u.name}</p>
                  <p className="truncate text-[12px] text-black/40 dark:text-white/40">@{u.username}</p>
                </div>
                {u.friendship === 'none' && (
                  <button
                    type="button"
                    onClick={() => sendRequest(u.id)}
                    className="wc-bg-green flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[12px] font-medium text-white active:scale-95"
                  >
                    <UserPlus size={14} /> Kết bạn
                  </button>
                )}
                {u.friendship === 'pending_out' && (
                  <span className="flex items-center gap-1 text-[12px] text-neutral-400">
                    <Clock size={13} /> Đã gửi
                  </span>
                )}
                {u.friendship === 'pending_in' && (
                  <button
                    type="button"
                    onClick={() => handleChat(u.id)}
                    className="flex items-center gap-1 rounded-full bg-black/[0.06] px-3.5 py-1.5 text-[12px] font-medium dark:bg-white/10"
                  >
                    <MessageCircle size={14} /> Nhắn tin
                  </button>
                )}
                {u.friendship === 'accepted' && (
                  <button
                    type="button"
                    onClick={() => handleChat(u.id)}
                    className="flex items-center gap-1 rounded-full bg-black/[0.06] px-3.5 py-1.5 text-[12px] font-medium dark:bg-white/10"
                  >
                    <MessageCircle size={14} /> Nhắn tin
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* QR actions */}
            <div className="mb-1">
              <button
                type="button"
                onClick={() => setScanOpen(true)}
                className="wc-panel flex w-full items-center gap-3 border-b border-black/[0.04] px-4 py-3 text-left transition-colors active:bg-black/[0.02] dark:border-white/[0.06] dark:active:bg-white/5"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#07C160]/10">
                  <ScanLine size={19} className="text-[#07C160]" />
                </div>
                <span className="flex-1 text-[15px]">Quét mã QR kết bạn</span>
                <span className="text-[11px] text-black/30 dark:text-white/30">Camera / ảnh</span>
              </button>
              <button
                type="button"
                onClick={() => setMyQrOpen(true)}
                className="wc-panel flex w-full items-center gap-3 border-b border-black/[0.04] px-4 py-3 text-left transition-colors active:bg-black/[0.02] dark:border-white/[0.06] dark:active:bg-white/5"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#576B95]/10">
                  <QrCode size={19} className="text-[#576B95]" />
                </div>
                <span className="flex-1 text-[15px]">Mã QR của tôi</span>
                <span className="text-[11px] text-black/30 dark:text-white/30">Chia sẻ</span>
              </button>
            </div>

            {/* Friend requests */}
            {incoming.length > 0 && (
              <div className="mb-1">
                <p className="wc-panel px-4 pb-1 pt-3 text-[12px] font-medium text-black/35 dark:text-white/35">
                  Lời mời kết bạn ({incoming.length})
                </p>
                {incoming.map((r) => (
                  <div
                    key={r.id}
                    className="wc-panel flex items-center gap-3 border-b border-black/[0.04] px-4 py-3 dark:border-white/[0.06]"
                  >
                    <Avatar name={r.user.name} color={r.user.avatarColor} size={44} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-medium">{r.user.name}</p>
                      <p className="truncate text-[12px] text-black/40 dark:text-white/40">
                        @{r.user.username} · {formatRelative(r.createdAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Chấp nhận"
                      onClick={() => acceptRequest(r.id)}
                      className="wc-bg-green flex h-8 w-8 items-center justify-center rounded-full text-white active:scale-90"
                    >
                      <Check size={16} strokeWidth={2.5} />
                    </button>
                    <button
                      type="button"
                      aria-label="Từ chối"
                      onClick={() => rejectRequest(r.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-black/[0.06] text-black/50 dark:bg-white/10 dark:text-white/50"
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Friend list grouped by letter */}
            {grouped.map(([letter, list]) => (
              <div key={letter}>
                <p className="wc-chat-bg sticky top-0 px-4 py-1 text-[12px] font-medium text-black/35 dark:text-white/35 backdrop-blur-sm">
                  {letter}
                </p>
                {list.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSheetUser({ id: f.id })}
                    className="wc-panel flex w-full items-center gap-3 border-b border-black/[0.04] px-4 py-2.5 text-left transition-colors active:bg-black/5 dark:border-white/[0.06] dark:active:bg-white/10"
                  >
                    <Avatar name={f.name} color={f.avatarColor} size={40} online={onlineUserIds.has(f.id)} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px]">{f.name}</p>
                    </div>
                  </button>
                ))}
              </div>
            ))}

            {!loaded && (
              <div className="space-y-2 p-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="h-10 w-10 animate-pulse rounded-[10px] bg-black/5 dark:bg-white/10" />
                    <div className="h-3.5 w-1/3 animate-pulse rounded bg-black/5 dark:bg-white/10" />
                  </div>
                ))}
              </div>
            )}

            {loaded && friends.length === 0 && incoming.length === 0 && (
              <div className="flex flex-col items-center gap-2 py-16 text-black/30 dark:text-white/30">
                <UserPlus size={40} strokeWidth={1.5} />
                <p className="text-sm">Chưa có bạn bè nào</p>
                <p className="text-xs">Dùng ô tìm kiếm phía trên để kết bạn</p>
              </div>
            )}

            {friends.length > 0 && (
              <p className="wc-panel py-3 text-center text-[12px] text-black/30 dark:text-white/30">
                {friends.length} bạn bè
              </p>
            )}
          </>
        )}
      </div>

      {sheetUser && <UserProfileSheet userId={sheetUser.id} onClose={() => setSheetUser(null)} />}

      <ScanQrDialog
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        onResolved={(userId) => setSheetUser({ id: userId })}
      />
      <MyQrDialog open={myQrOpen} onClose={() => setMyQrOpen(false)} />
    </div>
  )
}
