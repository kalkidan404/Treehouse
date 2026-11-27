import { useEffect } from 'react';
import { useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import type { NotificationDTO, PaginatedResponse } from '../types/api';
import { notificationQueryKeys } from './useNotifications';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL as string | undefined;

type NotificationPages = InfiniteData<
  PaginatedResponse<NotificationDTO>,
  string | undefined
>;

function newestFirst(left: NotificationDTO, right: NotificationDTO): number {
  return right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id);
}

export function useNotificationsRealtime(): void {
  const { accessToken, user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!accessToken || !user?.id) return;

    let active = true;
    const userId = user.id;
    const socket = io(SOCKET_URL, {
      autoConnect: false,
      auth: { token: accessToken },
    });

    function refreshNotifications() {
      if (!active) return;
      void queryClient.invalidateQueries({
        queryKey: notificationQueryKeys.forUser(userId),
      });
    }

    function handleNotification(notification: NotificationDTO) {
      if (!active || notification.readAt !== null) return;

      queryClient.setQueriesData<NotificationPages>(
        { queryKey: notificationQueryKeys.lists(userId) },
        (current) => {
          if (!current || current.pages.length === 0) return current;
          if (current.pages.some((page) =>
            page.items.some((item) => item.id === notification.id)
          )) {
            return current;
          }

          return {
            ...current,
            pages: current.pages.map((page, index) =>
              index === 0
                ? { ...page, items: [...page.items, notification].sort(newestFirst) }
                : page
            ),
          };
        }
      );
      void queryClient.invalidateQueries({
        queryKey: notificationQueryKeys.unreadCount(userId),
      });
    }

    socket.on('connect', refreshNotifications);
    socket.on('notification:new', handleNotification);
    socket.connect();

    return () => {
      active = false;
      socket.off('connect', refreshNotifications);
      socket.off('notification:new', handleNotification);
      socket.disconnect();
    };
  }, [accessToken, queryClient, user?.id]);
}
