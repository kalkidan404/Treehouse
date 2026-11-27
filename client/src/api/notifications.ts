import { apiClient } from '../lib/axios';
import type { ApiEnvelope, NotificationDTO, PaginatedResponse } from '../types/api';

export interface NotificationListParams {
  unreadOnly?: boolean;
  limit?: number;
  cursor?: string;
}

export async function getNotifications(
  params: NotificationListParams
): Promise<PaginatedResponse<NotificationDTO>> {
  const response = await apiClient.get<ApiEnvelope<PaginatedResponse<NotificationDTO>>>(
    '/notifications',
    { params }
  );
  return response.data.data;
}

export async function getUnreadNotificationCount(): Promise<number> {
  const response = await apiClient.get<ApiEnvelope<{ count: number }>>(
    '/notifications/unread-count'
  );
  return response.data.data.count;
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await apiClient.post<ApiEnvelope<null>>(`/notifications/${notificationId}/read`);
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiClient.post<ApiEnvelope<null>>('/notifications/read-all');
}
