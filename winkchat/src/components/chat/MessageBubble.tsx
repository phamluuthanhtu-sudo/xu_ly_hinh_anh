'use client'

import { memo } from 'react'
import { cn } from '@/lib/utils'
import { formatDayDivider, formatTime, isEmojiOnly, initials } from '@/lib/format'
import type { ChatMessage } from '@/lib/types'

interface MessageBubbleProps {
  message: ChatMessage
  isMine: boolean
  showAvatar: boolean
  showSenderName: boolean
  senderColor?: string
  onImageClick: (urls: string[], index: number) => void
}

export const MessageBubble = memo(function MessageBubble({
  message,
  isMine,
  showAvatar,
  showSenderName,
  senderColor,
  onImageClick,
}: MessageBubbleProps) {
  if (message.type === 'system') {
    return (
      <div className="my-2 flex justify-center">
        <span className="rounded-full bg-black/10 px-3 py-1 text-[11px] text-black/50 dark:bg-white/10 dark:text-white/50">
          {message.content}
        </span>
      </div>
    )
  }

  const emojiOnly = message.type === 'emoji' || (message.type === 'text' && isEmojiOnly(message.content))
  const time = formatTime(message.createdAt)

  return (
    <div className={cn('flex w-full gap-2 px-3 py-0.5', isMine ? 'flex-row-reverse' : 'flex-row')}>
      {/* Avatar */}
      {showAvatar ? (
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[13px] font-semibold text-white"
          style={{ backgroundColor: isMine ? '#07C160' : senderColor ?? '#8E8E93' }}
        >
          {initials(message.senderName ?? '?')}
        </div>
      ) : (
        <div className="h-9 w-9 shrink-0" aria-hidden="true" />
      )}

      <div className={cn('flex max-w-[78%] flex-col', isMine ? 'items-end' : 'items-start')}>
        {/* Sender name for groups */}
        {showSenderName && !isMine && message.senderName && (
          <span className="mb-0.5 px-1 text-[11px] text-black/40 dark:text-white/40">{message.senderName}</span>
        )}

        <div className="flex items-end gap-1.5">
          {/* Time */}
          {isMine && <span className="mb-1 hidden text-[10px] text-black/30 dark:text-white/30 sm:inline">{time}</span>}

          {/* Bubble */}
          {emojiOnly ? (
            <div className="select-none px-1 py-0.5 text-[40px] leading-[1.2]" aria-label={message.content}>
              {message.content}
            </div>
          ) : message.type === 'image' && message.images.length > 0 ? (
            <div className={cn('flex flex-wrap gap-1', message.images.length === 1 ? 'max-w-[240px]' : 'max-w-[240px]')}>
              {message.images.map((url, i) => (
                <button
                  key={`${url}-${i}`}
                  type="button"
                  onClick={() => onImageClick(message.images, i)}
                  className="overflow-hidden rounded-lg transition-transform duration-150 hover:scale-[1.02] active:scale-95"
                  aria-label="Xem ảnh"
                >
                  <img
                    src={url}
                    alt={message.content || 'Ảnh'}
                    loading="lazy"
                    decoding="async"
                    className={cn('object-cover', message.images.length === 1 ? 'h-40 w-40' : 'h-28 w-28')}
                  />
                </button>
              ))}
              {message.content && (
                <span className="w-full px-1 pb-0.5 text-[12px] text-black/60 dark:text-white/60">{message.content}</span>
              )}
            </div>
          ) : (
            <div
              className={cn(
                'relative rounded-lg px-3 py-2 text-[15px] leading-relaxed break-words whitespace-pre-wrap',
                isMine ? 'bubble-me rounded-tr-none' : 'bubble-other rounded-tl-none',
              )}
            >
              {message.content}
            </div>
          )}

          {!isMine && <span className="mb-1 hidden text-[10px] text-black/30 dark:text-white/30 sm:inline">{time}</span>}
        </div>

        {/* Status */}
        {isMine && (message.pending || message.failed) && (
          <span className={cn('mt-0.5 px-1 text-[10px]', message.failed ? 'text-red-500' : 'text-black/30 dark:text-white/30')}>
            {message.failed ? 'Gửi thất bại' : 'Đang gửi...'}
          </span>
        )}
      </div>
    </div>
  )
})
