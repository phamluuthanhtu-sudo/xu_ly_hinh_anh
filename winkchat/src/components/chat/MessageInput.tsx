'use client'

import { useRef, useState, useCallback } from 'react'
import { Smile, ImageIcon, Send, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { EmojiPicker } from './EmojiPicker'
import { uploadImage } from '@/lib/api'
import { toast } from 'sonner'
import { isEmojiOnly } from '@/lib/format'

interface MessageInputProps {
  onSend: (payload: { type: 'text' | 'emoji' | 'image'; content: string; images?: string[] }) => void
  onTyping: (isTyping: boolean) => void
}

export function MessageInput({ onSend, onTyping }: MessageInputProps) {
  const [text, setText] = useState('')
  const [showEmoji, setShowEmoji] = useState(false)
  const [uploading, setUploading] = useState(0)
  const fileRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const typingSentRef = useRef(false)
  const typingStopTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const sendTyping = useCallback(
    (isTyping: boolean) => {
      if (isTyping === typingSentRef.current) return
      typingSentRef.current = isTyping
      onTyping(isTyping)
      if (typingStopTimer.current) clearTimeout(typingStopTimer.current)
      if (isTyping) {
        typingStopTimer.current = setTimeout(() => {
          typingSentRef.current = false
          onTyping(false)
        }, 4000)
      }
    },
    [onTyping],
  )

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const v = e.target.value
    setText(v)
    sendTyping(v.length > 0)
    // Auto-grow textarea
    const el = e.target
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`
  }

  const submit = () => {
    const trimmed = text.trim()
    if (!trimmed) return
    const type: 'text' | 'emoji' = isEmojiOnly(trimmed) ? 'emoji' : 'text'
    onSend({ type, content: trimmed })
    setText('')
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }
    sendTyping(false)
    setShowEmoji(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const list = Array.from(files).slice(0, 9)
    setUploading(list.length)
    const urls: string[] = []
    try {
      for (const file of list) {
        try {
          const url = await uploadImage(file)
          urls.push(url)
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Tải ảnh thất bại')
        } finally {
          setUploading((n) => n - 1)
        }
      }
      if (urls.length > 0) {
        onSend({ type: 'image', content: '', images: urls })
      }
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const insertEmoji = (emoji: string) => {
    const next = text + emoji
    setText(next)
    if (textareaRef.current) {
      textareaRef.current.focus()
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.style.height = 'auto'
          textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`
        }
      })
    }
  }

  return (
    <div className="wc-panel shrink-0 border-t border-black/5 dark:border-white/10">
      {showEmoji && (
        <div className="relative">
          <button
            type="button"
            aria-label="Đóng bảng emoji"
            className="absolute right-2 top-2 z-10 rounded-full p-1 text-neutral-400 hover:bg-black/5 dark:hover:bg-white/10"
            onClick={() => setShowEmoji(false)}
          >
            <X size={16} />
          </button>
          <EmojiPicker onPick={insertEmoji} />
        </div>
      )}

      <div className="flex items-end gap-2 p-2">
        <button
          type="button"
          aria-label="Chọn ảnh"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-neutral-500 transition-colors hover:bg-black/5 dark:text-neutral-400 dark:hover:bg-white/10"
          onClick={() => fileRef.current?.click()}
          disabled={uploading > 0}
        >
          {uploading > 0 ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-neutral-300 border-t-[#07C160]" />
          ) : (
            <ImageIcon size={22} />
          )}
        </button>

        <textarea
          ref={textareaRef}
          rows={1}
          value={text}
          onChange={handleTextChange}
          onKeyDown={handleKeyDown}
          onBlur={() => sendTyping(false)}
          placeholder="Nhập tin nhắn..."
          aria-label="Nhập tin nhắn"
          className="wc-scroll max-h-[120px] min-h-[40px] flex-1 resize-none rounded-2xl bg-black/[0.04] px-3 py-2.5 text-[15px] leading-snug outline-none transition-colors focus:bg-black/[0.06] dark:bg-white/10 dark:focus:bg-white/15"
        />

        <button
          type="button"
          aria-label="Chọn emoji"
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-black/5 dark:hover:bg-white/10',
            showEmoji ? 'text-[#07C160]' : 'text-neutral-500 dark:text-neutral-400',
          )}
          onClick={() => setShowEmoji((v) => !v)}
        >
          <Smile size={22} />
        </button>

        {text.trim() && (
          <button
            type="button"
            aria-label="Gửi"
            className="wc-bg-green flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition-all active:scale-90"
            onClick={submit}
          >
            <Send size={18} />
          </button>
        )}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
        aria-hidden="true"
        tabIndex={-1}
      />
    </div>
  )
}
