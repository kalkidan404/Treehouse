import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  accessToken: 'access-token' as string | null,
  apiGet: vi.fn(),
  socket: null as null | {
    connected: boolean;
    handlers: Map<string, (...args: any[]) => void>;
    emitted: Array<{ event: string; args: unknown[] }>;
    on: (event: string, handler: (...args: any[]) => void) => void;
    emit: (event: string, ...args: unknown[]) => void;
    connect: () => void;
    disconnect: () => void;
  },
  socketOptions: null as unknown,
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ accessToken: mocks.accessToken }),
}));
vi.mock('../lib/axios', () => ({
  apiClient: { get: mocks.apiGet },
}));
vi.mock('socket.io-client', () => ({
  io: vi.fn((_url: unknown, options: unknown) => {
    mocks.socketOptions = options;
    const handlers = new Map<string, (...args: any[]) => void>();
    const socket = {
      connected: false,
      handlers,
      emitted: [] as Array<{ event: string; args: unknown[] }>,
      on: (event: string, handler: (...args: any[]) => void) => handlers.set(event, handler),
      emit: (event: string, ...args: unknown[]) => {
        socket.emitted.push({ event, args });
      },
      connect: () => {
        socket.connected = true;
        handlers.get('connect')?.();
      },
      disconnect: () => {
        socket.connected = false;
        handlers.get('disconnect')?.();
      },
    };
    mocks.socket = socket;
    return socket;
  }),
}));

import { connectConversationRealtime } from './useConversationRealtime.js';

const CONVERSATION_ID = '00000000-0000-4000-8000-000000000010';

function message(id: string) {
  return {
    id,
    conversationId: CONVERSATION_ID,
    body: id,
    createdAt: '2025-01-01T00:00:00.000Z',
    isMine: false,
  };
}

function acknowledgeSubscription(success = true, code?: string) {
  const event = mocks.socket?.emitted.find((item) => item.event === 'conversation:subscribe');
  const callback = event?.args[1] as ((result: { success: boolean; code?: string }) => void) | undefined;
  callback?.({ success, code });
}

describe('useConversationRealtime', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.accessToken = 'access-token';
    mocks.socket = null;
    mocks.socketOptions = null;
  });

  it('authenticates, subscribes, recovers history, and forwards realtime events', async () => {
    const onMessagesRecovered = vi.fn();
    const onMessage = vi.fn();
    const onAccessRevoked = vi.fn();
    mocks.apiGet.mockResolvedValueOnce({
      data: { data: { items: [message('message-1')], nextCursor: null } },
    });

    const connectionChange = vi.fn();
    const disconnect = connectConversationRealtime(
      CONVERSATION_ID,
      'access-token',
      {
        onMessagesRecovered,
        onMessage,
        onAccessRevoked,
      },
      connectionChange
    );

    expect(mocks.socketOptions).toMatchObject({ auth: { token: 'access-token' } });
    mocks.socket?.connect();
    expect(connectionChange).toHaveBeenLastCalledWith(true);
    acknowledgeSubscription();

    await vi.waitFor(() => expect(onMessagesRecovered).toHaveBeenCalledWith({
      items: [message('message-1')],
      nextCursor: null,
    }));
    expect(mocks.apiGet).toHaveBeenCalledWith(
      `/conversations/${CONVERSATION_ID}/messages`,
      { params: { limit: 50 } }
    );
    mocks.socket?.handlers.get('message:new')?.(message('message-2'));
    mocks.socket?.handlers.get('access:revoked')?.({ conversationId: CONVERSATION_ID });
    expect(onMessage).toHaveBeenCalledWith(message('message-2'));
    expect(onAccessRevoked).toHaveBeenCalledTimes(1);
    disconnect();
    expect(mocks.socket?.connected).toBe(false);
  });

  it('paginates reconnect recovery until the last known message is reached', async () => {
    const onMessagesRecovered = vi.fn();
    mocks.apiGet
      .mockResolvedValueOnce({
        data: { data: { items: [message('message-2'), message('message-1')], nextCursor: 'older-1' } },
      })
      .mockResolvedValueOnce({
        data: { data: { items: [message('message-4'), message('message-3')], nextCursor: 'older-2' } },
      })
      .mockResolvedValueOnce({
        data: { data: { items: [message('message-2'), message('message-1')], nextCursor: 'older-3' } },
      });

    const disconnect = connectConversationRealtime(CONVERSATION_ID, 'access-token', {
      onMessagesRecovered,
    });

    mocks.socket?.connect();
    acknowledgeSubscription();
    await vi.waitFor(() => expect(onMessagesRecovered).toHaveBeenCalledTimes(1));

    mocks.socket?.connect();
    acknowledgeSubscription();
    await vi.waitFor(() => expect(onMessagesRecovered).toHaveBeenCalledTimes(2));

    expect(mocks.apiGet).toHaveBeenNthCalledWith(
      3,
      `/conversations/${CONVERSATION_ID}/messages`,
      { params: { limit: 50, cursor: 'older-2' } }
    );
    expect(onMessagesRecovered.mock.calls[1][0]).toEqual({
      items: [message('message-4'), message('message-3')],
      nextCursor: 'older-2',
    });
    disconnect();
  });

  it('does not fetch history if the server denies the subscription', async () => {
    const onError = vi.fn();
    const disconnect = connectConversationRealtime(CONVERSATION_ID, 'access-token', { onError });

    mocks.socket?.connect();
    acknowledgeSubscription(false, 'NOT_FOUND');

    expect(mocks.apiGet).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Conversation subscription denied: NOT_FOUND',
    }));
    disconnect();
  });
});
