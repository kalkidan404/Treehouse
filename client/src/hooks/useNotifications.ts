import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import {
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationListParams,
} from '../api/notifications';

const DEFAULT_PAGE_SIZE = 24;

export const notificationQueryKeys = {
  all: ['notifications'] as const,
  forUser: (userId: string | null) => [...notificationQueryKeys.all, userId] as const,
  lists: (userId: string | null) =>
    [...notificationQueryKeys.forUser(userId), 'list'] as const,
  list: (userId: string | null, params: { unreadOnly: boolean; limit: number }) =>
    [...notificationQueryKeys.lists(userId), params] as const,
  unreadCount: (userId: string | null) =>
    [...notificationQueryKeys.forUser(userId), 'unread-count'] as const,
};

export interface UseNotificationsOptions {
  unreadOnly?: boolean;
  limit?: number;
  enabled?: boolean;
}

export function useNotifications({
  unreadOnly = false,
  limit = DEFAULT_PAGE_SIZE,
  enabled = true,
}: UseNotificationsOptions = {}) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useInfiniteQuery({
    queryKey: notificationQueryKeys.list(userId, { unreadOnly, limit }),
    queryFn: ({ pageParam }) => {
      const params: NotificationListParams = { limit };
      if (unreadOnly) params.unreadOnly = true;
      if (pageParam) params.cursor = pageParam;
      return getNotifications(params);
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage?.nextCursor ?? undefined,
    enabled: enabled && Boolean(userId),
    staleTime: 30_000,
  });
}

export function useUnreadCount() {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useQuery({
    queryKey: notificationQueryKeys.unreadCount(userId),
    queryFn: getUnreadNotificationCount,
    enabled: Boolean(userId),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

function invalidateNotificationQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  userId: string | null
) {
  return queryClient.invalidateQueries({
    queryKey: notificationQueryKeys.forUser(userId),
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => invalidateNotificationQueries(queryClient, user?.id ?? null),
  });
}

export function useMarkAllRead() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => invalidateNotificationQueries(queryClient, user?.id ?? null),
  });
}
