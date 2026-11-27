import { serializeAvatarUrl } from './user.serializer.js';

export interface MessageDTO {
  id: string;
  conversationId: string;
  sender: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  } | null;
  body: string;
  createdAt: string;
  isMine: boolean;
}

export function serializeMessage(message: any, viewerId: string): MessageDTO {
  return {
    id: message.id,
    conversationId: message.conversationId,
    sender: message.sender
      ? {
          id: message.sender.id,
          username: message.sender.username,
          displayName: message.sender.displayName,
          avatarUrl: serializeAvatarUrl(message.sender.avatarPath),
        }
      : null,
    body: message.body,
    createdAt: message.createdAt.toISOString(),
    isMine: message.senderId === viewerId,
  };
}
