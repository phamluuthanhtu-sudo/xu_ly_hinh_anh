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

export default function Page() {
  const status = useAuthStore((s) => s.status)
  const user = useAuthStore((s) => s.user)
  const init = useAuthStore((s) => s.init)

  // Hydrate auth một lần duy nhất
  useEffect(() => {
    init()
  }, [init])

  // Vòng đời socket + wiring events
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

  const fetchConversations = useChatStore((s) => s.fetchConversations)
  const fetchFriends = useContactsStore((s) => s.fetchFriends)
  const fetchRequests = useContactsStore((s) => s.fetchRequests)
  const fetchNotifications = useNotificationsStore((s) => s.fetch)
  const openConversation = useChatStore((s) => s.openConversation)
  const activeId = useChatStore((s) => s.activeId)
  const conversations = useChatStore((s) => s.conversations)
  const incoming = useContactsStore((s) => s.incoming)

  // Load dữ liệu ban đầu
  useEffect(() => {
    fetchConversations()
    fetchFriends()
    fetchRequests()
    fetchNotifications()
  }, [fetchConversations, fetchFriends, fetchRequests, fetchNotifications])

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  )

  const chatsBadge = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unread, 0),
    [conversations],
  )
  const contactsBadge = incoming.length

  // Chuyển tab thì đóng cửa sổ chat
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

        {/* Chat window trượt phủ toàn khung phone (che tab bar) */}
        <AnimatePresence>
          {activeConversation && <ChatWindow key={activeConversation.id} conversation={activeConversation} />}
        </AnimatePresence>

        {/* Bottom tab bar */}
        <TabBar active={tab} onChange={switchTab} chatsBadge={chatsBadge} contactsBadge={contactsBadge} />
      </div>
    </div>
  )
}
