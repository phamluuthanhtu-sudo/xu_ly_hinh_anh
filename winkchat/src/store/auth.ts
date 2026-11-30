import { create } from 'zustand'
import { api, setToken, clearToken, getToken } from '@/lib/api'
import type { Me } from '@/lib/types'

interface AuthState {
  user: Me | null
  status: 'loading' | 'authed' | 'guest'
  error: string | null
  init: () => Promise<void>
  login: (identifier: string, password: string) => Promise<void>
  register: (identifier: string, password: string, name: string) => Promise<void>
  logout: () => Promise<void>
  updateProfile: (data: { name?: string; bio?: string; avatarColor?: string }) => Promise<void>
  reset: () => void
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  status: 'loading',
  error: null,

  init: async () => {
    try {
      const data = await api<{ user: Me }>('/api/auth/me')
      setToken(data.user.token)
      set({ user: data.user, status: 'authed' })
    } catch {
      clearToken()
      set({ status: 'guest', user: null })
    }
  },

  login: async (identifier, password) => {
    const data = await api<{ user: Me }>('/api/auth/login', {
      method: 'POST',
      body: { identifier, password },
    })
    setToken(data.user.token)
    set({ user: data.user, status: 'authed', error: null })
  },

  register: async (identifier, password, name) => {
    const data = await api<{ user: Me }>('/api/auth/register', {
      method: 'POST',
      body: { identifier, password, name: name || undefined },
    })
    setToken(data.user.token)
    set({ user: data.user, status: 'authed', error: null })
  },

  logout: async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' })
    } catch {
      // ignore network errors on logout
    }
    clearToken()
    set({ user: null, status: 'guest' })
  },

  updateProfile: async (data) => {
    const updated = await api<{ user: Me }>('/api/auth/me', { method: 'PATCH', body: data })
    set({ user: { ...updated.user, token: get().user?.token ?? '' } })
  },

  reset: () => set({ user: null, status: 'guest', error: null }),
}))
