'use client'

import { create } from 'zustand'
import { api, getSocket } from '@/lib/client-helpers'
import type { ChatMessage, ConversationDTO, MessageDTO } from '@/lib/types'
import { useAuthStore } from '@/store/auth'

export interface TypingUser {
  userId: string
  name: string
  at: number
}

function newClientMsgId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `c${Date.now()}${Math.random().toString(36).slice(2)}`
}

const sortConversations = (convs: ConversationDTO[]) =>
  [...convs].sort((a, b) => (a.lastMessageAt < b.lastMessageAt ? 1 : -1))

interface ChatState {
  conversations: ConversationDTO[]
  conversationsLoaded: boolean
  activeId: string | null
  messagesByConv: Record<string, ChatMessage[]>
  cursorsByConv: Record<string, string | null>
  hasMoreByConv: Record<string, boolean>
  loadingOlder: boolean
  loadingMessages: boolean
  typingByConv: Record<string, TypingUser[]>
  onlineUserIds: Set<string>

  fetchConversations: () => Promise<void>
  openConversation: (id: string | null) => Promise<void>
  fetchOlder: (convId: string) => Promise<void>
  sendMessage: (convId: string, payload: { type: 'text' | 'emoji' | 'image'; content: string; images?: string[] }) => Promise<void>
  markRead: (convId: string) => Promise<void>
  createSingle: (userId: string) => Promise<string | null>
  createGroup: (name: string, memberIds: string[]) => Promise<string | null>

  handleNewMessage: (message: MessageDTO) => void
  handleAck: (clientMsgId: string, message: MessageDTO | null, ok: boolean) => void
  handleTyping: (convId: string, userId: string, name: string, isTyping: boolean) => void
  handlePresence: (userId: string, online: boolean) => void
  setPresenceSnapshot: (ids: string[]) => void
  pruneTyping: () => void
  reset: () => void
}

export const useChatStore = create<ChatState>((set, get) => ({
  conversations: [],
  conversationsLoaded: false,
  activeId: null,
  messagesByConv: {},
  cursorsByConv: {},
  hasMoreByConv: {},
  loadingOlder: false,
  loadingMessages: false,
  typingByConv: {},
  onlineUserIds: new Set<string>(),

  fetchConversations: async () => {
    try {
      const data = await api<{ conversations: ConversationDTO[] }>('/api/conversations')
      set({ conversations: sortConversations(data.conversations), conversationsLoaded: true })
    } catch {
      set({ conversationsLoaded: true })
    }
  },

  openConversation: async (id) => {
    set({ activeId: id, loadingMessages: !!id })
    if (!id) return
    if (!get().messagesByConv[id]) {
      try {
        const data = await api<{ messages: ChatMessage[]; nextCursor: string | null; hasMore: boolean }>(
          `/api/conversations/${id}/messages?limit=30`,
        )
        set((s) => ({
          messagesByConv: { ...s.messagesByConv, [id]: data.messages },
          cursorsByConv: { ...s.cursorsByConv, [id]: data.nextCursor },
          hasMoreByConv: { ...s.hasMoreByConv, [id]: data.hasMore },
          loadingMessages: false,
        }))
      } catch {
        set({ loadingMessages: false })
      }
    } else {
      set({ loadingMessages: false })
    }

    // Clear badge optimistically + notify server
    const conv = get().conversations.find((c) => c.id === id)
    if (conv && conv.unread > 0) {
      set((s) => ({ conversations: s.conversations.map((c) => (c.id === id ? { ...c, unread: 0 } : c)) }))
    }
    get().markRead(id)
  },

  fetchOlder: async (convId) => {
    const state = get()
    if (state.loadingOlder || !state.hasMoreByConv[convId] || !state.cursorsByConv[convId]) return
    set({ loadingOlder: true })
    try {
      const data = await api<{ messages: ChatMessage[]; nextCursor: string | null; hasMore: boolean }>(
        `/api/conversations/${convId}/messages?limit=30&cursor=${encodeURIComponent(state.cursorsByConv[convId]!)}`,
      )
      set((s) => ({
        messagesByConv: { ...s.messagesByConv, [convId]: [...data.messages, ...(s.messagesByConv[convId] ?? [])] },
        cursorsByConv: { ...s.cursorsByConv, [convId]: data.nextCursor },
        hasMoreByConv: { ...s.hasMoreByConv, [convId]: data.hasMore },
        loadingOlder: false,
      }))
    } catch {
      set({ loadingOlder: false })
    }
  },

  sendMessage: async (convId, payload) => {
    const clientMsgId = newClientMsgId()
    const me = useAuthStore.getState().user
    const nowIso = new Date().toISOString()

    // Optimistic pending message
    const pendingMsg: ChatMessage = {
      id: `pending:${clientMsgId}`,
      conversationId: convId,
      senderId: me?.id ?? '',
      senderName: me?.name ?? null,
      senderAvatarColor: me?.avatarColor ?? null,
      type: payload.type,
      content: payload.content,
      images: payload.images ?? [],
      clientMsgId,
      createdAt: nowIso,
      pending: true,
    }
    set((s) => ({
      messagesByConv: { ...s.messagesByConv, [convId]: [...(s.messagesByConv[convId] ?? []), pendingMsg] },
      conversations: sortConversations(
        s.conversations.map((c) =>
          c.id === convId ? { ...c, lastMessage: pendingMsg as MessageDTO, lastMessageAt: nowIso } : c,
        ),
      ),
    }))

    const socket = getSocket()
    if (!socket || !socket.connected) {
      // REST fallback
      try {
        const data = await api<{ message: MessageDTO }>(`/api/conversations/${convId}/messages`, {
          method: 'POST',
          body: { ...payload, clientMsgId },
        })
        get().handleAck(clientMsgId, data.message, true)
        get().handleNewMessage(data.message)
      } catch {
        get().handleAck(clientMsgId, null, false)
      }
      return
    }

    socket.emit(
      'send_message',
      { conversationId: convId, ...payload, clientMsgId },
      (ack: { ok: boolean; message?: MessageDTO }) => {
        clearTimeout(ackTimeout)
        get().handleAck(clientMsgId, ack?.message ?? null, !!ack?.ok)
        if (ack?.ok && ack.message) {
          get().handleNewMessage(ack.message)
        }
      },
    )

    // Ack safety net: if the socket dies mid-flight, flip to failed after 8s
    const ackTimeout = setTimeout(() => {
      const stillPending = (get().messagesByConv[convId] ?? []).some(
        (m) => m.id === `pending:${clientMsgId}`,
      )
      if (stillPending) {
        get().handleAck(clientMsgId, null, false)
      }
    }, 8000)
  },

  markRead: async (convId) => {
    const socket = getSocket()
    if (socket && socket.connected) {
      socket.emit('read_message', { conversationId: convId })
    } else {
      api(`/api/conversations/${convId}/read`, { method: 'POST' }).catch(() => {})
    }
  },

  createSingle: async (userId) => {
    try {
      const data = await api<{ conversationId: string; conversations: ConversationDTO[] }>('/api/conversations', {
        method: 'POST',
        body: { type: 'single', userId },
      })
      set({ conversations: sortConversations(data.conversations), conversationsLoaded: true })
      return data.conversationId
    } catch {
      return null
    }
  },

  createGroup: async (name, memberIds) => {
    try {
      const data = await api<{ conversationId: string; conversations: ConversationDTO[] }>('/api/conversations', {
        method: 'POST',
        body: { type: 'group', name, memberIds },
      })
      set({ conversations: sortConversations(data.conversations), conversationsLoaded: true })
      return data.conversationId
    } catch {
      return null
    }
  },

  handleNewMessage: (message) => {
    if (!message || !message.id) return
    const state = get()
    const convId = message.conversationId
    const list = state.messagesByConv[convId]
    const meId = useAuthStore.getState().user?.id
    const isActive = state.activeId === convId
    const fromOther = message.senderId !== meId

    if (list) {
      const exists = list.some(
        (m) =>
          m.id === message.id ||
          (m.id === `pending:${message.clientMsgId}` && message.clientMsgId && m.clientMsgId === message.clientMsgId) ||
          (message.clientMsgId !== null && m.clientMsgId === message.clientMsgId && m.id !== `pending:${message.clientMsgId}`),
      )
      if (!exists) {
        set((s) => ({
          messagesByConv: { ...s.messagesByConv, [convId]: [...(s.messagesByConv[convId] ?? []), message] },
        }))
      }
    }

    // Update conversation preview + unread
    set((s) => ({
      conversations: sortConversations(
        s.conversations.map((c) => {
          if (c.id !== convId) return c
          const isNewer = !c.lastMessage || c.lastMessage.createdAt <= message.createdAt
          if (!isNewer && list) return c
          return {
            ...c,
            lastMessage: message,
            lastMessageAt: message.createdAt,
            unread: fromOther && !isActive ? c.unread + 1 : c.unread,
          }
        }),
      ),
      conversationsLoaded: true,
    }))

    // Auto mark read if conversation is open
    if (isActive && fromOther) {
      get().markRead(convId)
    }
  },

  handleAck: (clientMsgId, message, ok) => {
    set((s) => {
      const nextMessages: Record<string, ChatMessage[]> = {}
      for (const [convId, msgs] of Object.entries(s.messagesByConv)) {
        nextMessages[convId] = msgs.map((m) => {
          if (m.id === `pending:${clientMsgId}`) {
            if (ok && message) return { ...message }
            return { ...m, pending: false, failed: true }
          }
          return m
        })
      }
      return { messagesByConv: nextMessages }
    })
  },

  handleTyping: (convId, userId, name, isTyping) => {
    const meId = useAuthStore.getState().user?.id
    if (userId === meId) return
    set((s) => {
      const current = s.typingByConv[convId] ?? []
      if (isTyping) {
        const next = current.filter((t) => t.userId !== userId)
        next.push({ userId, name, at: Date.now() })
        return { typingByConv: { ...s.typingByConv, [convId]: next } }
      }
      return { typingByConv: { ...s.typingByConv, [convId]: current.filter((t) => t.userId !== userId) } }
    })
  },

  handlePresence: (userId, online) => {
    set((s) => {
      const next = new Set(s.onlineUserIds)
      if (online) next.add(userId)
      else next.delete(userId)
      return { onlineUserIds: next }
    })
  },

  setPresenceSnapshot: (ids) => {
    set({ onlineUserIds: new Set(ids) })
  },

  pruneTyping: () => {
    const now = Date.now()
    set((s) => {
      let changed = false
      const next: Record<string, TypingUser[]> = {}
      for (const [convId, typers] of Object.entries(s.typingByConv)) {
        const filtered = typers.filter((t) => now - t.at < 9500)
        if (filtered.length !== typers.length) changed = true
        if (filtered.length > 0) next[convId] = filtered
      }
      return changed ? { typingByConv: next } : s
    })
  },

  reset: () =>
    set({
      conversations: [],
      conversationsLoaded: false,
      activeId: null,
      messagesByConv: {},
      cursorsByConv: {},
      hasMoreByConv: {},
      typingByConv: {},
      onlineUserIds: new Set<string>(),
    }),
}))

// Periodic typing cleanup (client only)
if (typeof window !== 'undefined') {
  const timer = setInterval(() => {
    useChatStore.getState().pruneTyping()
  }, 3000)
  window.addEventListener('beforeunload', () => clearInterval(timer))
}
