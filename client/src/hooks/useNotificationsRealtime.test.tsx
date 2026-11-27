// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ApiEnvelope, NotificationDTO } from '../types/api';
import { useNotificationsRealtime } from './useNotificationsRealtime';
import { useNotifications, useUnreadCount } from './useNotifications';

const mocks = vi.hoisted(() => ({
  user: { id: 'reader-1' },
  accessToken: 'access-token',
  apiGet: vi.fn(),
  io: vi.fn(),
  socketOn: vi.fn(),
  socketOff: vi.fn(),
  socketConnect: vi.fn(),
  socketDisconnect: vi.fn(),
  handlers: {} as Record<string, (payload?: unknown) => void>,
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: mocks.user, accessToken: mocks.accessToken }),
}));
vi.mock('../lib/axios', () => ({
  apiClient: { get: mocks.apiGet },
}));
vi.mock('socket.io-client', () => ({
  io: mocks.io,
}));

let serverUnreadCount: number;
let serverNotifications: NotificationDTO[];

function response<T>(data: T): { data: ApiEnvelope<T> } {
  return { data: { statusCode: 200, success: true, message: 'ok', data } };
}

function notification(id: string): NotificationDTO {
  return {
    id,
    type: 'MESSAGE',
    actor: null,
    link: '/messages/conversation-1',
    text: 'New message from Reader Two.',
    readAt: null,
    createdAt: '2026-11-15T10:00:00.000Z',
  };
}

function RealtimeHarness() {
  useNotificationsRealtime();
  const unreadCount = useUnreadCount();
  const notifications = useNotifications({ limit: 8 });
  return (
    <div>
      <p>{unreadCount.data ?? 'Loading count'}</p>
      <ul>
        {notifications.data?.pages.flatMap((page) => page.items).map((item) => (
          <li key={item.id}>{item.text}</li>
        ))}
      </ul>
    </div>
  );
}

function renderHarness() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <RealtimeHarness />
    </QueryClientProvider>
  );
}

describe('useNotificationsRealtime', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    serverUnreadCount = 2;
    serverNotifications = [];
    mocks.handlers = {};
    mocks.socketOn.mockImplementation(
      (event: string, handler: (payload?: unknown) => void) => {
        mocks.handlers[event] = handler;
      }
    );
    mocks.io.mockReturnValue({
      on: mocks.socketOn,
      off: mocks.socketOff,
      connect: mocks.socketConnect,
      disconnect: mocks.socketDisconnect,
    });
    mocks.apiGet.mockImplementation(async (url: string) => {
      if (url === '/notifications/unread-count') {
        return response({ count: serverUnreadCount });
      }
      if (url === '/notifications') {
        return response({ items: serverNotifications, nextCursor: null });
      }
      throw new Error(`Unexpected GET ${url}`);
    });
  });

  afterEach(() => cleanup());

  it('refreshes unread count when a notification arrives and on reconnect', async () => {
    const view = renderHarness();
    expect(await screen.findByText('2')).toBeTruthy();
    await waitFor(() => expect(mocks.apiGet).toHaveBeenCalledTimes(2));
    expect(mocks.io.mock.calls[0]?.[1]).toEqual({
      autoConnect: false,
      auth: { token: 'access-token' },
    });
    expect(mocks.socketConnect).toHaveBeenCalledOnce();

    serverUnreadCount = 3;
    const newNotification = notification('notification-3');
    serverNotifications = [newNotification];
    await act(async () => {
      mocks.handlers['notification:new']?.(newNotification);
    });
    expect(await screen.findByText('3')).toBeTruthy();
    expect(await screen.findByText('New message from Reader Two.')).toBeTruthy();
    expect(mocks.apiGet).toHaveBeenCalledTimes(3);

    serverUnreadCount = 4;
    await act(async () => {
      mocks.handlers.connect?.();
    });
    expect(await screen.findByText('4')).toBeTruthy();

    view.unmount();
    expect(mocks.socketDisconnect).toHaveBeenCalledOnce();
    expect(mocks.socketOff).toHaveBeenCalledWith(
      'notification:new',
      expect.any(Function)
    );
  });

  it('ignores already-read notification events', async () => {
    renderHarness();
    expect(await screen.findByText('2')).toBeTruthy();
    await waitFor(() => expect(mocks.apiGet).toHaveBeenCalledTimes(2));
    const initialRequestCount = mocks.apiGet.mock.calls.length;

    await act(async () => {
      mocks.handlers['notification:new']?.({
        ...notification('notification-read'),
        readAt: '2026-11-15T10:01:00.000Z',
      });
    });

    expect(screen.getByText('2')).toBeTruthy();
    expect(mocks.apiGet).toHaveBeenCalledTimes(initialRequestCount);
  });
});
