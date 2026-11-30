'use client'

import { create } from 'zustand'
import { api } from '@/lib/client-helpers'
import type { MomentDTO, MomentCommentDTO } from '@/lib/types'

interface MomentsState {
  moments: MomentDTO[]
  cursor: string | null
  hasMore: boolean
  loading: boolean
  feedLoaded: boolean
  dirty: boolean
  authorFilter: string | null

  fetchFeed: (reset?: boolean) => Promise<void>
  markDirty: () => void
  clearDirty: () => void
  setAuthorFilter: (authorId: string | null) => void
  createMoment: (content: string, images: string[]) => Promise<void>
  deleteMoment: (id: string) => Promise<void>
  toggleLike: (id: string) => Promise<void>
  addComment: (momentId: string, content: string, parentId?: string) => Promise<MomentCommentDTO | null>
  reset: () => void
}

export const useMomentsStore = create<MomentsState>((set, get) => ({
  moments: [],
  cursor: null,
  hasMore: false,
  loading: false,
  feedLoaded: false,
  dirty: false,
  authorFilter: null,

  fetchFeed: async (reset = false) => {
    const state = get()
    if (state.loading) return
    if (!reset && !state.hasMore && state.feedLoaded) return
    const cursor = reset ? null : state.cursor
    set({ loading: true })
    try {
      const params = new URLSearchParams({ limit: '10' })
      if (cursor) params.set('cursor', cursor)
      if (state.authorFilter) params.set('authorId', state.authorFilter)
      const data = await api<{ moments: MomentDTO[]; nextCursor: string | null; hasMore: boolean }>(
        `/api/moments?${params.toString()}`,
      )
      set((s) => ({
        moments: reset ? data.moments : [...s.moments, ...data.moments],
        cursor: data.nextCursor,
        hasMore: data.hasMore,
        loading: false,
        feedLoaded: true,
      }))
    } catch {
      set({ loading: false, feedLoaded: true })
    }
  },

  markDirty: () => set({ dirty: true }),
  clearDirty: () => set({ dirty: false }),

  setAuthorFilter: (authorId) => {
    set({ authorFilter: authorId, moments: [], cursor: null, hasMore: false, feedLoaded: false })
    get().fetchFeed(true)
  },

  createMoment: async (content, images) => {
    const data = await api<{ moment: MomentDTO }>('/api/moments', {
      method: 'POST',
      body: { content, images },
    })
    set((s) => ({ moments: [data.moment, ...s.moments] }))
  },

  deleteMoment: async (id) => {
    await api(`/api/moments/${id}`, { method: 'DELETE' })
    set((s) => ({ moments: s.moments.filter((m) => m.id !== id) }))
  },

  toggleLike: async (id) => {
    // Optimistic
    set((s) => ({
      moments: s.moments.map((m) => {
        if (m.id !== id) return m
        const likedByMe = !m.likedByMe
        return {
          ...m,
          likedByMe,
          likeCount: likedByMe ? m.likeCount + 1 : Math.max(0, m.likeCount - 1),
        }
      }),
    }))
    try {
      const data = await api<{ liked: boolean; likeCount: number }>(`/api/moments/${id}/like`, { method: 'POST' })
      set((s) => ({
        moments: s.moments.map((m) =>
          m.id === id ? { ...m, likedByMe: data.liked, likeCount: data.likeCount } : m,
        ),
      }))
    } catch {
      // Revert khi thất bại
      set((s) => ({
        moments: s.moments.map((m) => {
          if (m.id !== id) return m
          const likedByMe = !m.likedByMe
          return { ...m, likedByMe, likeCount: likedByMe ? m.likeCount + 1 : Math.max(0, m.likeCount - 1) }
        }),
      }))
    }
  },

  addComment: async (momentId, content, parentId) => {
    try {
      const data = await api<{ comment: MomentCommentDTO }>(`/api/moments/${momentId}/comments`, {
        method: 'POST',
        body: { content, parentId },
      })
      set((s) => ({
        moments: s.moments.map((m) =>
          m.id === momentId ? { ...m, comments: [...m.comments, data.comment] } : m,
        ),
      }))
      return data.comment
    } catch {
      return null
    }
  },

  reset: () =>
    set({ moments: [], cursor: null, hasMore: false, loading: false, feedLoaded: false, dirty: false, authorFilter: null }),
}))
