import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../../context/AuthContext';
import {
  useAcceptFriendRequest,
  useCancelFriendRequest,
  useFriendRequests,
  useRejectFriendRequest,
  useReaders,
  useSendFriendRequest,
} from '../../hooks/useFriends';
import { useGenres } from '../../hooks/useGenres';
import { useProfileFriends } from '../../hooks/useProfile';
import { useToast } from '../../components/ui/Toast';
import type {
  FriendshipDTO,
  FriendshipRequestDTO,
  Genre,
  PublicProfileDTO,
} from '../../types/api';
import CommunityPage from './CommunityPage';

vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../hooks/useFriends', () => ({
  useReaders: vi.fn(),
  flattenReaders: (data?: { pages: Array<{ items: PublicProfileDTO[] }> }) =>
    data?.pages.flatMap((page) => page.items) ?? [],
  useSendFriendRequest: vi.fn(),
  useFriendRequests: vi.fn(),
  useAcceptFriendRequest: vi.fn(),
  useRejectFriendRequest: vi.fn(),
  useCancelFriendRequest: vi.fn(),
}));
vi.mock('../../hooks/useGenres', () => ({ useGenres: vi.fn() }));
vi.mock('../../hooks/useProfile', () => ({ useProfileFriends: vi.fn() }));
vi.mock('../../components/ui/Toast', () => ({ useToast: vi.fn() }));

const authenticatedUser = { id: 'viewer-id', username: 'viewer' };

const incomingRequest: FriendshipRequestDTO = {
  id: 'incoming-id',
  sender: {
    id: 'sender-id',
    username: 'sender',
    displayName: 'Request Sender',
    avatarUrl: null,
  },
  recipient: {
    id: 'viewer-id',
    username: 'viewer',
    displayName: 'Viewer',
    avatarUrl: null,
  },
  status: 'PENDING',
  createdAt: '2025-01-02T00:00:00.000Z',
  respondedAt: null,
};

const outgoingRequest: FriendshipRequestDTO = {
  ...incomingRequest,
  id: 'outgoing-id',
  sender: incomingRequest.recipient,
  recipient: incomingRequest.sender,
};

const friendship: FriendshipDTO = {
  id: 'friendship-id',
  friend: {
    id: 'friend-id',
    username: 'friend',
    displayName: 'My Friend',
    avatarUrl: null,
  },
  createdAt: '2025-01-03T00:00:00.000Z',
};

const genre: Genre = { id: 5, slug: 'fantasy', name: 'Fantasy' };
const reader: PublicProfileDTO = {
  id: 'reader-id',
  username: 'bookish-reader',
  displayName: 'Bookish Reader',
  bio: 'A reader who loves imaginative stories.',
  avatarUrl: null,
  city: 'Cambridge',
  country: 'GB',
  currentReadingTitle: null,
  currentReadingAuthor: null,
  interests: [genre],
  isMe: false,
  viewer: {
    relationshipState: 'NONE',
    canMessage: false,
    isBlocked: false,
  },
};

function configureQueries({
  requests = [incomingRequest],
  friends = [friendship],
  requestStatus = 'success',
  friendStatus = 'success',
  readers = [reader],
  readerStatus = 'success',
  hasNextPage = false,
}: {
  requests?: FriendshipRequestDTO[];
  friends?: FriendshipDTO[];
  requestStatus?: 'pending' | 'error' | 'success';
  friendStatus?: 'pending' | 'error' | 'success';
  readers?: PublicProfileDTO[];
  readerStatus?: 'pending' | 'error' | 'success';
  hasNextPage?: boolean;
} = {}) {
  vi.mocked(useFriendRequests).mockReturnValue({
    data: requests,
    status: requestStatus,
    refetch: vi.fn(),
  } as never);
  vi.mocked(useProfileFriends).mockReturnValue({
    data: friends,
    status: friendStatus,
    refetch: vi.fn(),
  } as never);
  vi.mocked(useReaders).mockReturnValue({
    data: { pages: [{ items: readers, nextCursor: hasNextPage ? 'next-cursor' : null }] },
    status: readerStatus,
    hasNextPage,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    refetch: vi.fn(),
  } as never);
  vi.mocked(useGenres).mockReturnValue({
    data: [genre],
    status: 'success',
    refetch: vi.fn(),
  } as never);
}

function renderCommunity(location = '/community') {
  return renderToStaticMarkup(
    createElement(StaticRouter, { location }, createElement(CommunityPage))
  );
}

describe('CommunityPage friendship views', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({ user: authenticatedUser } as never);
    vi.mocked(useToast).mockReturnValue({
      success: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
    });
    vi.mocked(useAcceptFriendRequest).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn(),
    } as never);
    vi.mocked(useRejectFriendRequest).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn(),
    } as never);
    vi.mocked(useCancelFriendRequest).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn(),
    } as never);
    vi.mocked(useSendFriendRequest).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn(),
    } as never);
    configureQueries();
  });

  it('shows public reader details, interests, profile links, and relationship actions', () => {
    const markup = renderCommunity('/community?tab=readers');

    expect(markup).toContain('Bookish Reader');
    expect(markup).toContain('@bookish-reader');
    expect(markup).toContain('A reader who loves imaginative stories.');
    expect(markup).toContain('Cambridge, GB');
    expect(markup).toContain('Fantasy');
    expect(markup).toContain('href="/u/bookish-reader"');
    expect(markup).toContain('Send friend request');
  });

  it('searches and filters readers by name, genre, and public country', () => {
    const markup = renderCommunity(
      '/community?tab=readers&q=Bookish&genre=fantasy&country=GB'
    );

    expect(markup).toContain('Search readers by name or username');
    expect(markup).toContain('Filter readers by genre');
    expect(markup).toContain('Filter readers by country code');
    expect(useReaders).toHaveBeenLastCalledWith(
      { q: 'Bookish', genre: 'fantasy', country: 'GB' },
      true
    );
  });

  it('lets guests browse public readers and shows login-gated friendship actions', () => {
    vi.mocked(useAuth).mockReturnValue({ user: null } as never);

    const markup = renderCommunity('/community');

    expect(markup).toContain('Bookish Reader');
    expect(markup).toContain('href="/u/bookish-reader"');
    expect(markup).toContain('Send friend request');
    expect(markup).not.toContain('Friends &amp; requests');
    expect(useReaders).toHaveBeenLastCalledWith(
      { q: '', genre: '', country: undefined },
      true
    );
  });

  it('provides bounded reader pagination and loading, empty, and error states', () => {
    configureQueries({ hasNextPage: true });
    const paginatedMarkup = renderCommunity('/community?tab=readers');
    configureQueries({ readerStatus: 'pending' });
    const loadingMarkup = renderCommunity('/community?tab=readers');
    configureQueries({ readers: [] });
    const emptyMarkup = renderCommunity('/community?tab=readers');
    configureQueries({ readerStatus: 'error' });
    const errorMarkup = renderCommunity('/community?tab=readers');

    expect(paginatedMarkup).toContain('Load more readers');
    expect(loadingMarkup).toContain('Loading readers');
    expect(emptyMarkup).toContain('No readers found.');
    expect(errorMarkup).toContain('Couldn&#x27;t load readers.');
  });

  it('shows friends with links to their public profiles', () => {
    const markup = renderCommunity('/community?tab=friends');

    expect(markup).toContain('My Friend');
    expect(markup).toContain('@friend');
    expect(markup).toContain('href="/u/friend"');
  });

  it('shows incoming requests with accept and reject actions', () => {
    const markup = renderCommunity('/community?tab=requests');

    expect(markup).toContain('Request Sender');
    expect(markup).toContain('href="/u/sender"');
    expect(markup).toContain('Accept');
    expect(markup).toContain('Reject');
    expect(markup).not.toContain('Cancel request');
  });

  it('shows outgoing requests with cancellation only', () => {
    configureQueries({ requests: [outgoingRequest] });

    const markup = renderCommunity('/community?tab=requests&direction=outgoing');

    expect(markup).toContain('Request Sender');
    expect(markup).toContain('Cancel request');
    expect(markup).not.toContain('Accept');
    expect(markup).not.toContain('Reject');
  });

  it('does not request private lists for guests and offers login', () => {
    vi.mocked(useAuth).mockReturnValue({ user: null } as never);

    const markup = renderCommunity('/community?tab=friends');

    expect(markup).toContain('Log in to manage your friendship requests and friends.');
    expect(markup).toContain('Log in');
    expect(markup).not.toContain('Request Sender');
    expect(markup).not.toContain('My Friend');
    expect(useFriendRequests).toHaveBeenCalledWith('incoming', false);
    expect(useProfileFriends).toHaveBeenCalledWith(undefined, false);
  });

  it('shows empty and error states for friendship lists', () => {
    configureQueries({ friends: [], friendStatus: 'success' });
    const emptyMarkup = renderCommunity('/community?tab=friends');
    configureQueries({ friendStatus: 'error' });
    const errorMarkup = renderCommunity('/community?tab=friends');

    expect(emptyMarkup).toContain('No friends yet.');
    expect(errorMarkup).toContain('Couldn&#x27;t load your friends.');
  });
});
