import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { apiClient } from '../lib/axios';
import type {
  ApiEnvelope,
  ConversationSummaryDTO,
  MessageDTO,
  PaginatedResponse,
} from '../types/api';

const MESSAGE_PAGE_SIZE = 24;

export function useConversations() {
  return useQuery({
    queryKey: ['conversations'],
    queryFn: async () => {
      const response = await apiClient.get<ApiEnvelope<ConversationSummaryDTO[]>>('/conversations');
      return response.data.data;
    },
  });
}

export function useMessages(conversationId: string | null) {
  return useInfiniteQuery({
    queryKey: ['messages', conversationId],
    queryFn: async ({ pageParam }) => {
      if (!conversationId) throw new Error('A conversation is required to load messages.');
      const response = await apiClient.get<ApiEnvelope<PaginatedResponse<MessageDTO>>>(
        `/conversations/${conversationId}/messages`,
        {
          params: {
            limit: MESSAGE_PAGE_SIZE,
            ...(pageParam && { cursor: pageParam }),
          },
        }
      );
      return response.data.data;
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage?.nextCursor ?? undefined,
    enabled: Boolean(conversationId),
  });
}

export function useSendMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      conversationId,
      body,
    }: {
      conversationId: string;
      body: string;
    }): Promise<MessageDTO> => {
      const response = await apiClient.post<ApiEnvelope<MessageDTO>>(
        `/conversations/${conversationId}/messages`,
        { body }
      );
      return response.data.data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['conversations'] }),
  });
}

export function useMarkConversationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (conversationId: string) => {
      await apiClient.post<ApiEnvelope<null>>(`/conversations/${conversationId}/read`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['conversations'] }),
  });
}
