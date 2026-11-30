'use client'

/**
 * Socket bridge: connects auth state to the socket lifecycle and wires
 * all server events into the zustand stores. Called once from the app root.
 */
import { useEffect } from 'react'
import { connectSocket, disconnectSocket, onServerEvent, getSocket } from '@/lib/socket'
import { useAuthStore } from '@/store/auth'
import { useChatStore } from '@/store/chat'
import { useNotificationsStore } from '@/store/notifications'
import { useMomentsStore } from '@/store/moments'
import { useContactsStore } from '@/store/contacts'
import { toast } from 'sonner'

export function useSocketBridge() {
  const user = useAuthStore((s) => s.user)
  const userId = user?.id

  useEffect(() => {
    if (!user || !userId) {
      disconnectSocket()
      return
    }

    const socket = connectSocket(user.token)

    onServerEvent(socket, 'new_message', ({ message }) => {
      useChatStore.getState().handleNewMessage(message)
    })

    onServerEvent(socket, 'typing', ({ conversationId, userId: uid, name, isTyping }) => {
      useChatStore.getState().handleTyping(conversationId, uid, name, isTyping)
    })

    onServerEvent(socket, 'presence', ({ userId: uid, online }) => {
      useChatStore.getState().handlePresence(uid, online)
    })

    onServerEvent(socket, 'presence_snapshot', ({ onlineUserIds }) => {
      useChatStore.getState().setPresenceSnapshot(onlineUserIds)
    })

    onServerEvent(socket, 'read', ({ conversationId, userId: uid, lastReadMessageId }) => {
      // handled implicitly via store state; kept for future read receipts
      void conversationId
      void uid
      void lastReadMessageId
    })

    onServerEvent(socket, 'notification', (n) => {
      useNotificationsStore.getState().receive({ ...n, read: false })
      // Refresh relevant stores based on notification type
      if (n.type === 'friend_request' || n.type === 'friend_accept') {
        useContactsStore.getState().fetchRequests()
        useContactsStore.getState().fetchFriends()
      }
      try {
        const payload = JSON.parse(n.payload) as { fromName?: string; text?: string }
        if (payload?.text) {
          toast(payload.text, {
            description: payload.fromName,
            duration: 4000,
          })
        }
      } catch {
        // ignore malformed payloads
      }
    })

    onServerEvent(socket, 'conversation_updated', () => {
      useChatStore.getState().fetchConversations()
    })

    onServerEvent(socket, 'moments_updated', () => {
      useMomentsStore.getState().markDirty()
    })

    const onConnect = () => {
      // Re-sync after reconnect (rooms are re-joined server-side via middleware)
      useChatStore.getState().fetchConversations()
      const activeId = useChatStore.getState().activeId
      if (activeId) {
        // Refetch active conversation messages to fill any gap
        useChatStore.setState((s) => {
          const next = { ...s.messagesByConv }
          delete next[activeId]
          return { messagesByConv: next }
        })
        useChatStore.getState().openConversation(activeId)
      }
    }
    socket.on('connect', onConnect)

    const onConnectError = (err: Error) => {
      // Token became invalid (e.g. logged in elsewhere) -> logout
      if (err.message === 'invalid token' || err.message === 'auth failed') {
        useAuthStore.getState().reset()
      }
    }
    socket.on('connect_error', onConnectError)

    return () => {
      socket.off('connect', onConnect)
      socket.off('connect_error', onConnectError)
      disconnectSocket()
    }
  }, [userId, user?.token])
}
