import { useNavigate } from 'react-router-dom';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadMoreButton } from '../../components/common/LoadMoreButton';
import { LoadingState } from '../../components/common/LoadingState';
import { NotificationItem } from '../../components/common/NotificationItem';
import { Button } from '../../components/ui/Button';
import { useMarkAllRead, useMarkNotificationRead, useNotifications, useUnreadCount } from '../../hooks/useNotifications';
import { getErrorMessage } from '../../lib/errors';
import { useToast } from '../../components/ui/Toast';
import type { NotificationDTO } from '../../types/api';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const notificationsQuery = useNotifications();
  const unreadCountQuery = useUnreadCount();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllRead();
  const notifications = notificationsQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const unreadCount = unreadCountQuery.data ?? 0;

  async function markAsRead(notification: NotificationDTO) {
    if (notification.readAt || markRead.isPending) return;
    try {
      await markRead.mutateAsync(notification.id);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  async function openNotification(notification: NotificationDTO) {
    if (!notification.readAt) {
      try {
        await markRead.mutateAsync(notification.id);
      } catch (error) {
        toast.error(getErrorMessage(error));
        return;
      }
    }
    navigate(notification.link);
  }

  async function markAllNotificationsRead() {
    if ((unreadCountQuery.isSuccess && unreadCount === 0) || markAllRead.isPending) return;
    try {
      await markAllRead.mutateAsync();
      toast.success('All notifications marked as read.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  function retryNextPage() {
    return notificationsQuery.fetchNextPage();
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <header className="mb-7 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-serif text-3xl text-[var(--text-main)]">Notifications</h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Updates about your books, readers, clubs, and conversations.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          loading={markAllRead.isPending}
          disabled={
            unreadCountQuery.isPending ||
            (unreadCountQuery.isSuccess && unreadCount === 0)
          }
          onClick={() => { void markAllNotificationsRead(); }}
        >
          Mark all read
        </Button>
      </header>

      {unreadCountQuery.isError && (
        <div
          role="alert"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--error-text)] px-4 py-3 text-sm text-[var(--error-text)]"
        >
          <span>Couldn't load the unread count.</span>
          <button
            type="button"
            onClick={() => { void unreadCountQuery.refetch(); }}
            className="rounded px-2 py-1 font-medium underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
          >
            Retry unread count
          </button>
        </div>
      )}

      {notificationsQuery.isPending ? (
        <LoadingState label="Loading notifications" />
      ) : notificationsQuery.isError ? (
        <ErrorState
          message="Couldn't load your notifications."
          onRetry={() => { void notificationsQuery.refetch(); }}
        />
      ) : notifications.length === 0 ? (
        <EmptyState
          title="You're all caught up"
          description="When something needs your attention, you'll find it here."
          className="rounded-xl border border-[var(--border)] bg-[var(--surface)]"
        />
      ) : (
        <>
          <ul aria-label="Your notifications" className="space-y-3">
            {notifications.map((notification) => (
              <NotificationItem
                key={notification.id}
                notification={notification}
                onOpen={openNotification}
                onMarkRead={markAsRead}
                markingRead={markRead.isPending && markRead.variables === notification.id}
              />
            ))}
          </ul>

          {notificationsQuery.isFetchNextPageError && (
            <ErrorState
              message="Couldn't load more notifications."
              onRetry={() => { void retryNextPage(); }}
              className="py-8"
            />
          )}
          <LoadMoreButton
            onLoadMore={() => { void retryNextPage(); }}
            isLoading={notificationsQuery.isFetchingNextPage}
            hasMore={Boolean(notificationsQuery.hasNextPage) && !notificationsQuery.isFetchNextPageError}
            label="Load more notifications"
          />
        </>
      )}
    </div>
  );
}
