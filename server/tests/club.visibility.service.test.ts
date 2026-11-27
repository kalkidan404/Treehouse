import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClubMemberStatus, ClubRole, ClubVisibility, MembershipPolicy } from '@prisma/client';

const mocks = vi.hoisted(() => ({
  clubFindMany: vi.fn(),
  clubFindUnique: vi.fn(),
  membershipFindMany: vi.fn(),
  membershipFindFirst: vi.fn(),
  joinRequestFindFirst: vi.fn(),
  invitationFindFirst: vi.fn(),
  invitationFindMany: vi.fn(),
}));

vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    bookClub: { findMany: mocks.clubFindMany, findUnique: mocks.clubFindUnique },
    clubMember: { findMany: mocks.membershipFindMany, findFirst: mocks.membershipFindFirst },
    clubJoinRequest: { findFirst: mocks.joinRequestFindFirst },
    clubInvitation: { findFirst: mocks.invitationFindFirst, findMany: mocks.invitationFindMany },
  },
}));
vi.mock('../src/lib/tx.js', () => ({ withTransaction: vi.fn(), lockRow: vi.fn() }));
vi.mock('../src/lib/storage.js', () => ({ storage: { createSignedUrl: vi.fn() } }));
vi.mock('../src/config/env.js', () => ({ env: { SUPABASE_PRIVATE_BUCKET: 'private' } }));
vi.mock('../src/lib/images.js', () => ({ processClubCoverImage: vi.fn() }));
vi.mock('../src/services/notification.service.js', () => ({ notify: vi.fn() }));
vi.mock('../src/realtime/rooms.js', () => ({
  joinUserToConversation: vi.fn(),
  revokeUserFromConversation: vi.fn(),
}));
vi.mock('../src/policies/block.policy.js', () => ({ isBlockedBetween: vi.fn() }));

import { getClubDetail, listMyClubs, listPublicClubs } from '../src/services/club.service.js';
import {
  getClubInvitationPreview,
  listMyInvitations,
} from '../src/services/clubInvitation.service.js';
import { listClubMembers } from '../src/services/clubMembership.service.js';

const viewerId = '00000000-0000-4000-8000-000000000001';
const clubId = '00000000-0000-4000-8000-000000000002';
const invitationId = '00000000-0000-4000-8000-000000000003';

function publicClub(id: string) {
  return {
    id,
    name: `Club ${id.slice(-1)}`,
    description: 'Readers sharing books.',
    coverPath: null,
    visibility: ClubVisibility.PUBLIC,
    membershipPolicy: MembershipPolicy.APPROVAL_REQUIRED,
    creator: { id: viewerId, username: 'owner', displayName: 'Club Owner' },
    genres: [],
    conversation: { id: 'private-conversation-id' },
    _count: { members: 3 },
  };
}

describe('club visibility services', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.clubFindMany.mockResolvedValue([]);
    mocks.clubFindUnique.mockResolvedValue(publicClub(clubId));
    mocks.membershipFindMany.mockResolvedValue([]);
    mocks.membershipFindFirst.mockResolvedValue(null);
    mocks.joinRequestFindFirst.mockResolvedValue(null);
    mocks.invitationFindFirst.mockResolvedValue(null);
    mocks.invitationFindMany.mockResolvedValue([]);
  });

  it('limits discovery to public clubs and paginates results', async () => {
    mocks.clubFindMany.mockResolvedValue([
      { ...publicClub(clubId), createdAt: new Date('2026-01-03T00:00:00.000Z') },
      { ...publicClub('00000000-0000-4000-8000-000000000004'), createdAt: new Date('2026-01-02T00:00:00.000Z') },
    ]);

    const result = await listPublicClubs({ q: 'reading', genre: 'fantasy', limit: 1 });
    const query = mocks.clubFindMany.mock.calls[0]?.[0];

    expect(query.where.visibility).toBe(ClubVisibility.PUBLIC);
    expect(query.where.name).toEqual({ contains: 'reading', mode: 'insensitive' });
    expect(query.where.genres.some.genre.slug).toBe('fantasy');
    expect(query.take).toBe(2);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.visibility).toBe(ClubVisibility.PUBLIC);
    expect(result.nextCursor).toBeTruthy();

    await listPublicClubs({ limit: 1, cursor: result.nextCursor ?? undefined });
    expect(mocks.clubFindMany.mock.calls[1]?.[0].where.OR).toBeDefined();
    expect(mocks.clubFindMany.mock.calls[1]?.[0].where.visibility).toBe(ClubVisibility.PUBLIC);
  });

  it('returns only the authenticated user’s active memberships from My Clubs', async () => {
    mocks.membershipFindMany.mockResolvedValue([
      {
        clubId,
        role: ClubRole.MEMBER,
        joinedAt: new Date('2026-01-01T00:00:00.000Z'),
        club: { ...publicClub(clubId), conversation: undefined },
      },
    ]);

    const clubs = await listMyClubs(viewerId);

    expect(mocks.membershipFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: viewerId, status: ClubMemberStatus.ACTIVE, leftAt: null },
      })
    );
    expect(clubs).toHaveLength(1);
  });

  it('returns a public preview without exposing member or conversation data to a guest', async () => {
    const club = await getClubDetail(clubId);

    expect(club).toMatchObject({
      id: clubId,
      visibility: ClubVisibility.PUBLIC,
      isMember: false,
      conversationId: null,
    });
    expect(club).not.toHaveProperty('members');
    expect(mocks.clubFindUnique.mock.calls[0]?.[0].include.conversation).toBeDefined();
  });

  it.each([undefined, viewerId])(
    'does not reveal a private club through ordinary detail access (viewer %s)',
    async (viewer) => {
      mocks.clubFindUnique.mockResolvedValue({
        ...publicClub(clubId),
        visibility: ClubVisibility.PRIVATE,
        membershipPolicy: null,
      });

      await expect(getClubDetail(clubId, viewer)).rejects.toMatchObject({
        statusCode: 404,
        code: 'NOT_FOUND',
      });
    }
  );

  it('requires an active member before returning the member list', async () => {
    await expect(listClubMembers(clubId, viewerId)).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });

    expect(mocks.membershipFindMany).not.toHaveBeenCalled();
  });

  it('returns only minimal club information for a valid pending invitee', async () => {
    mocks.invitationFindFirst.mockResolvedValue({
      id: invitationId,
      expiresAt: new Date('2026-12-01T00:00:00.000Z'),
      club: { id: clubId, name: 'Private Reading Circle', description: 'A private group.' },
      inviter: { id: viewerId, username: 'owner', displayName: 'Club Owner' },
    });

    const preview = await getClubInvitationPreview(invitationId, 'invitee-id');

    expect(mocks.invitationFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: invitationId,
          inviteeId: 'invitee-id',
          status: 'PENDING',
          expiresAt: { gt: expect.any(Date) },
        }),
        select: {
          expiresAt: true,
          club: { select: { name: true, description: true } },
          inviter: { select: { id: true, username: true, displayName: true } },
        },
      })
    );
    expect(preview).toEqual({
      club: { name: 'Private Reading Circle', description: 'A private group.' },
      inviter: { id: viewerId, username: 'owner', displayName: 'Club Owner' },
      expiresAt: '2026-12-01T00:00:00.000Z',
    });
    expect(preview).not.toHaveProperty('conversationId');
    expect(preview).not.toHaveProperty('memberCount');
    expect(preview).not.toHaveProperty('members');
  });

  it('hides private-club information when the invitation is invalid, expired, or not pending', async () => {
    mocks.invitationFindFirst.mockResolvedValue(null);

    await expect(
      getClubInvitationPreview(invitationId, 'not-the-invitee')
    ).rejects.toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });

    expect(mocks.invitationFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          inviteeId: 'not-the-invitee',
          status: 'PENDING',
          expiresAt: { gt: expect.any(Date) },
        }),
      })
    );
  });

  it('does not expose private-club details from expired or completed invitations', async () => {
    mocks.invitationFindMany.mockResolvedValue([
      {
        id: 'expired',
        status: 'PENDING',
        expiresAt: new Date('2026-01-01T00:00:00.000Z'),
        createdAt: new Date('2025-12-01T00:00:00.000Z'),
        club: {
          id: clubId,
          name: 'Private club',
          description: 'Private description',
          coverPath: 'private-cover.webp',
          visibility: ClubVisibility.PRIVATE,
        },
        inviter: { id: viewerId, username: 'owner', displayName: 'Club Owner' },
      },
    ]);

    const invitations = await listMyInvitations('invitee-id');

    expect(invitations[0]).toMatchObject({
      status: 'EXPIRED',
      isExpired: true,
      club: null,
    });
  });
});
