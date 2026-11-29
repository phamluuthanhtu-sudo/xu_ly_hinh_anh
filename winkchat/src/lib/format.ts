/** Format helpers. Tất cả hàm client-safe (tránh hydration mismatch). */

export function initials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    // Chỉ dùng từ bắt đầu bằng chữ/số (lọc "(Dev)", emoji...)
    .filter((p) => /^[a-zA-Z0-9À-ỹ]/.test(p))
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

const pad = (n: number) => String(n).padStart(2, '0')

/** HH:mm cho tin nhắn hôm nay */
export function formatTime(iso: string): string {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

/** Preview danh sách hội thoại: HH:mm hôm nay, "T4" trong tuần, dd/mm còn lại */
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

/** Divider tin nhắn: "Hôm qua", "Thứ tư, 25/11"... */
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

/** Feed moments: thời gian tương đối "5 phút trước" */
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

/** Trạng thái hoạt động cho chat đơn */
export function formatLastSeen(iso: string): string {
  return `Hoạt động ${formatRelative(iso)}`
}

export function isEmojiOnly(text: string): boolean {
  if (!text) return false
  // Heuristic: không có chữ/số và ngắn
  const stripped = text.replace(/[\p{Emoji}\p{Emoji_Presentation}\p{Emoji_Modifier}\s\u200d\ufe0f]/gu, '')
  return stripped.length === 0 && [...text].length <= 6
}
