import { Link } from 'react-router-dom';
import { relativeTime } from '../../lib/format';
import type { NotificationDTO } from '../../types/api';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';

interface NotificationItemProps {
  notification: NotificationDTO;
  onOpen?: (notification: NotificationDTO) => void;
  onMarkRead?: (notification: NotificationDTO) => void;
  markingRead?: boolean;
}

export function NotificationItem({
  notification,
  onOpen,
  onMarkRead,
  markingRead = false,
}: NotificationItemProps) {
  const isUnread = notification.readAt === null;
  const actorName = notification.actor?.displayName ?? 'Treehouse';

  return (
    <li
      className={`flex min-w-0 gap-3 rounded-lg border p-4 ${
        isUnread
          ? 'border-[var(--border-strong)] bg-[var(--surface-elevated)]'
          : 'border-[var(--border)] bg-[var(--background)]'
      }`}
    >
      <Avatar
        src={notification.actor?.avatarUrl}
        alt={actorName}
        size="sm"
        className="mt-0.5"
      />
      <div className="min-w-0 flex-1">
        <Link
          to={notification.link}
          onClick={(event) => {
            if (onOpen) {
              event.preventDefault();
              onOpen(notification);
            }
          }}
          className="block rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
        >
          <p className="break-words text-sm text-[var(--text-main)]">{notification.text}</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {relativeTime(notification.createdAt)}
          </p>
        </Link>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Badge variant={isUnread ? 'primary' : 'muted'}>
            {isUnread ? 'Unread' : 'Read'}
          </Badge>
          {isUnread && onMarkRead && (
            <button
              type="button"
              onClick={() => onMarkRead(notification)}
              disabled={markingRead}
              aria-label={`Mark as read: ${notification.text}`}
              className="min-h-8 rounded px-2 text-xs font-medium text-[var(--primary)] hover:bg-[var(--surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Mark as read
            </button>
          )}
        </div>
      </div>
    </li>
  );
}
