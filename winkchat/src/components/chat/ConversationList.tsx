'use client'

import { memo, useMemo, useState } from 'react'
import { Search, Users, X } from 'lucide-react'
import { useChatStore } from '@/store/chat'
import { useAuthStore } from '@/store/auth'
import { Avatar } from '@/components/shared/Avatar'
import { PageHeader } from '@/components/shared/PageHeader'
import { formatListTime } from '@/lib/format'
import { CreateGroupDialog } from '@/components/contacts/CreateGroupDialog'
import type { ConversationDTO } from '@/lib/types'
import { cn } from '@/lib/utils'

function previewOf(conv: ConversationDTO, meId: string): string {
  const last = conv.lastMessage
  if (!last) return 'Chưa có tin nhắn'
  const prefix = conv.type === 'group' && last.senderName ? `${last.senderName.split(' ').pop()}: ` : ''
  switch (last.type) {
    case 'image':
      return `${prefix}[Hình ảnh]${last.content ? ` ${last.content}` : ''}`
    case 'emoji':
      return `${prefix}${last.content}`
    case 'system':
      return last.content
    default:
      return `${prefix}${last.content}`
  }
}

interface ConversationRowProps {
  conv: ConversationDTO
  meId: string
  onClick: () => void
}

const ConversationRow = memo(function ConversationRow({ conv, meId, onClick }: ConversationRowProps) {
  const isGroup = conv.type === 'group'
  return (
    <button
      type="button"
      onClick={onClick}
      className="wc-panel flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-100 active:bg-black/5 dark:active:bg-white/10"
    >
      {isGroup ? (
        <div
          className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px] text-white"
          style={{ backgroundColor: conv.groupAvatarColor ?? '#E67E22' }}
        >
          <Users size={24} strokeWidth={1.8} />
          {conv.unread > 0 && (
            <span className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-[#FA5151] px-1 text-[10px] font-bold leading-[18px] text-white tabular-nums">
              {conv.unread > 99 ? '99+' : conv.unread}
            </span>
          )}
        </div>
      ) : (
        <Avatar name={conv.title || '?'} color={conv.otherUser?.avatarColor ?? '#07C160'} size={48} />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="truncate text-[15px] font-medium text-black/85 dark:text-white/90">{conv.title}</h3>
          <span className="shrink-0 text-[11px] text-black/35 dark:text-white/35">{formatListTime(conv.lastMessageAt)}</span>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2">
          <p className="truncate text-[13px] text-black/45 dark:text-white/45">{previewOf(conv, meId)}</p>
          {conv.unread > 0 && isGroup && null}
          {!isGroup && conv.unread > 0 && (
            <span className="ml-auto min-w-[18px] shrink-0 rounded-full bg-[#FA5151] px-1.5 text-center text-[10px] font-bold leading-[18px] text-white tabular-nums">
              {conv.unread > 99 ? '99+' : conv.unread}
            </span>
          )}
        </div>
      </div>
    </button>
  )
})

export function ConversationList() {
  const conversations = useChatStore((s) => s.conversations)
  const loaded = useChatStore((s) => s.conversationsLoaded)
  const openConversation = useChatStore((s) => s.openConversation)
  const me = useAuthStore((s) => s.user)
  const [search, setSearch] = useState('')
  const [showCreateGroup, setShowCreateGroup] = useState(false)

  const filtered = useMemo(() => {
    if (!search.trim()) return conversations
    const q = search.trim().toLowerCase()
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        (c.lastMessage?.content ?? '').toLowerCase().includes(q) ||
        (c.otherUser?.username ?? '').toLowerCase().includes(q),
    )
  }, [conversations, search])

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="WinkChat"
        right={
          <>
            <button
              type="button"
              aria-label="Tạo nhóm chat"
              className="flex h-9 w-9 items-center justify-center rounded-full text-black/70 transition-colors hover:bg-black/5 dark:text-white/70 dark:hover:bg-white/10"
              onClick={() => setShowCreateGroup(true)}
            >
              <Users size={21} />
            </button>
          </>
        }
      />

      {/* Search */}
      <div className="wc-header px-3 pb-2">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black/30 dark:text-white/30" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm kiếm"
            aria-label="Tìm cuộc trò chuyện"
            className="h-8 w-full rounded-lg bg-black/[0.06] pl-9 pr-8 text-sm outline-none transition-colors focus:bg-black/[0.08] dark:bg-white/10 dark:focus:bg-white/15"
          />
          {search && (
            <button
              type="button"
              aria-label="Xóa tìm kiếm"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-black/30 dark:text-white/30"
              onClick={() => setSearch('')}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* List */}
      <div className="wc-scroll flex-1 overflow-y-auto overscroll-contain">
        {!loaded && (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="h-12 w-12 animate-pulse rounded-[10px] bg-black/5 dark:bg-white/10" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-1/2 animate-pulse rounded bg-black/5 dark:bg-white/10" />
                  <div className="h-3 w-3/4 animate-pulse rounded bg-black/5 dark:bg-white/10" />
                </div>
              </div>
            ))}
          </div>
        )}
        {loaded && filtered.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-16 text-black/30 dark:text-white/30">
            <Users size={40} strokeWidth={1.5} />
            <p className="text-sm">{search ? 'Không tìm thấy cuộc trò chuyện' : 'Chưa có cuộc trò chuyện nào'}</p>
            <p className="text-xs">Vào Danh bạ để bắt đầu nhắn tin</p>
          </div>
        )}
        {loaded &&
          filtered.map((conv) => (
            <div key={conv.id} className={cn('border-b border-black/[0.04] dark:border-white/[0.06]')}>
              <ConversationRow conv={conv} meId={me?.id ?? ''} onClick={() => openConversation(conv.id)} />
            </div>
          ))}
      </div>

      {showCreateGroup && <CreateGroupDialog onClose={() => setShowCreateGroup(false)} />}
    </div>
  )
}
