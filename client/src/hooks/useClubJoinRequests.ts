import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  approveJoinRequest,
  cancelJoinRequest,
  getClubJoinRequests,
  getMyJoinRequests,
  rejectJoinRequest,
} from '../api/clubJoinRequests';

export function useMyJoinRequests(enabled = true) {
  return useQuery({
    queryKey: ['club-join-requests', 'mine'],
    queryFn: getMyJoinRequests,
    enabled,
    staleTime: 30_000,
  });
}

export function useClubJoinRequests(clubId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['club-join-requests', 'club', clubId],
    queryFn: () => getClubJoinRequests(clubId!),
    enabled: Boolean(clubId) && enabled,
    staleTime: 30_000,
  });
}

export function useCancelJoinRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: cancelJoinRequest,
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ['club-join-requests'] });
      void qc.invalidateQueries({ queryKey: ['clubs'] });
    },
  });
}

export function useApproveJoinRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: approveJoinRequest,
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ['club-join-requests'] });
      void qc.invalidateQueries({ queryKey: ['clubs'] });
    },
  });
}

export function useRejectJoinRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: rejectJoinRequest,
    onSuccess() {
      void qc.invalidateQueries({ queryKey: ['club-join-requests'] });
    },
  });
}
