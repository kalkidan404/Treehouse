import { apiClient } from '../lib/axios';
import type {
  ApiEnvelope,
  ClubDetailDTO,
  ClubInvitationPreviewDTO,
  ClubMemberDTO,
  ClubSummaryDTO,
  PaginatedResponse,
} from '../types/api';

export interface ClubDiscoveryParams {
  q?: string;
  genre?: string;
  limit?: number;
}

export async function getDiscoverClubs(
  params: ClubDiscoveryParams,
  cursor?: string
): Promise<PaginatedResponse<ClubSummaryDTO>> {
  const searchParams: Record<string, string> = { limit: String(params.limit ?? 24) };
  if (params.q) searchParams.q = params.q;
  if (params.genre) searchParams.genre = params.genre;
  if (cursor) searchParams.cursor = cursor;

  const response = await apiClient.get<ApiEnvelope<PaginatedResponse<ClubSummaryDTO>>>(
    '/clubs/discover',
    { params: searchParams }
  );
  return response.data.data;
}

export async function getMyClubs(): Promise<ClubSummaryDTO[]> {
  const response = await apiClient.get<ApiEnvelope<ClubSummaryDTO[]>>('/clubs/mine');
  return response.data.data;
}

export async function getClubDetail(clubId: string): Promise<ClubDetailDTO> {
  const response = await apiClient.get<ApiEnvelope<ClubDetailDTO>>(`/clubs/${clubId}`);
  return response.data.data;
}

export async function getClubInvitationPreview(
  invitationId: string
): Promise<ClubInvitationPreviewDTO> {
  const response = await apiClient.get<ApiEnvelope<ClubInvitationPreviewDTO>>(
    `/club-invitations/${invitationId}/preview`
  );
  return response.data.data;
}

/** Join an OPEN public club directly. Returns the new membership. */
export async function joinClub(clubId: string): Promise<{ clubId: string; conversationId: string | null }> {
  const response = await apiClient.post<ApiEnvelope<{ clubId: string; conversationId: string | null }>>(
    `/clubs/${clubId}/join`
  );
  return response.data.data;
}

/** Submit a join request for an APPROVAL_REQUIRED public club. */
export async function createJoinRequest(clubId: string): Promise<{ requestId: string }> {
  const response = await apiClient.post<ApiEnvelope<{ requestId: string }>>(
    `/clubs/${clubId}/join-requests`
  );
  return response.data.data;
}

/** Update club settings (owner only). */
export async function updateClub(
  clubId: string,
  input: {
    name?: string;
    description?: string;
    visibility?: 'PUBLIC' | 'PRIVATE';
    membershipPolicy?: 'OPEN' | 'APPROVAL_REQUIRED' | null;
    genreIds?: number[];
  }
): Promise<ClubDetailDTO> {
  const response = await apiClient.patch<ApiEnvelope<ClubDetailDTO>>(`/clubs/${clubId}`, input);
  return response.data.data;
}

/** Create a new club. */
export async function createClub(input: {
  name: string;
  description: string;
  visibility: 'PUBLIC' | 'PRIVATE';
  membershipPolicy?: 'OPEN' | 'APPROVAL_REQUIRED' | null;
  genreIds?: number[];
}): Promise<ClubDetailDTO> {
  const response = await apiClient.post<ApiEnvelope<ClubDetailDTO>>('/clubs', input);
  return response.data.data;
}

/** List active members of a club (members only). */
export async function getClubMembers(clubId: string): Promise<ClubMemberDTO[]> {
  const response = await apiClient.get<ApiEnvelope<ClubMemberDTO[]>>(`/clubs/${clubId}/members`);
  return response.data.data;
}

/** Leave a club (active non-owner member). */
export async function leaveClub(clubId: string): Promise<void> {
  await apiClient.post(`/clubs/${clubId}/leave`);
}

/** Remove an active member from a club (owner only). */
export async function removeClubMember(clubId: string, userId: string): Promise<void> {
  await apiClient.delete(`/clubs/${clubId}/members/${userId}`);
}

/** Transfer club ownership to another active member (owner only). */
export async function transferClubOwnership(clubId: string, userId: string): Promise<void> {
  await apiClient.post(`/clubs/${clubId}/transfer-ownership`, { userId });
}

/** Upload or replace a club cover photo (owner only). */
export async function uploadClubCover(
  clubId: string,
  file: File
): Promise<{ coverUrl: string }> {
  const form = new FormData();
  form.append('file', file);
  const response = await apiClient.put<ApiEnvelope<{ coverUrl: string }>>(
    `/clubs/${clubId}/cover`,
    form,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  );
  return response.data.data;
}

/** Remove a club's cover photo (owner only). */
export async function removeClubCover(clubId: string): Promise<void> {
  await apiClient.delete(`/clubs/${clubId}/cover`);
}
