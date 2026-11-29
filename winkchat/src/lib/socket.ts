'use client'

import { io, type Socket } from 'socket.io-client'
import type { MessageDTO } from '@/lib/types'

let socket: Socket | null = null

export function getSocket(): Socket | null {
  return socket
}

export function connectSocket(token: string): Socket {
  if (socket) socket.disconnect()
  // Kết nối qua gateway: query XTransformPort=3003, path mặc định /socket.io
  socket = io('/?XTransformPort=3003', {
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    auth: { token },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 800,
    reconnectionDelayMax: 5000,
    timeout: 12000,
  })
  return socket
}

export function disconnectSocket() {
  if (socket) {
    socket.removeAllListeners()
    socket.disconnect()
    socket = null
  }
}

export type ServerEvents = {
  new_message: { message: MessageDTO }
  typing: { conversationId: string; userId: string; name: string; isTyping: boolean }
  presence: { userId: string; online: boolean }
  presence_snapshot: { onlineUserIds: string[] }
  read: { conversationId: string; userId: string; lastReadMessageId: string }
  notification: { id: string; type: string; payload: string; createdAt: string }
  conversation_updated: { conversationId: string; reason?: string }
  moments_updated: { momentId: string; fromUserId: string }
}

/** Type-safe subscribe helper */
export function onServerEvent<K extends keyof ServerEvents>(
  socket: Socket,
  event: K,
  handler: (payload: ServerEvents[K]) => void,
) {
  socket.on(event as string, handler as (payload: unknown) => void)
}
