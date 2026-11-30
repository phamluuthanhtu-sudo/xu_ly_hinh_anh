const TOKEN_KEY = 'wink_token'

/** Fired when a request hits 401 outside the auth endpoints - means the
 * session was invalidated (e.g. logged in on another device). */
const UNAUTHORIZED_EVENT = 'wink:unauthorized'

function handleSessionExpired() {
  clearToken()
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT))
  }
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null
  return window.localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken() {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(TOKEN_KEY)
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export async function api<T = unknown>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = {}
  const token = getToken()
  if (token) headers['authorization'] = `Bearer ${token}`
  if (options.body !== undefined) headers['content-type'] = 'application/json'

  const res = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    credentials: 'include',
  })

  let data: unknown = null
  try {
    data = await res.json()
  } catch {
    data = null
  }

  if (!res.ok) {
    // Session invalidated (token rotated by a newer login, or expired):
    // log the user out gracefully instead of leaving a broken UI.
    if (res.status === 401 && !path.startsWith('/api/auth/')) {
      handleSessionExpired()
    }
    const message =
      (data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : null) ?? `Lỗi ${res.status}`
    throw new ApiError(message, res.status)
  }
  return data as T
}

export async function uploadImage(file: File): Promise<string> {
  const form = new FormData()
  form.append('file', file)
  const token = getToken()
  const res = await fetch('/api/upload', {
    method: 'POST',
    body: form,
    headers: token ? { authorization: `Bearer ${token}` } : undefined,
    credentials: 'include',
  })
  let data: unknown = null
  try {
    data = await res.json()
  } catch {
    data = null
  }
  if (!res.ok || !data || typeof data !== 'object' || !('url' in data)) {
    if (res.status === 401) handleSessionExpired()
    throw new ApiError('Tải ảnh thất bại', res.status)
  }
  return (data as { url: string }).url
}
