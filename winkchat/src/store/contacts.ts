'use client'

import { create } from 'zustand'
import { api } from '@/lib/client-helpers'
import type { FriendDTO, FriendRequestDTO, SearchUserDTO } from '@/lib/types'

interface ContactsState {
  friends: FriendDTO[]
  incoming: FriendRequestDTO[]
  outgoing: FriendRequestDTO[]
  loaded: boolean
  searchResults: SearchUserDTO[]
  searching: boolean

  fetchFriends: () => Promise<void>
  fetchRequests: () => Promise<void>
  search: (query: string) => Promise<void>
  clearSearch: () => void
  sendRequest: (userId: string) => Promise<void>
  sendRequestByUsername: (username: string) => Promise<void>
  acceptRequest: (id: string) => Promise<void>
  rejectRequest: (id: string) => Promise<void>
  removeFriend: (userId: string) => Promise<void>
  reset: () => void
}

export const useContactsStore = create<ContactsState>((set, get) => ({
  friends: [],
  incoming: [],
  outgoing: [],
  loaded: false,
  searchResults: [],
  searching: false,

  fetchFriends: async () => {
    try {
      const data = await api<{ friends: FriendDTO[] }>('/api/friends')
      set({ friends: data.friends, loaded: true })
    } catch {
      set({ loaded: true })
    }
  },

  fetchRequests: async () => {
    try {
      const data = await api<{ incoming: FriendRequestDTO[]; outgoing: FriendRequestDTO[] }>('/api/friends/requests')
      set({ incoming: data.incoming, outgoing: data.outgoing })
    } catch {
      // ignore
    }
  },

  search: async (query) => {
    const q = query.trim()
    if (!q) {
      set({ searchResults: [], searching: false })
      return
    }
    set({ searching: true })
    try {
      const data = await api<{ users: SearchUserDTO[] }>(`/api/users?search=${encodeURIComponent(q)}`)
      // Bỏ qua kết quả cũ (stale)
      if (q === query.trim()) {
        set({ searchResults: data.users, searching: false })
      }
    } catch {
      set({ searching: false })
    }
  },

  clearSearch: () => set({ searchResults: [], searching: false }),

  sendRequest: async (userId) => {
    await api('/api/friends/requests', { method: 'POST', body: { userId } })
    await Promise.all([get().fetchRequests(), get().fetchFriends()])
    set((s) => ({
      searchResults: s.searchResults.map((u) => (u.id === userId ? { ...u, friendship: 'pending_out' } : u)),
    }))
  },

  sendRequestByUsername: async (username) => {
    await api('/api/friends/requests', { method: 'POST', body: { username } })
    await get().fetchRequests()
  },

  acceptRequest: async (id) => {
    await api(`/api/friends/requests/${id}`, { method: 'PUT', body: { action: 'accept' } })
    await Promise.all([get().fetchRequests(), get().fetchFriends()])
  },

  rejectRequest: async (id) => {
    await api(`/api/friends/requests/${id}`, { method: 'PUT', body: { action: 'reject' } })
    await get().fetchRequests()
  },

  removeFriend: async (userId) => {
    await api(`/api/friends/${userId}`, { method: 'DELETE' })
    await Promise.all([get().fetchFriends(), get().fetchRequests()])
    set((s) => ({ friends: s.friends.filter((f) => f.id !== userId) }))
  },

  reset: () =>
    set({ friends: [], incoming: [], outgoing: [], loaded: false, searchResults: [], searching: false }),
}))
