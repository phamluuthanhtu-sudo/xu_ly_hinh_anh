'use client'

import { create } from 'zustand'
import { api } from '@/lib/client-helpers'
import type { NotificationDTO } from '@/lib/types'

interface NotificationsState {
  items: NotificationDTO[]
  unread: number
  loaded: boolean

  fetch: () => Promise<void>
  markAllRead: () => Promise<void>
  receive: (n: NotificationDTO) => void
  reset: () => void
}

export const useNotificationsStore = create<NotificationsState>((set, get) => ({
  items: [],
  unread: 0,
  loaded: false,

  fetch: async () => {
    try {
      const data = await api<{ notifications: NotificationDTO[]; unread: number }>('/api/notifications')
      set({ items: data.notifications, unread: data.unread, loaded: true })
    } catch {
      set({ loaded: true })
    }
  },

  markAllRead: async () => {
    set({ unread: 0, items: get().items.map((n) => ({ ...n, read: true })) })
    api('/api/notifications', { method: 'POST' }).catch(() => {})
  },

  receive: (n) => {
    if (get().items.some((x) => x.id === n.id)) return
    set((s) => ({ items: [n, ...s.items].slice(0, 60), unread: s.unread + 1 }))
  },

  reset: () => set({ items: [], unread: 0, loaded: false }),
}))
