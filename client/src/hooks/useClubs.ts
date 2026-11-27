import { useMutation, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getClubDetail,
  getClubInvitationPreview,
  getClubMembers,
  getDiscoverClubs,
  getMyClubs,
  joinClub,
  createJoinRequest,
  leaveClub,
  removeClubMember,
  removeClubCover,
  transferClubOwnership,
  updateClub,
  uploadClubCover,
  createClub,
  type ClubDiscoveryParams,
} from '../api/clubs';

const CLUB_PAGE_SIZE = 24;

export function useDiscoverClubs(params: ClubDiscoveryParams, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['clubs', 'discover', params],
    queryFn: ({ pageParam }) => getDiscoverClubs({ ...params, limit: CLUB_PAGE_SIZE }, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage?.nextCursor ?? undefined,
    enabled,
    staleTime: 60 * 1000,
  });
}

export function useMyClubs(enabled: boolean) {
  return useQuery({
    queryKey: ['clubs', 'mine'],
    queryFn: getMyClubs,
    enabled,
    staleTime: 60 * 1000,
  });
}

export function useClubDetail(clubId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['clubs', 'detail', clubId],
    queryFn: () => getClubDetail(clubId!),
    enabled: Boolean(clubId) && enabled,
    staleTime: 60 * 1000,
  });
}

export function useClubInvitationPreview(invitationId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['clubs', 'invitation-preview', invitationId],
    queryFn: () => getClubInvitationPreview(invitationId!),
    enabled: Boolean(invitationId) && enabled,
    staleTime: 0,
    retry: false,
  });
}

export function useJoinClub() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: joinClub,
    onSuccess(_data, clubId) {
      void qc.invalidateQueries({ queryKey: ['clubs', 'detail', clubId] });
      void qc.invalidateQueries({ queryKey: ['clubs', 'mine'] });
    },
  });
}

export function useCreateJoinRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createJoinRequest,
    onSuccess(_data, clubId) {
      void qc.invalidateQueries({ queryKey: ['clubs', 'detail', clubId] });
      void qc.invalidateQueries({ queryKey: ['club-join-requests'] });
    },
  });
}

export function useUpdateClub() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ clubId, ...input }: Parameters<typeof updateClub>[1] & { clubId: string }) =>
      updateClub(clubId, input),
    onSuccess(_data, { clubId }) {
      void qc.invalidateQueries({ queryKey: ['clubs', 'detail', clubId] });
      void qc.invalidateQueries({ queryKey: ['clubs', 'mine'] });
    },
  });
}

export function useCreateClub() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createClub,
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ['clubs'] });
    },
  });
}

export function useClubMembers(clubId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['clubs', 'members', clubId],
    queryFn: () => getClubMembers(clubId!),
    enabled: Boolean(clubId) && enabled,
    staleTime: 30_000,
  });
}

export function useLeaveClub() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: leaveClub,
    onSuccess(_data, clubId) {
      void qc.invalidateQueries({ queryKey: ['clubs', 'detail', clubId] });
      void qc.invalidateQueries({ queryKey: ['clubs', 'mine'] });
      void qc.invalidateQueries({ queryKey: ['clubs', 'members', clubId] });
    },
  });
}

export function useRemoveClubMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ clubId, userId }: { clubId: string; userId: string }) =>
      removeClubMember(clubId, userId),
    onSuccess(_data, { clubId }) {
      void qc.invalidateQueries({ queryKey: ['clubs', 'members', clubId] });
      void qc.invalidateQueries({ queryKey: ['clubs', 'detail', clubId] });
    },
  });
}

export function useTransferClubOwnership() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ clubId, userId }: { clubId: string; userId: string }) =>
      transferClubOwnership(clubId, userId),
    onSuccess(_data, { clubId }) {
      void qc.invalidateQueries({ queryKey: ['clubs', 'members', clubId] });
      void qc.invalidateQueries({ queryKey: ['clubs', 'detail', clubId] });
      void qc.invalidateQueries({ queryKey: ['clubs', 'mine'] });
    },
  });
}

export function useUploadClubCover() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ clubId, file }: { clubId: string; file: File }) =>
      uploadClubCover(clubId, file),
    onSuccess(_data, { clubId }) {
      void qc.invalidateQueries({ queryKey: ['clubs', 'detail', clubId] });
      void qc.invalidateQueries({ queryKey: ['clubs', 'mine'] });
      void qc.invalidateQueries({ queryKey: ['clubs', 'discover'] });
    },
  });
}

export function useRemoveClubCover() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: removeClubCover,
    onSuccess(_data, clubId) {
      void qc.invalidateQueries({ queryKey: ['clubs', 'detail', clubId] });
      void qc.invalidateQueries({ queryKey: ['clubs', 'mine'] });
      void qc.invalidateQueries({ queryKey: ['clubs', 'discover'] });
    },
  });
}
