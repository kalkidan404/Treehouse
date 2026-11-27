import { ClubVisibility, MembershipPolicy, ClubRole } from '@prisma/client';
import { serializeImageUrl } from './listing.serializer.js';

export interface ClubSummaryDTO {
  id: string;
  name: string;
  description: string;
  coverUrl: string | null;
  visibility: ClubVisibility;
  membershipPolicy: MembershipPolicy | null;
  memberCount: number;
  interests: Array<{ id: number; slug: string; name: string }>;
  myRole?: ClubRole | null;
}

export interface ClubDetailDTO {
  id: string;
  name: string;
  description: string;
  coverUrl: string | null;
  visibility: ClubVisibility;
  membershipPolicy: MembershipPolicy | null;
  creator: {
    id: string;
    username: string;
    displayName: string;
  };
  memberCount: number;
  interests: Array<{ id: number; slug: string; name: string }>;
  isMember: boolean;
  role?: ClubRole | null;
  conversationId?: string | null;
  pendingJoinRequest?: { id: string } | null;
  pendingInvitation?: { id: string } | null;
}

export function serializeClubSummary(
  club: any,
  options?: {
    coverSignedUrl?: string | null;
    myRole?: ClubRole | null;
  }
): ClubSummaryDTO {
  const isPrivate = club.visibility === ClubVisibility.PRIVATE;
  const coverUrl = isPrivate
    ? options?.coverSignedUrl || null
    : club.coverPath
    ? serializeImageUrl(club.coverPath)
    : null;

  return {
    id: club.id,
    name: club.name,
    description: club.description,
    coverUrl,
    visibility: club.visibility,
    membershipPolicy: club.membershipPolicy,
    memberCount: club._count?.members || club.members?.length || 0,
    interests: (club.genres || []).map((cg: any) => ({
      id: cg.genre?.id || cg.genreId,
      slug: cg.genre?.slug,
      name: cg.genre?.name,
    })),
    myRole: options?.myRole || null,
  };
}

export function serializeClubDetail(
  club: any,
  options?: {
    isMember?: boolean;
    role?: ClubRole | null;
    conversationId?: string | null;
    coverSignedUrl?: string | null;
    pendingJoinRequest?: { id: string } | null;
    pendingInvitation?: { id: string } | null;
  }
): ClubDetailDTO {
  const isPrivate = club.visibility === ClubVisibility.PRIVATE;
  const coverUrl = isPrivate
    ? options?.coverSignedUrl || null
    : club.coverPath
    ? serializeImageUrl(club.coverPath)
    : null;

  return {
    id: club.id,
    name: club.name,
    description: club.description,
    coverUrl,
    visibility: club.visibility,
    membershipPolicy: club.membershipPolicy,
    creator: {
      id: club.creator.id,
      username: club.creator.username,
      displayName: club.creator.displayName,
    },
    memberCount: club._count?.members || club.members?.length || 0,
    interests: (club.genres || []).map((cg: any) => ({
      id: cg.genre?.id || cg.genreId,
      slug: cg.genre?.slug,
      name: cg.genre?.name,
    })),
    isMember: !!options?.isMember,
    role: options?.role || null,
    conversationId: options?.conversationId || null,
    pendingJoinRequest: options?.pendingJoinRequest || null,
    pendingInvitation: options?.pendingInvitation || null,
  };
}
