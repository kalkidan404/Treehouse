import { describe, expect, it, vi } from 'vitest';
import { NotificationType } from '@prisma/client';

vi.mock('../src/serializers/user.serializer.js', () => ({
  serializeAvatarUrl: () => null,
}));

import { serializeNotification } from '../src/serializers/notification.serializer.js';

const PRIVATE_CLUB_NAME = 'Secret Reading Circle';
const PRIVATE_CLUB_DESCRIPTION = 'Details only members may see.';
const PRIVATE_CLUB_ID = '00000000-0000-4000-8000-000000000001';
const INVITATION_ID = '00000000-0000-4000-8000-000000000002';
const JOIN_REQUEST_ID = '00000000-0000-4000-8000-000000000003';

const privateClubEvents = [
  {
    type: NotificationType.CLUB_INVITATION_RECEIVED,
    clubInvitationId: INVITATION_ID,
    clubId: PRIVATE_CLUB_ID,
    link: `/clubs/invitations/${INVITATION_ID}`,
  },
  {
    type: NotificationType.CLUB_INVITATION_ACCEPTED,
    clubInvitationId: INVITATION_ID,
    clubId: PRIVATE_CLUB_ID,
    link: `/clubs/${PRIVATE_CLUB_ID}`,
  },
  {
    type: NotificationType.CLUB_INVITATION_DECLINED,
    clubInvitationId: INVITATION_ID,
    clubId: PRIVATE_CLUB_ID,
    link: `/clubs/${PRIVATE_CLUB_ID}/settings`,
  },
  {
    type: NotificationType.CLUB_JOIN_REQUEST_RECEIVED,
    clubJoinRequestId: JOIN_REQUEST_ID,
    clubId: PRIVATE_CLUB_ID,
    link: `/clubs/${PRIVATE_CLUB_ID}/settings`,
  },
  {
    type: NotificationType.CLUB_JOIN_REQUEST_APPROVED,
    clubJoinRequestId: JOIN_REQUEST_ID,
    clubId: PRIVATE_CLUB_ID,
    link: `/clubs/${PRIVATE_CLUB_ID}`,
  },
  {
    type: NotificationType.CLUB_JOIN_REQUEST_REJECTED,
    clubJoinRequestId: JOIN_REQUEST_ID,
    clubId: PRIVATE_CLUB_ID,
    link: '/clubs',
  },
  {
    type: NotificationType.CLUB_JOIN_REQUEST_CANCELLED,
    clubJoinRequestId: JOIN_REQUEST_ID,
    clubId: PRIVATE_CLUB_ID,
    link: '/notifications',
  },
] as const;

describe('club notification serialization', () => {
  it.each(privateClubEvents)(
    'does not serialize private club details for $type',
    ({ type, clubId, clubInvitationId, clubJoinRequestId, link }) => {
      const notification = serializeNotification({
        id: '00000000-0000-4000-8000-000000000004',
        type,
        clubId,
        clubInvitationId,
        clubJoinRequestId,
        club: {
          id: clubId,
          name: PRIVATE_CLUB_NAME,
          description: PRIVATE_CLUB_DESCRIPTION,
          coverPath: 'private/covers/secret.webp',
        },
        actor: {
          id: '00000000-0000-4000-8000-000000000005',
          username: 'reader',
          displayName: 'Reader',
          avatarPath: null,
        },
        readAt: null,
        createdAt: new Date('2026-11-20T12:00:00.000Z'),
      });

      expect(notification.link).toBe(link);
      expect(notification.text).not.toContain(PRIVATE_CLUB_NAME);
      expect(notification.text).not.toContain(PRIVATE_CLUB_DESCRIPTION);
      expect(notification).not.toHaveProperty('clubId');
      expect(notification).not.toHaveProperty('clubInvitationId');
      expect(notification).not.toHaveProperty('clubJoinRequestId');
      expect(JSON.stringify(notification)).not.toContain(PRIVATE_CLUB_NAME);
      expect(JSON.stringify(notification)).not.toContain(PRIVATE_CLUB_DESCRIPTION);
      expect(JSON.stringify(notification)).not.toContain('private/covers/secret.webp');
    }
  );
});
