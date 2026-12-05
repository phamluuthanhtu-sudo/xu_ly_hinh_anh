'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowLeft, ArrowDown, X } from 'lucide-react'
import { useChatStore, type TypingUser } from '@/store/chat'
import { useAuthStore } from '@/store/auth'
import { MessageBubble } from './MessageBubble'
import { MessageInput } from './MessageInput'
import { formatDayDivider, formatRelative, formatLastSeen } from '@/lib/format'
import { getSocket } from '@/lib/socket'
import type { ConversationDTO } from '@/lib/types'
import { cn } from '@/lib/utils'

interface ChatWindowProps {
  conversation: ConversationDTO
}

const EMPTY_TYPERS: TypingUser[] = []

export function ChatWindow({ conversation }: ChatWindowProps) {
  const me = useAuthStore((s) => s.user)
  const messages = useChatStore((s) => s.messagesByConv[conversation.id])
  const hasMore = useChatStore((s) => s.hasMoreByConv[conversation.id] ?? false)
  const loadingOlder = useChatStore((s) => s.loadingOlder)
  const loadingMessages = useChatStore((s) => s.loadingMessages)
  const typers = useChatStore((s) => s.typingByConv[conversation.id]) ?? EMPTY_TYPERS
  const onlineUserIds = useChatStore((s) => s.onlineUserIds)
  const fetchOlder = useChatStore((s) => s.fetchOlder)
  const sendMessage = useChatStore((s) => s.sendMessage)
  const openConversation = useChatStore((s) => s.openConversation)

  const scrollRef = useRef<HTMLDivElement>(null)
  const nearBottomRef = useRef(true)
  const prevCountRef = useRef(0)
  const scrollHeightRef = useRef(0)
  const [showJumpDown, setShowJumpDown] = useState(false)
  const [lightbox, setLightbox] = useState<{ urls: string[]; index: number } | null>(null)

  const list = useMemo(() => messages ?? [], [messages])

  // Build display list with day dividers + grouping metadata
  const displayItems = useMemo(() => {
    const items: Array<
      | { kind: 'divider'; key: string; label: string }
      | {
          kind: 'msg'
          key: string
          message: (typeof list)[number]
          isMine: boolean
          showAvatar: boolean
          showSenderName: boolean
          senderColor?: string
        }
    > = []
    let lastTime = 0
    const memberColor = new Map(conversation.members.map((m) => [m.userId, m.avatarColor]))
    for (let i = 0; i < list.length; i++) {
      const m = list[i]
      const time = new Date(m.createdAt).getTime()
      const isNewBlock = i === 0 || time - lastTime > 5 * 60_000 || list[i - 1].senderId !== m.senderId
      const dayLabel = formatDayDivider(m.createdAt)
      const prevDayLabel = i > 0 ? formatDayDivider(list[i - 1].createdAt) : null
      if (prevDayLabel !== dayLabel || (i === 0)) {
        items.push({ kind: 'divider', key: `d-${m.id}`, label: dayLabel })
      } else if (time - lastTime > 10 * 60_000) {
        items.push({ kind: 'divider', key: `t-${m.id}`, label: dayLabel })
      }
      items.push({
        kind: 'msg',
        key: m.id,
        message: m,
        isMine: m.senderId === me?.id,
        showAvatar: isNewBlock || list[i - 1]?.senderId !== m.senderId || m.type === 'system',
        showSenderName: conversation.type === 'group' && (isNewBlock || list[i - 1]?.senderId !== m.senderId),
        senderColor: memberColor.get(m.senderId),
      })
      lastTime = time
    }
    return items
  }, [list, conversation, me?.id])

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior })
  }, [])

  // Initial load: jump to bottom
  useLayoutEffect(() => {
    if (!loadingMessages) {
      scrollToBottom('auto')
      prevCountRef.current = list.length
    }
  }, [loadingMessages])

  // New message: auto-scroll only if user was near bottom
  useLayoutEffect(() => {
    if (list.length > prevCountRef.current && nearBottomRef.current) {
      scrollToBottom('smooth')
    }
    prevCountRef.current = list.length
    const el = scrollRef.current
    if (el) {
      setShowJumpDown(el.scrollHeight - el.scrollTop - el.clientHeight > 400)
    }
  }, [list.length, scrollToBottom])

  // Loading older: preserve scroll position
  useLayoutEffect(() => {
    if (loadingOlder) {
      const el = scrollRef.current
      scrollHeightRef.current = el?.scrollHeight ?? 0
    } else {
      const el = scrollRef.current
      if (el && scrollHeightRef.current > 0) {
        const delta = el.scrollHeight - scrollHeightRef.current
        if (delta > 0) {
          el.scrollTop = delta
        }
      }
      scrollHeightRef.current = 0
    }
  }, [loadingOlder])

  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120
    setShowJumpDown(!nearBottomRef.current && el.scrollHeight - el.scrollTop - el.clientHeight > 400)
    if (el.scrollTop < 80 && hasMore && !loadingOlder) {
      fetchOlder(conversation.id)
    }
  }, [hasMore, loadingOlder, fetchOlder, conversation.id])

  const handleTyping = useCallback(
    (isTyping: boolean) => {
      const socket = getSocket()
      if (socket && socket.connected) {
        socket.emit('typing', { conversationId: conversation.id, isTyping })
      }
    },
    [conversation.id],
  )

  const otherUserLastSeen = useMemo(() => {
    const other = conversation.members.find((m) => m.userId !== me?.id)
    return other?.lastSeenAt ?? conversation.lastMessageAt
  }, [conversation, me?.id])

  // Header info
  const isGroup = conversation.type === 'group'
  const otherUser = conversation.otherUser
  const typingText = typers.length > 0 ? (typers.length === 1 ? `${typers[0].name} đang nhập...` : `${typers.length} người đang nhập...`) : null
  const subtitle = typingText
    ?? (isGroup
      ? `${conversation.members.length} thành viên`
      : otherUser
        ? onlineUserIds.has(otherUser.id)
          ? 'Đang hoạt động'
          : formatLastSeen(otherUserLastSeen)
        : '')
  const title = conversation.title || otherUser?.name || ''

  const handleImageClick = useCallback((urls: string[], index: number) => {
    setLightbox({ urls, index })
  }, [])

  return (
    <motion.section
      aria-label={`Cuộc trò chuyện với ${title}`}
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      transition={{ type: 'tween', duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
      className="absolute inset-0 z-30 flex flex-col bg-white dark:bg-[#111]"
    >
      {/* Header */}
      <header className="wc-header flex h-12 shrink-0 items-center gap-3 px-2">
        <button
          type="button"
          aria-label="Quay lại"
          className="flex h-9 w-9 items-center justify-center rounded-full text-black/70 transition-colors hover:bg-black/5 dark:text-white/70 dark:hover:bg-white/10"
          onClick={() => openConversation(null)}
        >
          <ArrowLeft size={22} />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <h2 className="truncate text-[16px] font-medium text-black/85 dark:text-white/90">{title}</h2>
          <p className={cn('truncate text-[11px]', typers.length > 0 ? 'text-[#07C160]' : 'text-black/40 dark:text-white/40')}>
            {subtitle}
          </p>
        </div>
        <div className="w-9" aria-hidden="true" />
      </header>

      {/* Messages */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="wc-scroll wc-chat-bg relative flex-1 overflow-y-auto overscroll-contain py-2"
        role="log"
        aria-live="polite"
      >
        {loadingMessages && (
          <div className="flex justify-center py-4">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-black/10 border-t-[#07C160]" />
          </div>
        )}
        {loadingOlder && (
          <div className="flex justify-center py-2">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-black/10 border-t-[#07C160]" />
          </div>
        )}
        {!loadingMessages && list.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-black/30 dark:text-white/30">
            <p className="text-sm">Chào {conversation.title}!</p>
            <p className="text-xs">Hãy gửi tin nhắn đầu tiên nhé</p>
          </div>
        )}

        {displayItems.map((item) =>
          item.kind === 'divider' ? (
            <div key={item.key} className="flex justify-center py-2">
              <span className="rounded-full bg-black/[0.06] px-2.5 py-0.5 text-[10px] text-black/35 dark:bg-white/10 dark:text-white/35">
                {item.label}
              </span>
            </div>
          ) : (
            <div key={item.key} className="group">
              <MessageBubble
                message={item.message}
                isMine={item.isMine}
                showAvatar={item.showAvatar}
                showSenderName={item.showSenderName}
                senderColor={item.senderColor}
                onImageClick={handleImageClick}
              />
            </div>
          ),
        )}

        {/* Typing indicator row */}
        {typers.length > 0 && typers.length <= 3 && (
          <div className="flex items-center gap-2 px-3 py-1">
            <div className="bubble-other flex items-center gap-1 rounded-lg rounded-tl-none px-3 py-2.5">
              <span className="wc-dot h-1.5 w-1.5 rounded-full bg-black/40 dark:bg-white/50" />
              <span className="wc-dot h-1.5 w-1.5 rounded-full bg-black/40 dark:bg-white/50" />
              <span className="wc-dot h-1.5 w-1.5 rounded-full bg-black/40 dark:bg-white/50" />
            </div>
          </div>
        )}
      </div>

      {/* Jump to bottom */}
      {showJumpDown && (
        <motion.button
          type="button"
          aria-label="Xuống cuối"
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          className="absolute bottom-24 right-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 shadow-md backdrop-blur dark:bg-black/60"
          onClick={() => scrollToBottom('smooth')}
        >
          <ArrowDown size={18} className="text-neutral-600 dark:text-neutral-200" />
        </motion.button>
      )}

      {/* Input */}
      <MessageInput
        onSend={(payload) => sendMessage(conversation.id, payload)}
        onTyping={handleTyping}
      />

      {/* Image lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            aria-label="Đóng"
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white"
            onClick={() => setLightbox(null)}
          >
            <X size={20} />
          </button>
          <img
            src={lightbox.urls[lightbox.index]}
            alt="Ảnh đã gửi"
            className="max-h-[85vh] max-w-[92vw] object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          {lightbox.urls.length > 1 && (
            <div className="absolute bottom-6 flex gap-2" onClick={(e) => e.stopPropagation()}>
              {lightbox.urls.map((u, i) => (
                <button
                  key={`${u}-${i}`}
                  type="button"
                  aria-label={`Ảnh ${i + 1}`}
                  className={cn('h-2 w-2 rounded-full', i === lightbox.index ? 'bg-white' : 'bg-white/40')}
                  onClick={() => setLightbox({ ...lightbox, index: i })}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </motion.section>
  )
}
