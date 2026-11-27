import { RequestStatus } from '@prisma/client';
import { serializeAvatarUrl } from './user.serializer.js';

export interface FriendshipRequestDTO {
  id: string;
  sender: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  recipient: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  status: RequestStatus;
  createdAt: string;
  respondedAt: string | null;
}

export interface FriendshipDTO {
  id: string;
  friend: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  createdAt: string;
}

export function serializeFriendshipRequest(req: any): FriendshipRequestDTO {
  return {
    id: req.id,
    sender: {
      id: req.sender.id,
      username: req.sender.username,
      displayName: req.sender.displayName,
      avatarUrl: serializeAvatarUrl(req.sender.avatarPath),
    },
    recipient: {
      id: req.recipient.id,
      username: req.recipient.username,
      displayName: req.recipient.displayName,
      avatarUrl: serializeAvatarUrl(req.recipient.avatarPath),
    },
    status: req.status,
    createdAt: req.createdAt.toISOString(),
    respondedAt: req.respondedAt ? req.respondedAt.toISOString() : null,
  };
}

export function serializeFriendship(friendship: any, viewerId: string): FriendshipDTO {
  const friend = friendship.userLowId === viewerId ? friendship.userHigh : friendship.userLow;
  return {
    id: friendship.id,
    friend: {
      id: friend.id,
      username: friend.username,
      displayName: friend.displayName,
      avatarUrl: serializeAvatarUrl(friend.avatarPath),
    },
    createdAt: friendship.createdAt.toISOString(),
  };
}
