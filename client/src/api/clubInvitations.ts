import { apiClient } from '../lib/axios';
import type {
  ApiEnvelope,
  ClubInvitationDTO,
} from '../types/api';

/** List the authenticated user's incoming invitations (all statuses). */
export async function getMyInvitations(): Promise<ClubInvitationDTO[]> {
  const response = await apiClient.get<ApiEnvelope<ClubInvitationDTO[]>>(
    '/club-invitations'
  );
  return response.data.data;
}

/** Accept an invitation by ID. Returns the club/membership result. */
export async function acceptInvitation(
  invitationId: string
): Promise<{ clubId: string }> {
  const response = await apiClient.post<ApiEnvelope<{ clubId: string }>>(
    `/club-invitations/${invitationId}/accept`
  );
  return response.data.data;
}

/** Decline an invitation by ID. */
export async function declineInvitation(invitationId: string): Promise<void> {
  await apiClient.post(`/club-invitations/${invitationId}/decline`);
}

/** Cancel an invitation the user sent (owner-side). */
export async function cancelInvitation(invitationId: string): Promise<void> {
  await apiClient.post(`/club-invitations/${invitationId}/cancel`);
}

/** List pending invitations for a club the user owns. */
export async function getClubPendingInvitations(
  clubId: string
): Promise<ClubInvitationDTO[]> {
  const response = await apiClient.get<ApiEnvelope<ClubInvitationDTO[]>>(
    `/clubs/${clubId}/invitations`
  );
  return response.data.data;
}

/** Invite a user to a club (owner only). */
export async function inviteToClub(
  clubId: string,
  userId: string
): Promise<ClubInvitationDTO> {
  const response = await apiClient.post<ApiEnvelope<ClubInvitationDTO>>(
    `/clubs/${clubId}/invitations`,
    { userId }
  );
  return response.data.data;
}
