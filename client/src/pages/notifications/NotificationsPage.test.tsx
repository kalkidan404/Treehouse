// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ApiEnvelope, NotificationDTO } from '../../types/api';
import { NotificationBell } from '../../components/common/NotificationBell';
import NotificationsPage from './NotificationsPage';

const mocks = vi.hoisted(() => ({
  user: { id: 'reader-1' },
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: mocks.user }),
}));
vi.mock('../../lib/axios', () => ({
  apiClient: { get: mocks.apiGet, post: mocks.apiPost },
}));
vi.mock('../../components/ui/Toast', () => ({
  useToast: () => ({
    success: mocks.toastSuccess,
    error: mocks.toastError,
    info: vi.fn(),
  }),
}));

let notifications: NotificationDTO[];
let failListRequest: boolean;
let failCountRequest: boolean;
let deferCountRequest: boolean;
let resolveUnreadCount: ((value: { data: ApiEnvelope<{ count: number }> }) => void) | null;

function notification(
  id: string,
  type: NotificationDTO['type'],
  link: string,
  text: string,
  readAt: string | null = null
): NotificationDTO {
  return {
    id,
    type,
    actor: {
      id: `actor-${id}`,
      username: 'reader-two',
      displayName: 'Reader Two',
      avatarUrl: null,
    },
    link,
    text,
    readAt,
    createdAt: '2026-11-15T10:00:00.000Z',
  };
}

function response<T>(data: T): { data: ApiEnvelope<T> } {
  return { data: { statusCode: 200, success: true, message: 'ok', data } };
}

function renderPage(path = '/notifications', includeBell = true) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter
        initialEntries={[path]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        {includeBell && <NotificationBell />}
        <Routes>
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/requests" element={<p>Requests destination</p>} />
          <Route path="/community" element={<p>Community destination</p>} />
          <Route path="/u/:username" element={<p>Profile destination</p>} />
          <Route path="/clubs" element={<p>Clubs destination</p>} />
          <Route path="/clubs/:clubId" element={<p>Club destination</p>} />
          <Route path="/clubs/invitations/:invitationId" element={<p>Club invitation destination</p>} />
          <Route path="/clubs/:clubId/settings" element={<p>Club settings destination</p>} />
          <Route path="/messages" element={<p>Messages destination</p>} />
          <Route path="/messages/:conversationId" element={<p>Conversation destination</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('NotificationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
    failListRequest = false;
    failCountRequest = false;
    deferCountRequest = false;
    resolveUnreadCount = null;
    notifications = [
      notification(
        'book-request',
        'BOOK_REQUEST_RECEIVED',
        '/requests?direction=incoming',
        'Reader Two requested one of your books.'
      ),
      notification(
        'friend',
        'FRIEND_REQUEST_ACCEPTED',
        '/u/reader-two',
        'Reader Two accepted your friend request.'
      ),
      notification(
        'club',
        'CLUB_INVITATION_RECEIVED',
        '/clubs/invitations/club-invitation-1',
        'Reader Two invited you to join a book club.'
      ),
      notification(
        'message',
        'MESSAGE',
        '/messages/conversation-1',
        'New message from Reader Two.'
      ),
    ];

    mocks.apiGet.mockImplementation(async (
      url: string,
      options?: { params?: { cursor?: string; limit?: number; unreadOnly?: boolean } }
    ) => {
      if (url === '/notifications/unread-count') {
        if (failCountRequest) throw new Error('Temporary error');
        if (deferCountRequest) {
          return new Promise((resolve) => {
            resolveUnreadCount = resolve;
          });
        }
        return response({ count: notifications.filter((item) => item.readAt === null).length });
      }
      if (url === '/notifications') {
        if (failListRequest) throw new Error('Temporary error');
        const items = options?.params?.unreadOnly
          ? notifications.filter((item) => item.readAt === null)
          : notifications;
        const start = options?.params?.cursor ? Number(options.params.cursor) : 0;
        const limit = options?.params?.limit ?? 24;
        const pageItems = items.slice(start, start + limit);
        const nextCursor = start + limit < items.length ? String(start + limit) : null;
        return response({ items: pageItems, nextCursor });
      }
      throw new Error(`Unexpected GET ${url}`);
    });

    mocks.apiPost.mockImplementation(async (url: string) => {
      if (url === '/notifications/read-all') {
        notifications = notifications.map((item) => ({
          ...item,
          readAt: item.readAt ?? '2026-11-15T11:00:00.000Z',
        }));
        return response(null);
      }
      const match = url.match(/^\/notifications\/([^/]+)\/read$/);
      if (match) {
        notifications = notifications.map((item) =>
          item.id === match[1]
            ? { ...item, readAt: item.readAt ?? '2026-11-15T11:00:00.000Z' }
            : item
        );
        return response(null);
      }
      throw new Error(`Unexpected POST ${url}`);
    });
  });

  afterEach(() => {
    cleanup();
    document.documentElement.removeAttribute('data-theme');
  });

  it('loads the unread count and synchronizes it after an individual read', async () => {
    renderPage();
    expect(await screen.findByRole('button', { name: 'Notifications, 4 unread' })).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Mark as read: Reader Two requested one of your books.',
      })
    );

    expect(await screen.findByRole('button', { name: 'Notifications, 3 unread' })).toBeTruthy();
    expect(screen.getAllByText('Read').length).toBe(1);
    expect(mocks.apiPost).toHaveBeenCalledWith('/notifications/book-request/read');
  });

  it('announces unread-count loading until the count is available', async () => {
    deferCountRequest = true;
    renderPage();
    expect(await screen.findByRole('button', { name: 'Notifications, unread count loading' })).toBeTruthy();
    expect(screen.getByText('Unread notification count loading.')).toBeTruthy();
    await waitFor(() => expect(resolveUnreadCount).toBeTruthy());

    await act(async () => {
      resolveUnreadCount?.(
        response({ count: notifications.filter((item) => item.readAt === null).length })
      );
    });
    expect(await screen.findByRole('button', { name: 'Notifications, 4 unread' })).toBeTruthy();
  });

  it('shows an empty state when there are no notifications', async () => {
    notifications = [];
    renderPage();

    expect(await screen.findByText("You're all caught up")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy();
  });

  it('marks all notifications read and resets the unread count', async () => {
    renderPage();
    await screen.findByRole('button', { name: 'Notifications, 4 unread' });
    fireEvent.click(screen.getByRole('button', { name: 'Mark all read' }));

    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeTruthy();
    expect(screen.getAllByText('Read')).toHaveLength(4);
    expect(mocks.apiPost).toHaveBeenCalledWith('/notifications/read-all');
  });

  it.each([
    ['BOOK_REQUEST_RECEIVED', '/requests?direction=incoming', 'Requests destination'],
    ['BOOK_REQUEST_ACCEPTED', '/messages/conversation-42', 'Conversation destination'],
    ['BOOK_REQUEST_ACCEPTED', '/requests?direction=outgoing', 'Requests destination'],
    ['BOOK_REQUEST_REJECTED', '/requests?direction=outgoing', 'Requests destination'],
    ['BOOK_REQUEST_CANCELLED', '/requests?direction=incoming', 'Requests destination'],
    ['FRIEND_REQUEST_RECEIVED', '/community?tab=requests', 'Community destination'],
    ['FRIEND_REQUEST_ACCEPTED', '/u/reader-two', 'Profile destination'],
    ['FRIEND_REQUEST_REJECTED', '/community', 'Community destination'],
    ['CLUB_INVITATION_RECEIVED', '/clubs/invitations/club-invitation-1', 'Club invitation destination'],
    ['CLUB_INVITATION_ACCEPTED', '/clubs/club-42', 'Club destination'],
    ['CLUB_INVITATION_DECLINED', '/clubs/club-42/settings', 'Club settings destination'],
    ['CLUB_JOIN_REQUEST_APPROVED', '/clubs/club-42', 'Club destination'],
    ['CLUB_JOIN_REQUEST_RECEIVED', '/clubs/club-42/settings', 'Club settings destination'],
    ['CLUB_JOIN_REQUEST_REJECTED', '/clubs', 'Clubs destination'],
    ['CLUB_JOIN_REQUEST_CANCELLED', '/clubs/club-42/settings', 'Club settings destination'],
    ['MESSAGE', '/messages/conversation-42', 'Conversation destination'],
    ['MESSAGE', '/messages', 'Messages destination'],
  ] as const)(
    'navigates a %s notification to its server-provided destination',
    async (type, link, destination) => {
      notifications = [
        notification('destination', type, link, 'Open this update.'),
      ];
      renderPage();
      fireEvent.click(await screen.findByRole('link', { name: /Open this update/ }));

      expect(await screen.findByText(destination)).toBeTruthy();
    }
  );

  it('loads older notifications using the next cursor', async () => {
    notifications = Array.from({ length: 26 }, (_, index) =>
      notification(
        `notification-${index}`,
        'MESSAGE',
        `/messages/conversation-${index}`,
        `Update ${index}`
      )
    );
    renderPage('/notifications', false);
    await screen.findByText('Update 0');
    expect(screen.queryByText('Update 25')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Load more notifications' }));
    expect(await screen.findByText('Update 25')).toBeTruthy();
    expect(mocks.apiGet).toHaveBeenCalledWith('/notifications', {
      params: { limit: 24, cursor: '24' },
    });
  });

  it('shows a retryable error when the notification list fails', async () => {
    failListRequest = true;
    renderPage('/notifications', false);
    expect(await screen.findByText("Couldn't load your notifications.")).toBeTruthy();

    failListRequest = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Reader Two requested one of your books.')).toBeTruthy();
  });

  it('surfaces and retries unread-count errors without hiding the list', async () => {
    failCountRequest = true;
    renderPage('/notifications', false);
    expect(await screen.findByText("Couldn't load the unread count.")).toBeTruthy();
    expect(await screen.findByText('Reader Two requested one of your books.')).toBeTruthy();

    failCountRequest = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry unread count' }));
    expect(await screen.findByRole('button', { name: 'Mark all read' })).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByText("Couldn't load the unread count.")).toBeNull();
    });
  });

  it.each(['light', 'dark'])('renders with theme tokens in %s mode', async (theme) => {
    if (theme === 'light') document.documentElement.setAttribute('data-theme', 'light');
    else document.documentElement.removeAttribute('data-theme');
    renderPage('/notifications', false);

    expect(await screen.findByRole('heading', { name: 'Notifications' })).toBeTruthy();
    await screen.findByText('Reader Two requested one of your books.');
    expect(screen.getByRole('list', { name: 'Your notifications' }).className).toContain('space-y-3');
    expect(screen.getByText('Reader Two requested one of your books.').closest('a')?.className).toContain(
      'focus-visible:ring-[var(--primary)]'
    );
    expect(document.documentElement.getAttribute('data-theme')).toBe(
      theme === 'light' ? 'light' : null
    );
  });

  it('keeps the notification list full-width and usable at 360px', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 });
    renderPage('/notifications', false);

    const heading = await screen.findByRole('heading', { name: 'Notifications' });
    await screen.findByText('Reader Two requested one of your books.');
    expect(heading.parentElement?.parentElement?.className).toContain('flex-col');
    const list = screen.getByRole('list', { name: 'Your notifications' });
    expect(list.className).toContain('space-y-3');
    expect(list.parentElement?.className).toContain('w-full');
    expect(list.querySelector('li')?.className).toContain('min-w-0');
  });

  it('opens the recent-notifications panel from the bell', async () => {
    renderPage('/notifications', false);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter
          initialEntries={['/']}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <NotificationBell />
        </MemoryRouter>
      </QueryClientProvider>
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Notifications, 4 unread' }));

    expect(await screen.findByRole('dialog', { name: 'Recent notifications' })).toBeTruthy();
    await waitFor(() => {
      expect(mocks.apiGet).toHaveBeenCalledWith(
        '/notifications',
        { params: { limit: 8 } }
      );
    });
  });

  it('shows the unread count in the mobile notifications link', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter
          initialEntries={['/']}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <NotificationBell mobile />
        </MemoryRouter>
      </QueryClientProvider>
    );

    const notificationsLink = await screen.findByRole('link', {
      name: 'Notifications, 4 unread',
    });
    expect(notificationsLink.getAttribute('href')).toBe('/notifications');
    expect(notificationsLink.textContent).toContain('4');
  });
});
