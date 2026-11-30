export type Me = {
  id: string
  username: string
  phone: string | null
  email: string | null
  qrToken: string
  name: string
  avatarColor: string
  bio: string
  token: string
}

export type PublicUser = {
  id: string
  username: string
  name: string
  avatarColor: string
  bio?: string
}

export type MessageDTO = {
  id: string
  conversationId: string
  senderId: string
  senderName: string | null
  senderAvatarColor: string | null
  type: string
  content: string
  images: string[]
  clientMsgId: string | null
  createdAt: string
}

export type ChatMessage = MessageDTO & {
  pending?: boolean
  failed?: boolean
}

export type ConversationDTO = {
  id: string
  type: string
  name: string | null
  groupAvatarColor: string | null
  title: string
  lastMessage: MessageDTO | null
  unread: number
  members: { userId: string; name: string; username: string; avatarColor: string; role: string; lastSeenAt?: string }[]
  otherUser: { id: string; name: string; username: string; avatarColor: string } | null
  lastMessageAt: string
}

export type FriendDTO = {
  id: string
  username: string
  name: string
  avatarColor: string
  bio: string
  lastSeenAt: string
}

export type FriendRequestDTO = {
  id: string
  user: PublicUser
  createdAt: string
}

export type SearchUserDTO = PublicUser & {
  friendship: 'none' | 'pending_out' | 'pending_in' | 'accepted'
}

export type MomentCommentDTO = {
  id: string
  author: { id: string; name: string; avatarColor: string }
  parentId: string | null
  parentAuthorName: string | null
  content: string
  createdAt: string
}

export type MomentDTO = {
  id: string
  author: { id: string; name: string; username: string; avatarColor: string }
  content: string
  images: string[]
  createdAt: string
  likeCount: number
  likedByMe: boolean
  likes: { userId: string; name: string }[]
  comments: MomentCommentDTO[]
}

export type NotificationDTO = {
  id: string
  type: string
  payload: string
  read: boolean
  createdAt: string
}
