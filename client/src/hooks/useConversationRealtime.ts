import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../lib/axios';
import type { ApiEnvelope, PaginatedResponse } from '../types/api';

export interface RealtimeMessage {
  id: string;
  conversationId: string;
  sender?: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  } | null;
  body: string;
  createdAt: string;
  isMine: boolean;
}

export interface RecoveredMessagePage {
  items: RealtimeMessage[];
  nextCursor: string | null;
}

export interface ConversationRealtimeCallbacks {
  onMessagesRecovered?: (page: RecoveredMessagePage) => void;
  onMessage?: (message: RealtimeMessage) => void;
  onAccessRevoked?: () => void;
  onError?: (error: Error) => void;
}

interface SubscriptionAcknowledgement {
  success: boolean;
  code?: string;
}

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL as string | undefined;
const RECOVERY_PAGE_SIZE = 50;

export function useConversationRealtime(
  conversationId: string | null,
  callbacks: ConversationRealtimeCallbacks
): boolean {
  const { accessToken } = useAuth();
  const [connected, setConnected] = useState(false);
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  useEffect(() => {
    setConnected(false);
    if (!conversationId || !accessToken) {
      return;
    }

    return connectConversationRealtime(
      conversationId,
      accessToken,
      {
        onMessagesRecovered: (page) => callbacksRef.current.onMessagesRecovered?.(page),
        onMessage: (message) => callbacksRef.current.onMessage?.(message),
        onAccessRevoked: () => callbacksRef.current.onAccessRevoked?.(),
        onError: (error) => callbacksRef.current.onError?.(error),
      },
      setConnected
    );
  }, [accessToken, conversationId]);

  return connected;
}

export function connectConversationRealtime(
  conversationId: string,
  accessToken: string,
  callbacks: ConversationRealtimeCallbacks,
  onConnectionChange?: (connected: boolean) => void
): () => void {
  let active = true;
  let newestMessageId: string | null = null;
  const socket = io(SOCKET_URL, {
    autoConnect: false,
    auth: { token: accessToken },
  });

  const recoverMessages = async () => {
    let cursor: string | undefined;
    let firstPageCursor: string | null = null;
    const recovered: RealtimeMessage[] = [];
    const lastKnownMessageId = newestMessageId;
    let overlapIndex = -1;

    do {
      const response = await apiClient.get<
        ApiEnvelope<PaginatedResponse<RealtimeMessage>>
      >(`/conversations/${conversationId}/messages`, {
        params: { limit: RECOVERY_PAGE_SIZE, ...(cursor && { cursor }) },
      });
      const page = response.data.data;
      if (firstPageCursor === null) firstPageCursor = page.nextCursor;
      recovered.push(...page.items);

      if (lastKnownMessageId) {
        const pageOverlapIndex = page.items.findIndex(
          (message) => message.id === lastKnownMessageId
        );
        if (pageOverlapIndex >= 0) overlapIndex = recovered.length - page.items.length + pageOverlapIndex;
      }

      if (!lastKnownMessageId || overlapIndex >= 0 || !page.nextCursor) {
        break;
      }
      cursor = page.nextCursor;
    } while (active);

    if (!active) return;
    const newMessages = overlapIndex >= 0 ? recovered.slice(0, overlapIndex) : recovered;
    if (newMessages.length > 0) newestMessageId = newMessages[0].id;
    callbacks.onMessagesRecovered?.({
      items: newMessages,
      nextCursor: firstPageCursor,
    });
  };

  socket.on('connect', () => {
    if (active) onConnectionChange?.(true);
    socket.emit(
      'conversation:subscribe',
      { conversationId },
      (result: SubscriptionAcknowledgement) => {
        if (!active) return;
        if (!result.success) {
          callbacks.onError?.(
            new Error(`Conversation subscription denied: ${result.code ?? 'NOT_FOUND'}`)
          );
          return;
        }
        recoverMessages().catch((error: unknown) => {
          if (active) {
            callbacks.onError?.(
              error instanceof Error ? error : new Error('Failed to recover messages.')
            );
          }
        });
      }
    );
  });

  socket.on('disconnect', () => {
    if (active) onConnectionChange?.(false);
  });
  socket.on('connect_error', (error: Error) => {
    if (active) callbacks.onError?.(error);
  });
  socket.on('message:new', (message: RealtimeMessage) => {
    if (!active || message.conversationId !== conversationId) return;
    newestMessageId = message.id;
    callbacks.onMessage?.(message);
  });
  socket.on('access:revoked', (event: { conversationId: string }) => {
    if (active && event.conversationId === conversationId) {
      callbacks.onAccessRevoked?.();
    }
  });

  socket.connect();
  return () => {
    active = false;
    socket.disconnect();
  };
}
