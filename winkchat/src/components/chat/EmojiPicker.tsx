'use client'

/** Hard-coded emoji picker (WeChat style) - no external deps */
import { memo, useMemo } from 'react'

export const EMOJI_GROUPS: { label: string; emojis: string[] }[] = [
  {
    label: 'Cảm xúc',
    emojis: ['😀', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇', '🙂', '😉', '😍', '🥰', '😘', '😋', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '😣', '😖', '😫', '😩', '🥺', '😢', '😭', '😤', '😠', '😡', '🤯', '😳', '🥵', '🥶', '😱', '😨', '😰', '😥', '😓', '🤗', '🤔', '🤭', '🤫', '🤥', '😶', '😐', '😑', '😬', '🙄', '😯', '😴', '🤤', '😪', '😮', '🥱', '😵', '🤐', '🥴', '🤢', '🤮', '🤧', '😷', '🤒', '🤕'],
  },
  {
    label: 'Cử chỉ',
    emojis: ['👍', '👎', '👌', '🤌', '✌️', '🤞', '🫰', '🤟', '🤘', '👏', '🙌', '🫶', '🤲', '🤝', '🙏', '💪', '🫡', '👋', '🖐️', '✋', '🤚', '🖖', '☝️', '👆', '👇', '👉', '👈', '✊', '👊', '🤛', '🤜', '💅', '🤳'],
  },
  {
    label: 'Tình yêu',
    emojis: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❤️‍🔥', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟', '🌹', '🥀', '💐', '🌷', '🌸', '🌺', '🌻', '🌼', '🍀', '⭐', '✨', '💫', '🌟', '🔥', '💧', '🎉', '🎊', '🎈', '🎁'],
  },
  {
    label: 'Đồ vật',
    emojis: ['☕', '🍵', '🍺', '🍻', '🥂', '🍷', '🥤', '🧋', '🍰', '🎂', '🍜', '🍲', '🍱', '🍚', '🥐', '🍞', '🥖', '🍕', '🍔', '🍟', '🌮', '🍣', '🍩', '🍪', '🍎', '🍊', '🍉', '🍇', '🥭', '🍌', '⚽', '🏀', '🎮', '🎧', '🎵', '📱', '💻', '📷', '✈️', '🚗', '🏡', '🌙', '☀️', '⛅', '🌧️', '⚡', '🌈'],
  },
]

interface EmojiPickerProps {
  onPick: (emoji: string) => void
}

export const EmojiPicker = memo(function EmojiPicker({ onPick }: EmojiPickerProps) {
  const groups = useMemo(() => EMOJI_GROUPS, [])
  return (
    <div className="wc-scroll h-56 overflow-y-auto overscroll-contain bg-black/[0.02] p-2 dark:bg-white/5">
      {groups.map((g) => (
        <div key={g.label} className="mb-2">
          <p className="px-1 pb-1 text-[11px] font-medium text-neutral-400">{g.label}</p>
          <div className="grid grid-cols-8 gap-1 sm:grid-cols-9">
            {g.emojis.map((e) => (
              <button
                key={e}
                type="button"
                aria-label={`Chèn ${e}`}
                onClick={() => onPick(e)}
                className="rounded-md py-1 text-2xl leading-none transition-transform duration-100 hover:scale-125 hover:bg-black/5 dark:hover:bg-white/10"
              >
                {e}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
})
