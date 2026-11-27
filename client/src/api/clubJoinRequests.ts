import { apiClient } from '../lib/axios';
import type {
  ApiEnvelope,
  ClubJoinRequestDTO,
} from '../types/api';

/** List the authenticated user's outgoing join requests (all statuses). */
export async function getMyJoinRequests(): Promise<ClubJoinRequestDTO[]> {
  const response = await apiClient.get<ApiEnvelope<ClubJoinRequestDTO[]>>(
    '/club-join-requests'
  );
  return response.data.data;
}

/** Cancel a pending join request. */
export async function cancelJoinRequest(requestId: string): Promise<void> {
  await apiClient.post(`/club-join-requests/${requestId}/cancel`);
}

/** List pending join requests for a club the user owns. */
export async function getClubJoinRequests(
  clubId: string
): Promise<ClubJoinRequestDTO[]> {
  const response = await apiClient.get<ApiEnvelope<ClubJoinRequestDTO[]>>(
    `/clubs/${clubId}/join-requests`
  );
  return response.data.data;
}

/** Approve a pending join request. */
export async function approveJoinRequest(
  requestId: string
): Promise<{ clubId: string }> {
  const response = await apiClient.post<ApiEnvelope<{ clubId: string }>>(
    `/club-join-requests/${requestId}/approve`
  );
  return response.data.data;
}

/** Reject a pending join request. */
export async function rejectJoinRequest(requestId: string): Promise<void> {
  await apiClient.post(`/club-join-requests/${requestId}/reject`);
}
