import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { apiClient } from '../lib/axios';
import type {
  ApiEnvelope,
  BookRequestDTO,
  PaginatedResponse,
  RequestStatusDTO,
} from '../types/api';

export interface RequestSearchParams {
  direction: 'incoming' | 'outgoing';
  status?: RequestStatusDTO;
  listingId?: string;
  limit?: number;
}

async function fetchRequests(
  params: RequestSearchParams,
  cursor?: string
): Promise<PaginatedResponse<BookRequestDTO>> {
  const response = await apiClient.get<ApiEnvelope<PaginatedResponse<BookRequestDTO>>>(
    '/requests',
    {
      params: {
        direction: params.direction,
        ...(params.status && { status: params.status }),
        ...(params.listingId && { listingId: params.listingId }),
        ...(params.limit && { limit: params.limit }),
        ...(cursor && { cursor }),
      },
    }
  );
  return response.data.data;
}

export function useBookRequests(params: RequestSearchParams) {
  return useInfiniteQuery<
    PaginatedResponse<BookRequestDTO>,
    Error,
    InfiniteData<PaginatedResponse<BookRequestDTO>, string | undefined>,
    ['requests', RequestSearchParams],
    string | undefined
  >({
    queryKey: ['requests', params],
    queryFn: ({ pageParam }) => fetchRequests(params, pageParam as string | undefined),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage?.nextCursor ?? undefined,
    staleTime: 30 * 1000,
  });
}

export function useAcceptBookRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (requestId: string) => {
      const response = await apiClient.post<
        ApiEnvelope<{ request: BookRequestDTO; conversationId: string }>
      >(`/requests/${requestId}/accept`);
      return response.data.data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['requests'] }),
  });
}

export function useRejectBookRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (requestId: string) => {
      const response = await apiClient.post<ApiEnvelope<BookRequestDTO>>(
        `/requests/${requestId}/reject`
      );
      return response.data.data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['requests'] }),
  });
}
