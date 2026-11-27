import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  acceptInvitation,
  cancelInvitation,
  declineInvitation,
  getClubPendingInvitations,
  getMyInvitations,
  inviteToClub,
} from '../api/clubInvitations';

export function useMyInvitations(enabled = true) {
  return useQuery({
    queryKey: ['club-invitations', 'mine'],
    queryFn: getMyInvitations,
    enabled,
    staleTime: 30_000,
  });
}

export function useAcceptInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: acceptInvitation,
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ['club-invitations'] });
      void qc.invalidateQueries({ queryKey: ['clubs'] });
    },
  });
}

export function useDeclineInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: declineInvitation,
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ['club-invitations'] });
    },
  });
}

export function useClubPendingInvitations(clubId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['club-invitations', 'club', clubId],
    queryFn: () => getClubPendingInvitations(clubId!),
    enabled: Boolean(clubId) && enabled,
    staleTime: 30_000,
  });
}

export function useInviteToClub() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ clubId, userId }: { clubId: string; userId: string }) =>
      inviteToClub(clubId, userId),
    onSuccess(_data, { clubId }) {
      void qc.invalidateQueries({ queryKey: ['club-invitations', 'club', clubId] });
    },
  });
}

export function useCancelInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: cancelInvitation,
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ['club-invitations'] });
    },
  });
}
