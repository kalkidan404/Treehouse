import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ClubMemberStatus,
  ClubRole,
  ClubVisibility,
  InvitationStatus,
  JoinRequestStatus,
  MembershipPolicy,
  NotificationType,
} from '@prisma/client';

const mocks = vi.hoisted(() => ({
  state: {
    club: null as Record<string, any> | null,
    ownerMembership: null as Record<string, any> | null,
    memberships: [] as Array<Record<string, any>>,
    conversationMembers: [] as Array<Record<string, any>>,
    genres: [] as number[],
    joinRequests: [] as Array<Record<string, any>>,
    invitations: [] as Array<Record<string, any>>,
    events: [] as string[],
    updateError: null as Error | null,
  },
  copy: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  createSignedUrl: vi.fn(),
  processImage: vi.fn(),
  notify: vi.fn(),
  lockRow: vi.fn(),
}));

vi.mock('../src/lib/prisma.js', () => ({ prisma: {} }));
vi.mock('../src/lib/tx.js', () => ({
  lockRow: mocks.lockRow,
  withTransaction: async (
    callback: (tx: Record<string, any>, context: Record<string, any>) => Promise<unknown>
  ) => {
    const snapshot = structuredClone({
      club: mocks.state.club,
      ownerMembership: mocks.state.ownerMembership,
      memberships: mocks.state.memberships,
      conversationMembers: mocks.state.conversationMembers,
      genres: mocks.state.genres,
      joinRequests: mocks.state.joinRequests,
      invitations: mocks.state.invitations,
    });
    const hooks: Array<() => void | Promise<void>> = [];
    const materializeClub = () => ({
      ...mocks.state.club,
      creator: { id: 'owner-id', username: 'owner', displayName: 'Owner' },
      genres: mocks.state.genres.map((genreId) => ({
        genreId,
        genre: { id: genreId, slug: `genre-${genreId}`, name: `Genre ${genreId}` },
      })),
      conversation: { id: 'conversation-id' },
      _count: { members: mocks.state.memberships.length },
    });
    const tx = {
      bookClub: {
        findUnique: async () => {
          mocks.state.events.push('club-read');
          return materializeClub();
        },
        update: async ({ data }: { data: Record<string, unknown> }) => {
          mocks.state.events.push('database-update');
          if (mocks.state.updateError) throw mocks.state.updateError;
          Object.assign(mocks.state.club!, data);
          return materializeClub();
        },
      },
      clubMember: {
        findFirst: async () => {
          mocks.state.events.push('owner-check');
          return mocks.state.ownerMembership;
        },
      },
      clubGenre: {
        deleteMany: async () => {
          mocks.state.genres = [];
        },
        createMany: async ({ data }: { data: Array<{ genreId: number }> }) => {
          mocks.state.genres = data.map(({ genreId }) => genreId);
        },
      },
      clubJoinRequest: {
        findMany: async () =>
          mocks.state.joinRequests.filter((request) => request.status === JoinRequestStatus.PENDING),
        update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const request = mocks.state.joinRequests.find((item) => item.id === where.id);
          if (!request) throw new Error('Join request not found.');
          Object.assign(request, data);
          return request;
        },
      },
    };

    try {
      const result = await callback(tx, { afterCommit: (hook: () => void | Promise<void>) => hooks.push(hook) });
      for (const hook of hooks) {
        try {
          await hook();
        } catch {
          mocks.state.events.push('after-commit-failure');
        }
      }
      return result;
    } catch (error) {
      Object.assign(mocks.state, snapshot);
      throw error;
    }
  },
}));
vi.mock('../src/lib/storage.js', () => ({
  storage: {
    copy: mocks.copy,
    upload: mocks.upload,
    remove: mocks.remove,
    createSignedUrl: mocks.createSignedUrl,
    getPublicUrl: (_bucket: string, objectPath: string) => `/uploads/${objectPath}`,
  },
}));
vi.mock('../src/config/env.js', () => ({
  env: { SUPABASE_PUBLIC_BUCKET: 'public', SUPABASE_PRIVATE_BUCKET: 'private' },
}));
vi.mock('../src/services/notification.service.js', () => ({ notify: mocks.notify }));
vi.mock('../src/lib/images.js', () => ({ processClubCoverImage: mocks.processImage }));
vi.mock('../src/realtime/rooms.js', () => ({
  joinUserToConversation: vi.fn(),
  revokeUserFromConversation: vi.fn(),
}));

import { removeClubCover, updateClub, uploadClubCover } from '../src/services/club.service.js';
import { buildNotificationTextAndLink } from '../src/serializers/notification.serializer.js';

const ownerId = '00000000-0000-4000-8000-000000000001';
const clubId = '00000000-0000-4000-8000-000000000002';
const requesterId = '00000000-0000-4000-8000-000000000003';
const requestId = '00000000-0000-4000-8000-000000000004';
const secondRequesterId = '00000000-0000-4000-8000-000000000005';
const secondRequestId = '00000000-0000-4000-8000-000000000006';

function seed(visibility = ClubVisibility.PUBLIC) {
  mocks.state.club = {
    id: clubId,
    name: 'Reading Circle',
    description: 'Readers together.',
    visibility,
    membershipPolicy: visibility === ClubVisibility.PRIVATE ? null : MembershipPolicy.APPROVAL_REQUIRED,
    coverPath: 'covers/club/current.webp',
  };
  mocks.state.ownerMembership = {
    clubId,
    userId: ownerId,
    status: ClubMemberStatus.ACTIVE,
    leftAt: null,
    role: ClubRole.OWNER,
  };
  mocks.state.memberships = [
    { userId: ownerId, status: ClubMemberStatus.ACTIVE, leftAt: null, role: ClubRole.OWNER },
    { userId: requesterId, status: ClubMemberStatus.ACTIVE, leftAt: null, role: ClubRole.MEMBER },
  ];
  mocks.state.conversationMembers = [
    { userId: ownerId, leftAt: null },
    { userId: requesterId, leftAt: null },
  ];
  mocks.state.genres = [1];
  mocks.state.joinRequests = [];
  mocks.state.invitations = [
    { id: 'valid-invitation', status: InvitationStatus.PENDING, expiresAt: new Date('2026-12-01T00:00:00Z') },
    { id: 'expired-invitation', status: InvitationStatus.PENDING, expiresAt: new Date('2026-01-01T00:00:00Z') },
  ];
  mocks.state.events = [];
  mocks.state.updateError = null;
}

describe('updateClub', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seed();
    mocks.copy.mockImplementation(async () => {
      mocks.state.events.push('storage-copy');
    });
    mocks.upload.mockImplementation(async () => {
      mocks.state.events.push('storage-upload');
      return 'uploaded';
    });
    mocks.remove.mockImplementation(async (bucket: string, path: string) => {
      mocks.state.events.push(`remove:${bucket}:${path}`);
    });
    mocks.createSignedUrl.mockResolvedValue('/private-cover');
    mocks.processImage.mockImplementation(async (buffer: Buffer) => buffer);
    mocks.notify.mockResolvedValue(undefined);
    mocks.lockRow.mockImplementation(async () => {
      mocks.state.events.push('club-lock');
    });
  });

  it('locks the club before rechecking owner authorization in the transaction', async () => {
    mocks.state.ownerMembership!.role = ClubRole.MEMBER;

    await expect(updateClub(ownerId, clubId, { name: 'New name' })).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });

    expect(mocks.state.events.indexOf('club-lock')).toBeLessThan(
      mocks.state.events.indexOf('owner-check')
    );
    expect(mocks.state.events).not.toContain('database-update');
  });

  it('updates club details and interests transactionally', async () => {
    const result = await updateClub(ownerId, clubId, {
      name: '  New Reading Circle  ',
      description: '  Updated description. ',
      genreIds: [2, 3],
    });

    expect(mocks.state.club).toMatchObject({
      name: 'New Reading Circle',
      description: 'Updated description.',
    });
    expect(mocks.state.genres).toEqual([2, 3]);
    expect(result.interests.map((interest) => interest.id)).toEqual([2, 3]);
  });

  it('cancels public-club join requests, notifies requesters, and preserves members and invitations on privatization', async () => {
    mocks.state.joinRequests = [
      { id: requestId, requesterId, status: JoinRequestStatus.PENDING },
      { id: secondRequestId, requesterId: secondRequesterId, status: JoinRequestStatus.PENDING },
      { id: '00000000-0000-4000-8000-000000000007', requesterId: secondRequesterId, status: JoinRequestStatus.APPROVED },
    ];
    const membershipsBefore = structuredClone(mocks.state.memberships);
    const conversationMembersBefore = structuredClone(mocks.state.conversationMembers);
    const invitationsBefore = structuredClone(mocks.state.invitations);

    const result = await updateClub(ownerId, clubId, { visibility: ClubVisibility.PRIVATE });

    expect(result.visibility).toBe(ClubVisibility.PRIVATE);
    expect(result.membershipPolicy).toBeNull();
    expect(mocks.state.joinRequests.slice(0, 2).every(
      (request) => request.status === JoinRequestStatus.CANCELLED
    )).toBe(true);
    expect(mocks.notify).toHaveBeenCalledTimes(2);
    expect(mocks.notify).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        recipientId: requesterId,
        type: NotificationType.CLUB_JOIN_REQUEST_CANCELLED,
        clubJoinRequestId: requestId,
      })
    );
    expect(mocks.notify).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        recipientId: secondRequesterId,
        type: NotificationType.CLUB_JOIN_REQUEST_CANCELLED,
        clubJoinRequestId: secondRequestId,
      })
    );
    expect(
      buildNotificationTextAndLink({
        type: NotificationType.CLUB_JOIN_REQUEST_CANCELLED,
        clubId,
        actor: { displayName: 'Owner' },
      })
    ).toEqual({
      text: 'Your club join request was cancelled because club access changed.',
      link: '/notifications',
    });
    expect(mocks.state.memberships).toEqual(membershipsBefore);
    expect(mocks.state.conversationMembers).toEqual(conversationMembersBefore);
    expect(mocks.state.invitations).toEqual(invitationsBefore);
  });

  it('does not emit cancellation notifications when privatization fails', async () => {
    mocks.state.joinRequests = [
      { id: requestId, requesterId, status: JoinRequestStatus.PENDING },
    ];
    mocks.notify.mockImplementation(async (_tx, context, input) => {
      context.afterCommit(() => {
        mocks.state.events.push(`notification:${input.type}:${input.recipientId}`);
      });
    });
    mocks.state.updateError = new Error('Database update failed.');

    await expect(updateClub(ownerId, clubId, { visibility: ClubVisibility.PRIVATE })).rejects.toThrow(
      'Database update failed.'
    );

    expect(mocks.notify).toHaveBeenCalledTimes(1);
    expect(mocks.state.club?.visibility).toBe(ClubVisibility.PUBLIC);
    expect(mocks.state.joinRequests[0]?.status).toBe(JoinRequestStatus.PENDING);
    expect(mocks.state.events.some((event) => event.startsWith('notification:'))).toBe(false);
  });

  it('publishes a private club with the default policy, preserving its pending invitation until explicit acceptance', async () => {
    seed(ClubVisibility.PRIVATE);
    const invitationsBefore = structuredClone(mocks.state.invitations);

    const result = await updateClub(ownerId, clubId, { visibility: ClubVisibility.PUBLIC });

    expect(result.visibility).toBe(ClubVisibility.PUBLIC);
    expect(result.membershipPolicy).toBe(MembershipPolicy.APPROVAL_REQUIRED);
    expect(mocks.state.invitations).toEqual(invitationsBefore);
    expect(mocks.state.memberships).toHaveLength(2);
    expect(mocks.state.conversationMembers).toHaveLength(2);
    expect(mocks.copy).toHaveBeenCalledWith(
      'private',
      'covers/club/current.webp',
      'public',
      expect.stringMatching(new RegExp(`^covers/${clubId}/[0-9a-f-]+\\.webp$`))
    );
    expect(mocks.remove).toHaveBeenCalledWith('private', 'covers/club/current.webp');
  });

  it('changes the policy for future joins without cancelling existing pending requests', async () => {
    mocks.state.joinRequests = [{ id: requestId, requesterId, status: JoinRequestStatus.PENDING }];

    const result = await updateClub(ownerId, clubId, { membershipPolicy: MembershipPolicy.OPEN });

    expect(result.membershipPolicy).toBe(MembershipPolicy.OPEN);
    expect(mocks.state.joinRequests[0]?.status).toBe(JoinRequestStatus.PENDING);
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it('rejects OPEN policy for a private club without changing it', async () => {
    seed(ClubVisibility.PRIVATE);

    await expect(
      updateClub(ownerId, clubId, { membershipPolicy: MembershipPolicy.OPEN })
    ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_MEMBERSHIP_POLICY' });

    expect(mocks.state.club?.visibility).toBe(ClubVisibility.PRIVATE);
    expect(mocks.state.club?.membershipPolicy).toBeNull();
    expect(mocks.state.events).not.toContain('database-update');
  });

  it('copies a cover before commit and removes the old cover only after the update succeeds', async () => {
    await updateClub(ownerId, clubId, { visibility: ClubVisibility.PRIVATE });

    expect(mocks.copy).toHaveBeenCalledWith(
      'public',
      'covers/club/current.webp',
      'private',
      expect.stringMatching(new RegExp(`^covers/${clubId}/[0-9a-f-]+\\.webp$`))
    );
    expect(mocks.state.events.indexOf('database-update')).toBeLessThan(
      mocks.state.events.findIndex((event) => event.startsWith('remove:'))
    );
    expect(mocks.remove).toHaveBeenCalledWith('public', 'covers/club/current.webp');
    expect(mocks.state.club?.coverPath).not.toBe('covers/club/current.webp');
  });

  it('cleans the staged cover and retains the old database path when the database update fails', async () => {
    mocks.state.updateError = new Error('Database update failed.');

    await expect(updateClub(ownerId, clubId, { visibility: ClubVisibility.PRIVATE })).rejects.toThrow(
      'Database update failed.'
    );

    expect(mocks.state.club?.visibility).toBe(ClubVisibility.PUBLIC);
    expect(mocks.state.club?.coverPath).toBe('covers/club/current.webp');
    expect(mocks.remove).toHaveBeenCalledWith('private', expect.stringMatching(/\.webp$/));
    expect(mocks.remove).not.toHaveBeenCalledWith('public', 'covers/club/current.webp');
  });

  it('surfaces staged-cover cleanup failure without changing the existing database path', async () => {
    mocks.state.updateError = new Error('Database update failed.');
    mocks.remove.mockRejectedValue(new Error('Staged-cover cleanup failed.'));

    await expect(
      updateClub(ownerId, clubId, { visibility: ClubVisibility.PRIVATE })
    ).rejects.toBeInstanceOf(AggregateError);

    expect(mocks.state.club?.visibility).toBe(ClubVisibility.PUBLIC);
    expect(mocks.state.club?.coverPath).toBe('covers/club/current.webp');
  });

  it('cleans a partial cover copy and leaves club state unchanged when storage fails', async () => {
    mocks.copy.mockRejectedValue(new Error('Storage copy failed.'));

    await expect(updateClub(ownerId, clubId, { visibility: ClubVisibility.PRIVATE })).rejects.toThrow(
      'Storage copy failed.'
    );

    expect(mocks.state.club?.visibility).toBe(ClubVisibility.PUBLIC);
    expect(mocks.state.club?.coverPath).toBe('covers/club/current.webp');
    expect(mocks.remove).toHaveBeenCalledWith('private', expect.stringMatching(/\.webp$/));
    expect(mocks.state.events).not.toContain('database-update');
  });

  it('uploads replacement covers before the database update and removes the old cover after commit', async () => {
    const result = await uploadClubCover(ownerId, clubId, Buffer.from('new cover'));

    expect(result).toMatch(/^\/uploads\/covers\//);
    expect(mocks.upload).toHaveBeenCalledWith(
      'public',
      expect.stringMatching(new RegExp(`^covers/${clubId}/[0-9a-f-]+\\.webp$`)),
      Buffer.from('new cover'),
      'image/webp'
    );
    expect(mocks.state.events.indexOf('database-update')).toBeLessThan(
      mocks.state.events.findIndex((event) => event.startsWith('remove:'))
    );
    expect(mocks.remove).toHaveBeenCalledWith('public', 'covers/club/current.webp');
  });

  it('cleans an uploaded replacement and preserves the old cover when its database update fails', async () => {
    mocks.state.updateError = new Error('Database update failed.');

    await expect(uploadClubCover(ownerId, clubId, Buffer.from('new cover'))).rejects.toThrow(
      'Database update failed.'
    );

    expect(mocks.state.club?.coverPath).toBe('covers/club/current.webp');
    expect(mocks.remove).toHaveBeenCalledWith('public', expect.stringMatching(/\.webp$/));
    expect(mocks.remove).not.toHaveBeenCalledWith('public', 'covers/club/current.webp');
  });

  it('cleans a partial upload when storage fails', async () => {
    mocks.upload.mockRejectedValue(new Error('Storage upload failed.'));

    await expect(uploadClubCover(ownerId, clubId, Buffer.from('new cover'))).rejects.toThrow(
      'Storage upload failed.'
    );

    expect(mocks.state.club?.coverPath).toBe('covers/club/current.webp');
    expect(mocks.remove).toHaveBeenCalledWith('public', expect.stringMatching(/\.webp$/));
    expect(mocks.state.events).not.toContain('database-update');
  });

  it('clears the cover reference before deleting the old file and retains it on database failure', async () => {
    await removeClubCover(ownerId, clubId);

    expect(mocks.state.club?.coverPath).toBeNull();
    expect(mocks.state.events.indexOf('database-update')).toBeLessThan(
      mocks.state.events.findIndex((event) => event.startsWith('remove:'))
    );
    expect(mocks.remove).toHaveBeenCalledWith('public', 'covers/club/current.webp');

    seed();
    mocks.remove.mockClear();
    mocks.state.updateError = new Error('Database update failed.');
    await expect(removeClubCover(ownerId, clubId)).rejects.toThrow('Database update failed.');
    expect(mocks.state.club?.coverPath).toBe('covers/club/current.webp');
    expect(mocks.remove).not.toHaveBeenCalledWith('public', 'covers/club/current.webp');
  });

  it('returns an unchanged club for a no-op patch', async () => {
    const result = await updateClub(ownerId, clubId, { name: 'Reading Circle', genreIds: [1] });

    expect(result.name).toBe('Reading Circle');
    expect(mocks.state.events).not.toContain('database-update');
  });
});
