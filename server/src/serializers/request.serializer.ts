import { RequestMethod, RequestStatus } from '@prisma/client';
import { serializeAvatarUrl } from './user.serializer.js';
import { serializeImageUrl } from './listing.serializer.js';

export interface BookRequestDTO {
  id: string;
  listing: {
    id: string;
    title: string;
    author: string;
    coverThumbUrl: string | null;
  };
  requester: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  owner: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  requestedMethod: RequestMethod;
  status: RequestStatus;
  note: string | null;
  createdAt: string;
  respondedAt: string | null;
}

export function serializeBookRequest(request: any): BookRequestDTO {
  const coverImage = request.listing?.images && request.listing.images.length > 0 ? request.listing.images[0] : null;

  return {
    id: request.id,
    listing: {
      id: request.listing.id,
      title: request.listing.title,
      author: request.listing.author,
      coverThumbUrl: coverImage ? serializeImageUrl(coverImage.thumbPath || coverImage.path) : null,
    },
    requester: {
      id: request.requester.id,
      username: request.requester.username,
      displayName: request.requester.displayName,
      avatarUrl: serializeAvatarUrl(request.requester.avatarPath),
    },
    owner: {
      id: request.owner.id,
      username: request.owner.username,
      displayName: request.owner.displayName,
      avatarUrl: serializeAvatarUrl(request.owner.avatarPath),
    },
    requestedMethod: request.requestedMethod,
    status: request.status,
    note: request.note,
    createdAt: request.createdAt.toISOString(),
    respondedAt: request.respondedAt ? request.respondedAt.toISOString() : null,
  };
}
