/** Format helpers. All functions are client-safe (no SSR usage to avoid hydration mismatch). */

export function initials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    // Only use words that start with a letter or digit (filters "(Dev)", emojis, etc.)
    .filter((p) => /^[a-zA-Z0-9À-ỹ]/.test(p))
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

const pad = (n: number) => String(n).padStart(2, '0')

/** HH:mm for today's messages */
export function formatTime(iso: string): string {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

/** Conversation list preview time: HH:mm today, "T4" weekday within this week, dd/mm otherwise */
export function formatListTime(iso: string): string {
  const d = new Date(iso)
  const now = new Date()
  if (isSameDay(d, now)) return `${pad(d.getHours())}:${pad(d.getMinutes())}`
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (isSameDay(d, yesterday)) return 'Hôm qua'
  const weekAgo = new Date(now)
  weekAgo.setDate(now.getDate() - 6)
  if (d >= weekAgo) {
    const weekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
    return weekdays[d.getDay()]
  }
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`
}

/** Message divider: "Hôm qua", "T4, 25/11" etc. */
export function formatDayDivider(iso: string): string {
  const d = new Date(iso)
  const now = new Date()
  if (isSameDay(d, now)) return `${pad(d.getHours())}:${pad(d.getMinutes())}`
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (isSameDay(d, yesterday)) return 'Hôm qua'
  const weekdays = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy']
  if (d.getFullYear() === now.getFullYear()) {
    return `${weekdays[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`
  }
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** Moments feed: relative time like "5 phút trước" */
export function formatRelative(iso: string): string {
  const d = new Date(iso).getTime()
  const diff = Date.now() - d
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour
  if (diff < 0) return 'vừa xong'
  if (diff < minute) return 'vừa xong'
  if (diff < hour) return `${Math.floor(diff / minute)} phút trước`
  if (diff < day) return `${Math.floor(diff / hour)} giờ trước`
  if (diff < 2 * day) return 'hôm qua'
  if (diff < 7 * day) return `${Math.floor(diff / day)} ngày trước`
  const date = new Date(iso)
  if (date.getFullYear() === new Date().getFullYear()) {
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}`
  }
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`
}

/** Last seen text for single chats */
export function formatLastSeen(iso: string): string {
  return `Hoạt động ${formatRelative(iso)}`
}

export function isEmojiOnly(text: string): boolean {
  if (!text) return false
  // Rough heuristic: text has no letters/digits and is short
  const stripped = text.replace(/[\p{Emoji}\p{Emoji_Presentation}\p{Emoji_Modifier}\s\u200d\ufe0f]/gu, '')
  return stripped.length === 0 && [...text].length <= 6
}
