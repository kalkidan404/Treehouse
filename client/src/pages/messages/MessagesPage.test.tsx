// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type {
  ConversationRealtimeCallbacks,
  RealtimeMessage,
} from '../../hooks/useConversationRealtime';
import type {
  ApiEnvelope,
  ConversationSummaryDTO,
  MessageDTO,
  PaginatedResponse,
} from '../../types/api';
import MessagesPage from './MessagesPage';

const mocks = vi.hoisted(() => ({
  user: { id: 'reader-1', displayName: 'Reader One' },
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  toastError: vi.fn(),
  realtimeCallbacks: null as ConversationRealtimeCallbacks | null,
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: mocks.user, accessToken: 'access-token' }),
}));
vi.mock('../../lib/axios', () => ({
  apiClient: { get: mocks.apiGet, post: mocks.apiPost },
}));
vi.mock('../../components/ui/Toast', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: mocks.toastError,
    info: vi.fn(),
  }),
}));
vi.mock('../../hooks/useConversationRealtime', () => ({
  useConversationRealtime: vi.fn(
    (_conversationId: string | null, callbacks: ConversationRealtimeCallbacks) => {
      mocks.realtimeCallbacks = callbacks;
      return true;
    }
  ),
}));

const CONVERSATION_ID = 'conversation-1';
const SECOND_CONVERSATION_ID = 'conversation-2';
const READER = {
  id: 'reader-2',
  username: 'reader-two',
  displayName: 'Reader Two',
  avatarUrl: null,
};
const CURRENT_USER = {
  id: 'reader-1',
  username: 'reader-one',
  displayName: 'Reader One',
  avatarUrl: null,
};

function conversation(
  id = CONVERSATION_ID,
  overrides: Partial<ConversationSummaryDTO> = {}
): ConversationSummaryDTO {
  return {
    id,
    type: 'PRIVATE',
    name: READER.displayName,
    avatarUrl: null,
    lastMessage: null,
    unreadCount: 2,
    otherUser: READER,
    isReadOnly: false,
    ...overrides,
  };
}

function message(
  id: string,
  body: string,
  createdAt: string,
  isMine = false,
  conversationId = CONVERSATION_ID
): MessageDTO {
  return {
    id,
    conversationId,
    sender: isMine ? CURRENT_USER : READER,
    body,
    createdAt,
    isMine,
  };
}

const initialMessage = message(
  'message-1',
  'A note from Reader Two',
  '2026-11-15T10:00:00.000Z'
);

let conversations: ConversationSummaryDTO[];
let firstMessagePage: PaginatedResponse<MessageDTO>;
let olderMessagePage: PaginatedResponse<MessageDTO>;
let sendCount: number;

function response<T>(data: T): { data: ApiEnvelope<T> } {
  return { data: { statusCode: 200, success: true, message: 'ok', data } };
}

function renderPage(location = `/messages/${CONVERSATION_ID}`) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter
        initialEntries={[location]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/messages" element={<MessagesPage />} />
          <Route path="/messages/:conversationId" element={<MessagesPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('MessagesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
    conversations = [conversation()];
    firstMessagePage = { items: [initialMessage], nextCursor: null };
    olderMessagePage = { items: [], nextCursor: null };
    sendCount = 0;
    mocks.realtimeCallbacks = null;
    mocks.apiGet.mockImplementation(async (
      url: string,
      options?: { params?: { cursor?: string } }
    ) => {
      if (url === '/conversations') return response(conversations);
      if (url.endsWith('/messages')) {
        return response(options?.params?.cursor ? olderMessagePage : firstMessagePage);
      }
      throw new Error(`Unexpected GET ${url}`);
    });
    mocks.apiPost.mockImplementation(async (url: string, data?: { body?: string }) => {
      if (url.endsWith('/read')) return response(null);
      if (url.endsWith('/messages')) {
        sendCount += 1;
        return response(
          message(
            `sent-${sendCount}`,
            data?.body ?? '',
            `2026-11-15T10:0${sendCount}:00.000Z`,
            true
          )
        );
      }
      throw new Error(`Unexpected POST ${url}`);
    });
  });

  afterEach(() => {
    cleanup();
    document.documentElement.removeAttribute('data-theme');
  });

  it('shows the empty inbox and an Explore next step', async () => {
    conversations = [];
    renderPage('/messages');

    expect(await screen.findByText('No conversations yet.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Explore books' }).getAttribute('href')).toBe('/explore');
  });

  it('shows a retryable error when the conversation list fails', async () => {
    mocks.apiGet.mockImplementation(async (url: string) => {
      if (url === '/conversations') throw new Error('Temporary error');
      return response(firstMessagePage);
    });
    renderPage('/messages');

    expect(await screen.findByText("Couldn't load your conversations.")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('lists reader details, latest previews, and unread badges', async () => {
    conversations = [
      conversation(),
      conversation(SECOND_CONVERSATION_ID, {
        name: 'Another Reader',
        otherUser: {
          ...READER,
          id: 'reader-3',
          username: 'another-reader',
          displayName: 'Another Reader',
        },
        lastMessage: {
          body: 'See you soon',
          createdAt: '2026-11-15T10:00:00.000Z',
          senderName: 'Another Reader',
        },
        unreadCount: 4,
      }),
    ];
    renderPage('/messages');

    expect(await screen.findByText('Another Reader: See you soon')).toBeTruthy();
    expect(screen.getByText('@another-reader')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Another Reader/ }).getAttribute('href')).toBe(
      `/messages/${SECOND_CONVERSATION_ID}`
    );
    expect(screen.getByLabelText('4 unread messages')).toBeTruthy();
  });

  it('sends a message through the conversation API', async () => {
    renderPage();
    const composer = await screen.findByRole('textbox', { name: 'Write a message' });
    fireEvent.change(composer, { target: { value: 'A new message' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => {
      expect(mocks.apiPost).toHaveBeenCalledWith(
        `/conversations/${CONVERSATION_ID}/messages`,
        { body: 'A new message' }
      );
    });
    expect(await screen.findByText('A new message')).toBeTruthy();
  });

  it('keeps failed sends available for retry', async () => {
    const defaultPost = mocks.apiPost.getMockImplementation();
    let failed = false;
    mocks.apiPost.mockImplementation(async (url: string, data?: { body?: string }) => {
      if (url.endsWith('/messages') && !failed) {
        failed = true;
        throw new Error('Temporary network error');
      }
      return defaultPost!(url, data);
    });
    renderPage();
    const composer = await screen.findByRole('textbox', { name: 'Write a message' });
    fireEvent.change(composer, { target: { value: 'Please retry this' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect(await screen.findByText('Not sent')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => {
      expect(mocks.apiPost.mock.calls.filter(([url]) => url.endsWith('/messages'))).toHaveLength(2);
    });
    expect(await screen.findByText('Please retry this')).toBeTruthy();
    expect(screen.queryByText('Not sent')).toBeNull();
  });

  it('sends with Enter and preserves Shift+Enter for a newline', async () => {
    renderPage();
    const composer = await screen.findByRole('textbox', { name: 'Write a message' });
    fireEvent.change(composer, { target: { value: 'Keyboard message' } });
    fireEvent.keyDown(composer, { key: 'Enter', shiftKey: true });
    expect(mocks.apiPost.mock.calls.filter(([url]) => url.endsWith('/messages'))).toHaveLength(0);
    expect((composer as HTMLTextAreaElement).value).toBe('Keyboard message');

    fireEvent.keyDown(composer, { key: 'Enter', shiftKey: false });
    await waitFor(() => {
      expect(mocks.apiPost).toHaveBeenCalledWith(
        `/conversations/${CONVERSATION_ID}/messages`,
        { body: 'Keyboard message' }
      );
    });
  });

  it('announces incoming realtime messages and de-duplicates history overlap', async () => {
    renderPage();
    await screen.findByText('A note from Reader Two');
    const incoming: RealtimeMessage = {
      id: 'message-live',
      conversationId: CONVERSATION_ID,
      sender: READER,
      body: 'A live note',
      createdAt: '2026-11-15T10:02:00.000Z',
      isMine: true,
    };

    act(() => {
      mocks.realtimeCallbacks?.onMessagesRecovered?.({
        items: [incoming],
        nextCursor: null,
      });
      mocks.realtimeCallbacks?.onMessage?.(incoming);
    });

    expect(await screen.findByText('Reader Two sent a message: A live note')).toBeTruthy();
    const messageLog = screen.getByRole('log', { name: 'Messages' });
    expect(within(messageLog).getAllByText('A live note')).toHaveLength(1);
    expect(screen.getByText('A live note').closest('article')?.className).toContain(
      'bg-[var(--surface-elevated)]'
    );
  });

  it('closes a thread and explains when realtime access is revoked', async () => {
    renderPage();
    await screen.findByText('A note from Reader Two');
    act(() => mocks.realtimeCallbacks?.onAccessRevoked?.());

    expect((await screen.findByRole('alert')).textContent).toContain(
      'You no longer have access to this conversation.'
    );
    expect(screen.queryByRole('log', { name: 'Messages' })).toBeNull();
  });

  it.each(['light', 'dark'])(
    'loads older messages with the API cursor and keeps chronological order in %s mode',
    async (theme) => {
      if (theme === 'light') document.documentElement.setAttribute('data-theme', 'light');
      else document.documentElement.removeAttribute('data-theme');
      firstMessagePage = {
        items: [message('message-new', 'Newest note', '2026-11-15T10:02:00.000Z')],
        nextCursor: 'older-cursor',
      };
      olderMessagePage = {
        items: [message('message-old', 'Older note', '2026-11-15T09:00:00.000Z')],
        nextCursor: null,
      };
      renderPage();
      await screen.findByText('Newest note');
      fireEvent.click(screen.getByRole('button', { name: 'Load older messages' }));

      const olderNote = await screen.findByText('Older note');
      const newestNote = screen.getByText('Newest note');
      expect(
        olderNote.compareDocumentPosition(newestNote) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      expect(mocks.apiGet).toHaveBeenCalledWith(
        `/conversations/${CONVERSATION_ID}/messages`,
        { params: { limit: 24, cursor: 'older-cursor' } }
      );
    }
  );

  it.each(['light', 'dark'])('renders with theme tokens in %s mode', async (theme) => {
    if (theme === 'light') document.documentElement.setAttribute('data-theme', 'light');
    else document.documentElement.removeAttribute('data-theme');
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Messages' })).toBeTruthy();
    await screen.findByText('A note from Reader Two');
    expect(document.documentElement.getAttribute('data-theme')).toBe(
      theme === 'light' ? 'light' : null
    );
    expect(screen.getByRole('region', { name: 'Conversation with Reader Two' }).className).toContain(
      'bg-[var(--background)]'
    );
  });

  it('keeps the selected conversation usable at 360px', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 });
    renderPage();

    expect(await screen.findByRole('button', { name: 'Back to conversations' })).toBeTruthy();
    const list = screen.getByRole('complementary', { name: 'Conversations' });
    expect(list.className).toContain('hidden md:flex');
    expect(screen.getByRole('log', { name: 'Messages' }).className).toContain('min-h-0');
    expect(screen.getByRole('textbox', { name: 'Write a message' })).toBeTruthy();
  });
});
