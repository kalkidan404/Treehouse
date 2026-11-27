import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { apiClient } from '../lib/axios';
import type {
  AcceptedFriendRequestDTO,
  ApiEnvelope,
  FriendshipRequestDTO,
  PaginatedResponse,
  PublicProfileDTO,
  SendFriendRequestDTO,
} from '../types/api';

export type FriendRequestDirection = 'incoming' | 'outgoing';

export interface ReaderSearchParams {
  q?: string;
  genre?: string;
  country?: string;
}

const READER_PAGE_SIZE = 24;

async function fetchReaders(
  params: ReaderSearchParams,
  cursor?: string
): Promise<PaginatedResponse<PublicProfileDTO>> {
  const searchParams: Record<string, string> = { limit: String(READER_PAGE_SIZE) };
  if (params.q) searchParams.q = params.q;
  if (params.genre) searchParams.genre = params.genre;
  if (params.country) searchParams.country = params.country;
  if (cursor) searchParams.cursor = cursor;

  const response = await apiClient.get<ApiEnvelope<PaginatedResponse<PublicProfileDTO>>>(
    '/users',
    { params: searchParams }
  );
  const page = response.data?.data;
  if (!page || !Array.isArray(page.items)) {
    throw new Error('Invalid readers response from API.');
  }
  return page;
}

export function useReaders(params: ReaderSearchParams, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['readers', params],
    queryFn: ({ pageParam }) => fetchReaders(params, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage?.nextCursor ?? undefined,
    enabled,
    staleTime: 60 * 1000,
  });
}

export function flattenReaders(
  data: ReturnType<typeof useReaders>['data']
): PublicProfileDTO[] {
  if (!data?.pages) return [];
  return data.pages.flatMap((page) => page?.items ?? []);
}

function invalidateFriendshipQueries(queryClient: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['profile'] }),
    queryClient.invalidateQueries({ queryKey: ['friend-requests'] }),
    queryClient.invalidateQueries({ queryKey: ['readers'] }),
  ]);
}

export function useFriendRequests(direction: FriendRequestDirection, enabled: boolean) {
  return useQuery({
    queryKey: ['friend-requests', direction, 'PENDING'],
    queryFn: async () => {
      const response = await apiClient.get<ApiEnvelope<FriendshipRequestDTO[]>>('/friends', {
        params: { direction, status: 'PENDING' },
      });
      return response.data.data;
    },
    enabled,
    staleTime: 30 * 1000,
  });
}

export function useSendFriendRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (recipientId: string) => {
      const response = await apiClient.post<ApiEnvelope<SendFriendRequestDTO>>('/friends', {
        recipientId,
      });
      return response.data.data;
    },
    onSuccess: () => invalidateFriendshipQueries(queryClient),
  });
}

export function useAcceptFriendRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (requestId: string) => {
      const response = await apiClient.post<ApiEnvelope<AcceptedFriendRequestDTO>>(
        `/friends/${requestId}/accept`
      );
      return response.data.data;
    },
    onSuccess: () => invalidateFriendshipQueries(queryClient),
  });
}

export function useRejectFriendRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (requestId: string) => {
      const response = await apiClient.post<ApiEnvelope<FriendshipRequestDTO>>(
        `/friends/${requestId}/reject`
      );
      return response.data.data;
    },
    onSuccess: () => invalidateFriendshipQueries(queryClient),
  });
}

export function useCancelFriendRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (requestId: string) => {
      const response = await apiClient.post<ApiEnvelope<FriendshipRequestDTO>>(
        `/friends/${requestId}/cancel`
      );
      return response.data.data;
    },
    onSuccess: () => invalidateFriendshipQueries(queryClient),
  });
}
