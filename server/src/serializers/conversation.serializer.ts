import { ConversationType } from '@prisma/client';
import { serializeAvatarUrl } from './user.serializer.js';
import { serializeImageUrl } from './listing.serializer.js';

export interface ConversationSummaryDTO {
  id: string;
  type: ConversationType;
  name: string;
  avatarUrl: string | null;
  lastMessage: {
    body: string;
    createdAt: string;
    senderName: string | null;
  } | null;
  unreadCount: number;
  otherUser?: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  } | null;
  club?: {
    id: string;
    name: string;
  } | null;
  isReadOnly?: boolean;
}

export function serializeConversationSummary(
  conversation: any,
  viewerId: string,
  options?: {
    unreadCount?: number;
    isReadOnly?: boolean;
    coverSignedUrl?: string | null;
  }
): ConversationSummaryDTO {
  const isPrivate = conversation.type === ConversationType.PRIVATE;
  let otherMemberUser = null;

  if (isPrivate) {
    const otherMember = (conversation.members || []).find((m: any) => m.userId !== viewerId);
    otherMemberUser = otherMember?.user || null;
  }

  const name = isPrivate
    ? otherMemberUser?.displayName || 'Deleted user'
    : conversation.club?.name || 'Club Conversation';

  const avatarUrl = isPrivate
    ? serializeAvatarUrl(otherMemberUser?.avatarPath)
    : options?.coverSignedUrl || (conversation.club?.coverPath ? serializeImageUrl(conversation.club.coverPath) : null);

  const lastMsg = conversation.messages && conversation.messages.length > 0 ? conversation.messages[0] : null;

  return {
    id: conversation.id,
    type: conversation.type,
    name,
    avatarUrl,
    lastMessage: lastMsg
      ? {
          body: lastMsg.body,
          createdAt: lastMsg.createdAt.toISOString(),
          senderName: lastMsg.sender?.displayName || 'Deleted user',
        }
      : null,
    unreadCount: options?.unreadCount || 0,
    otherUser: isPrivate && otherMemberUser
      ? {
          id: otherMemberUser.id,
          username: otherMemberUser.username,
          displayName: otherMemberUser.displayName,
          avatarUrl: serializeAvatarUrl(otherMemberUser.avatarPath),
        }
      : null,
    club: !isPrivate && conversation.club
      ? {
          id: conversation.club.id,
          name: conversation.club.name,
        }
      : null,
    isReadOnly: !!options?.isReadOnly,
  };
}
