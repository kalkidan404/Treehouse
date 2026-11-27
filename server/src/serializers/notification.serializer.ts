import { NotificationType } from '@prisma/client';
import { serializeAvatarUrl } from './user.serializer.js';

export interface NotificationDTO {
  id: string;
  type: NotificationType;
  actor: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  } | null;
  link: string;
  text: string;
  readAt: string | null;
  createdAt: string;
}

export function buildNotificationTextAndLink(notif: any): { text: string; link: string } {
  const actorName = notif.actor?.displayName || 'Someone';

  switch (notif.type) {
    case NotificationType.BOOK_REQUEST_RECEIVED:
      return { text: `${actorName} requested one of your books.`, link: '/requests?direction=incoming' };
    case NotificationType.BOOK_REQUEST_ACCEPTED:
      return { text: `${actorName} accepted your book request!`, link: notif.conversationId ? `/messages/${notif.conversationId}` : '/requests?direction=outgoing' };
    case NotificationType.BOOK_REQUEST_REJECTED:
      return { text: `${actorName} was unable to share the requested book.`, link: '/requests?direction=outgoing' };
    case NotificationType.BOOK_REQUEST_CANCELLED:
      return { text: `${actorName} cancelled their book request.`, link: '/requests?direction=incoming' };
    case NotificationType.FRIEND_REQUEST_RECEIVED:
      return { text: `${actorName} sent you a friend request.`, link: '/community?tab=requests' };
    case NotificationType.FRIEND_REQUEST_ACCEPTED:
      return { text: `${actorName} accepted your friend request.`, link: notif.actor ? `/u/${notif.actor.username}` : '/community?tab=friends' };
    case NotificationType.FRIEND_REQUEST_REJECTED:
      return { text: `${actorName} declined your friend request.`, link: '/community' };
    case NotificationType.CLUB_INVITATION_RECEIVED:
      return {
        text: `${actorName} invited you to join a book club.`,
        link: notif.clubInvitationId ? `/clubs/invitations/${notif.clubInvitationId}` : '/clubs',
      };
    case NotificationType.CLUB_INVITATION_ACCEPTED:
      return { text: `${actorName} accepted your invitation to join the club.`, link: notif.clubId ? `/clubs/${notif.clubId}` : '/clubs' };
    case NotificationType.CLUB_INVITATION_DECLINED:
      return { text: `${actorName} declined the club invitation.`, link: notif.clubId ? `/clubs/${notif.clubId}/settings` : '/clubs' };
    case NotificationType.CLUB_JOIN_REQUEST_RECEIVED:
      return { text: `${actorName} requested to join your club.`, link: notif.clubId ? `/clubs/${notif.clubId}/settings` : '/clubs' };
    case NotificationType.CLUB_JOIN_REQUEST_APPROVED:
      return { text: `Your request to join the club was approved!`, link: notif.clubId ? `/clubs/${notif.clubId}` : '/clubs' };
    case NotificationType.CLUB_JOIN_REQUEST_REJECTED:
      return { text: `Your request to join the club was not approved.`, link: '/clubs' };
    case NotificationType.CLUB_JOIN_REQUEST_CANCELLED:
      return { text: 'Your club join request was cancelled because club access changed.', link: '/notifications' };
    case NotificationType.MESSAGE:
      return { text: `New message from ${actorName}.`, link: notif.conversationId ? `/messages/${notif.conversationId}` : '/messages' };
    default:
      return { text: 'You have a new update.', link: '/notifications' };
  }
}

export function serializeNotification(notif: any): NotificationDTO {
  const { text, link } = buildNotificationTextAndLink(notif);

  return {
    id: notif.id,
    type: notif.type,
    actor: notif.actor
      ? {
          id: notif.actor.id,
          username: notif.actor.username,
          displayName: notif.actor.displayName,
          avatarUrl: serializeAvatarUrl(notif.actor.avatarPath),
        }
      : null,
    link,
    text,
    readAt: notif.readAt ? notif.readAt.toISOString() : null,
    createdAt: notif.createdAt.toISOString(),
  };
}
