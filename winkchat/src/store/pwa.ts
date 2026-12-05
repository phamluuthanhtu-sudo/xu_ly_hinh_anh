'use client'

import { create } from 'zustand'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

interface PwaState {
  canInstall: boolean
  installed: boolean
  deferredPrompt: BeforeInstallPromptEvent | null
  setDeferredPrompt: (e: BeforeInstallPromptEvent | null) => void
  markInstalled: () => void
  promptInstall: () => Promise<boolean>
}

/** Tracks the browser's PWA install availability & state. */
export const usePwaStore = create<PwaState>((set, get) => ({
  canInstall: false,
  installed: false,
  deferredPrompt: null,

  setDeferredPrompt: (e) =>
    set({ deferredPrompt: e, canInstall: e !== null }),

  markInstalled: () => set({ installed: true, canInstall: false, deferredPrompt: null }),

  promptInstall: async () => {
    const { deferredPrompt } = get()
    if (!deferredPrompt) return false
    try {
      await deferredPrompt.prompt()
      const choice = await deferredPrompt.userChoice
      if (choice.outcome === 'accepted') {
        get().markInstalled()
        return true
      }
    } catch {
      // ignore
    }
    return false
  },
}))
