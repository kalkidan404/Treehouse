import { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useNotifications, useUnreadCount, useMarkNotificationRead } from '../../hooks/useNotifications';
import { getErrorMessage } from '../../lib/errors';
import { useToast } from '../ui/Toast';
import type { NotificationDTO } from '../../types/api';
import { Button } from '../ui/Button';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { LoadingState } from './LoadingState';
import { NotificationItem } from './NotificationItem';

interface NotificationBellProps {
  mobile?: boolean;
  onNavigate?: () => void;
}

function displayCount(count: number): string {
  return count > 99 ? '99+' : String(count);
}

export function NotificationBell({ mobile = false, onNavigate }: NotificationBellProps) {
  const navigate = useNavigate();
  const toast = useToast();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const unreadQuery = useUnreadCount();
  const markRead = useMarkNotificationRead();
  const notificationsQuery = useNotifications({ limit: 8, enabled: open && !mobile });
  const unreadCount = unreadQuery.data ?? 0;
  const notifications = notificationsQuery.data?.pages.flatMap((page) => page.items) ?? [];

  useEffect(() => {
    if (!open || mobile) return;

    function handleOutsideClick(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobile, open]);

  async function markAsRead(notification: NotificationDTO) {
    if (notification.readAt || markRead.isPending) return;
    try {
      await markRead.mutateAsync(notification.id);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  async function openNotification(notification: NotificationDTO) {
    if (notification.readAt) {
      navigate(notification.link);
      setOpen(false);
      return;
    }

    try {
      await markRead.mutateAsync(notification.id);
      navigate(notification.link);
      setOpen(false);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  const unreadLabel = unreadQuery.isPending
    ? 'Notifications, unread count loading'
    : unreadQuery.isError
      ? 'Notifications, unread count unavailable'
      : unreadCount > 0
        ? `Notifications, ${unreadCount} unread`
        : 'Notifications';
  const countAnnouncement = unreadQuery.isPending
    ? 'Unread notification count loading.'
    : unreadQuery.isError
      ? 'Unread notification count unavailable.'
      : `${unreadCount} unread notifications.`;

  if (mobile) {
    return (
      <Link
        to="/notifications"
        onClick={onNavigate}
        aria-label={unreadLabel}
        className="flex items-center justify-between gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-elevated)] hover:text-[var(--text-main)]"
      >
        <span className="flex items-center gap-2">
          <Bell size={15} aria-hidden="true" />
          Notifications
        </span>
        <span className="sr-only" aria-live="polite">{countAnnouncement}</span>
        {unreadCount > 0 && (
          <span className="rounded-full bg-[var(--primary)] px-2 py-0.5 text-xs font-semibold text-[var(--background)]">
            {displayCount(unreadCount)}
          </span>
        )}
      </Link>
    );
  }

  return (
    <div ref={rootRef} className="relative hidden sm:block">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-label={unreadLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative flex h-9 w-9 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-elevated)] hover:text-[var(--text-main)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
      >
        <Bell size={17} aria-hidden="true" />
        <span className="sr-only" aria-live="polite">{countAnnouncement}</span>
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 min-w-5 rounded-full bg-[var(--primary)] px-1 text-[10px] font-semibold leading-5 text-[var(--background)]"
          >
            {displayCount(unreadCount)}
          </span>
        )}
      </button>

      {open && (
        <section
          role="dialog"
          aria-label="Recent notifications"
          className="absolute right-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-xl"
        >
          {unreadQuery.isError && (
            <div role="alert" className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-2 text-xs text-[var(--error-text)]">
              <span>Unread count unavailable.</span>
              <button
                type="button"
                onClick={() => { void unreadQuery.refetch(); }}
                className="font-medium underline"
              >
                Retry
              </button>
            </div>
          )}
          <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
            <h2 className="font-serif text-base text-[var(--text-main)]">Notifications</h2>
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-[var(--primary)] hover:underline"
            >
              View all
            </Link>
          </header>

          {notificationsQuery.isPending ? (
            <LoadingState label="Loading notifications" />
          ) : notificationsQuery.isError ? (
            <ErrorState
              message="Couldn't load recent notifications."
              onRetry={() => { void notificationsQuery.refetch(); }}
            />
          ) : notifications.length === 0 ? (
            <EmptyState
              title="You're all caught up"
              description="New updates will appear here."
              className="py-8"
            />
          ) : (
            <ul className="max-h-[min(70vh,28rem)] space-y-2 overflow-y-auto p-3">
              {notifications.map((notification) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  onOpen={openNotification}
                  onMarkRead={markAsRead}
                  markingRead={
                    markRead.isPending && markRead.variables === notification.id
                  }
                />
              ))}
            </ul>
          )}

          {notificationsQuery.isFetchNextPageError && (
            <p role="alert" className="px-4 py-2 text-xs text-[var(--error-text)]">
              Couldn't load more notifications. Try again.
            </p>
          )}
          {notificationsQuery.hasNextPage && (
            <div className="border-t border-[var(--border)] p-3">
              <Button
                variant="ghost"
                size="sm"
                fullWidth
                loading={notificationsQuery.isFetchingNextPage}
                onClick={() => { void notificationsQuery.fetchNextPage(); }}
              >
                Load more
              </Button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
