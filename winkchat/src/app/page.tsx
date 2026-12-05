'use client'

import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { MessageCircle } from 'lucide-react'
import { useAuthStore } from '@/store/auth'
import { useChatStore } from '@/store/chat'
import { useContactsStore } from '@/store/contacts'
import { useNotificationsStore } from '@/store/notifications'
import { useSocketBridge } from '@/lib/socket-bridge'
import { AuthScreen } from '@/components/auth/AuthScreen'
import { ConversationList } from '@/components/chat/ConversationList'
import { ChatWindow } from '@/components/chat/ChatWindow'
import { ContactsView } from '@/components/contacts/ContactsView'
import { DiscoverView } from '@/components/discover/MomentsFeed'
import { MeView } from '@/components/me/MeView'
import { TabBar, type TabKey } from '@/components/shared/TabBar'
import { UserProfileSheet } from '@/components/contacts/UserProfileSheet'
import { resolveQrText } from '@/components/shared/QrDialogs'
import { toast } from 'sonner'

export default function Page() {
  const status = useAuthStore((s) => s.status)
  const user = useAuthStore((s) => s.user)
  const init = useAuthStore((s) => s.init)

  // One-time auth hydration
  useEffect(() => {
    init()
  }, [init])

  // Session expired (401 from any API call, e.g. logged in on another device):
  // gracefully return to the login screen.
  useEffect(() => {
    const onUnauthorized = () => {
      if (useAuthStore.getState().status === 'authed') {
        useAuthStore.getState().reset()
        toast.error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
      }
    }
    window.addEventListener('wink:unauthorized', onUnauthorized)
    return () => {
      window.removeEventListener('wink:unauthorized', onUnauthorized)
    }
  }, [])

  // Socket lifecycle + event wiring
  useSocketBridge()

  if (status === 'loading') {
    return <SplashScreen />
  }

  if (!user) {
    return <AuthScreen />
  }

  return <AppShell />
}

function SplashScreen() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#EDEDED] dark:bg-[#111]">
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="wc-bg-green flex h-20 w-20 items-center justify-center rounded-3xl shadow-xl shadow-[#07C160]/30"
      >
        <MessageCircle size={44} className="text-white" strokeWidth={1.8} />
      </motion.div>
      <motion.p
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
        className="text-[15px] font-medium text-black/50 dark:text-white/50"
      >
        WinkChat
      </motion.p>
    </div>
  )
}

function AppShell() {
  const [tab, setTab] = useState<TabKey>('chats')
  const [qrAddUserId, setQrAddUserId] = useState<string | null>(null)

  const fetchConversations = useChatStore((s) => s.fetchConversations)
  const fetchFriends = useContactsStore((s) => s.fetchFriends)
  const fetchRequests = useContactsStore((s) => s.fetchRequests)
  const fetchNotifications = useNotificationsStore((s) => s.fetch)
  const openConversation = useChatStore((s) => s.openConversation)
  const activeId = useChatStore((s) => s.activeId)
  const conversations = useChatStore((s) => s.conversations)
  const incoming = useContactsStore((s) => s.incoming)

  // Initial data load
  useEffect(() => {
    fetchConversations()
    fetchFriends()
    fetchRequests()
    fetchNotifications()
  }, [fetchConversations, fetchFriends, fetchRequests, fetchNotifications])

  // Deep link: /?add=<qrToken> opens the add-friend profile sheet
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const add = params.get('add')
    if (!add) return
    // Clean the URL so refresh doesn't re-trigger
    window.history.replaceState({}, '', window.location.pathname)
    resolveQrText(add)
      .then((data) => {
        if (data.isMe) {
          toast.info('Đây là mã QR của chính bạn')
        } else {
          setQrAddUserId(data.user.id)
        }
      })
      .catch(() => {
        toast.error('Link kết bạn không hợp lệ')
      })
  }, [])

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  )

  const chatsBadge = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unread, 0),
    [conversations],
  )
  const contactsBadge = incoming.length

  // Tab switching closes the chat window
  const switchTab = (next: TabKey) => {
    if (next !== tab && activeId) openConversation(null)
    setTab(next)
  }

  return (
    <div className="flex min-h-dvh justify-center bg-neutral-200/60 dark:bg-neutral-900/80 sm:items-center sm:py-6">
      <div
        className="wc-panel relative flex h-dvh w-full max-w-[460px] flex-col overflow-hidden shadow-xl shadow-black/10 dark:shadow-black/40 sm:h-[860px] sm:max-h-[92dvh] sm:rounded-[28px]"
        role="application"
        aria-label="WinkChat"
      >
        {/* Tab views */}
        <div className="relative flex-1 overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={tab}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="absolute inset-0"
            >
              {tab === 'chats' && <ConversationList />}
              {tab === 'contacts' && <ContactsView />}
              {tab === 'discover' && <DiscoverView />}
              {tab === 'me' && <MeView />}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Chat window slides over the whole phone frame (covers the tab bar) */}
        <AnimatePresence>
          {activeConversation && <ChatWindow key={activeConversation.id} conversation={activeConversation} />}
        </AnimatePresence>

        {/* QR deep-link add-friend sheet */}
        {qrAddUserId && (
          <UserProfileSheet userId={qrAddUserId} onClose={() => setQrAddUserId(null)} />
        )}

        {/* Bottom tab bar */}
        <TabBar active={tab} onChange={switchTab} chatsBadge={chatsBadge} contactsBadge={contactsBadge} />
      </div>
    </div>
  )
}
