import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AuthModal } from '../../components/common/AuthModal';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadingState } from '../../components/common/LoadingState';
import { LoadMoreButton } from '../../components/common/LoadMoreButton';
import { RelationshipButton } from '../../components/common/RelationshipButton';
import { SearchField } from '../../components/common/SearchField';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';
import { ROUTES } from '../../constants';
import {
  useAcceptFriendRequest,
  useCancelFriendRequest,
  useFriendRequests,
  useRejectFriendRequest,
  useReaders,
  flattenReaders,
} from '../../hooks/useFriends';
import { useGenres } from '../../hooks/useGenres';
import { useProfileFriends } from '../../hooks/useProfile';
import { getErrorMessage } from '../../lib/errors';
import { shortDate } from '../../lib/format';
import type { FriendshipDTO, FriendshipRequestDTO, PublicProfileDTO } from '../../types/api';

type CommunityTab = 'readers' | 'friends' | 'requests';
type RequestDirection = 'incoming' | 'outgoing';

export default function CommunityPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const requestedTab = searchParams.get('tab');
  const tab: CommunityTab =
    requestedTab === 'readers' || requestedTab === 'requests' || requestedTab === 'friends'
      ? requestedTab
      : user
        ? 'friends'
        : 'readers';
  const direction: RequestDirection =
    searchParams.get('direction') === 'outgoing' ? 'outgoing' : 'incoming';
  const filters = {
    q: searchParams.get('q') ?? '',
    genre: searchParams.get('genre') ?? '',
    country: (searchParams.get('country') ?? '').toUpperCase(),
  };
  const [searchValue, setSearchValue] = useState(filters.q);
  const [countryValue, setCountryValue] = useState(filters.country);
  useEffect(() => setSearchValue(filters.q), [filters.q]);
  useEffect(() => setCountryValue(filters.country), [filters.country]);

  const readersQuery = useReaders(
    {
      q: filters.q,
      genre: filters.genre,
      country: /^[A-Z]{2}$/.test(filters.country) ? filters.country : undefined,
    },
    tab === 'readers'
  );
  const readers = flattenReaders(readersQuery.data);
  const genresQuery = useGenres();
  const requestQuery = useFriendRequests(direction, Boolean(user && tab === 'requests'));
  const friendsQuery = useProfileFriends(user?.username, Boolean(user && tab === 'friends'));
  const acceptRequest = useAcceptFriendRequest();
  const rejectRequest = useRejectFriendRequest();
  const cancelRequest = useCancelFriendRequest();
  const toast = useToast();
  const actionPending =
    acceptRequest.isPending || rejectRequest.isPending || cancelRequest.isPending;

  function updateParams(
    patch: {
      tab?: CommunityTab;
      direction?: RequestDirection;
      q?: string;
      genre?: string;
      country?: string;
    }
  ) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (patch.tab !== undefined) next.set('tab', patch.tab);
      if (patch.direction !== undefined) {
        if (patch.direction === 'incoming') next.delete('direction');
        else next.set('direction', patch.direction);
      }
      for (const key of ['q', 'genre', 'country'] as const) {
        if (patch[key] === undefined) continue;
        if (patch[key]) next.set(key, patch[key]);
        else next.delete(key);
      }
      return next;
    }, { replace: true });
  }

  function clearReaderFilters() {
    setSearchValue('');
    setCountryValue('');
    updateParams({ q: '', genre: '', country: '' });
  }

  async function handleAccept(requestId: string) {
    try {
      await acceptRequest.mutateAsync(requestId);
      toast.success("You're now friends.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  async function handleReject(requestId: string) {
    try {
      await rejectRequest.mutateAsync(requestId);
      toast.success('Friend request declined.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  async function handleCancel(requestId: string) {
    try {
      await cancelRequest.mutateAsync(requestId);
      toast.success('Friend request cancelled.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <header className="mb-7">
        <h1 className="font-serif text-3xl text-[var(--text-main)]">Community</h1>
        <p className="text-sm text-[var(--text-muted)] mt-2">
          Discover readers, manage friendship requests, and keep up with your friends.
        </p>
      </header>

      <div role="tablist" aria-label="Community sections" className="flex border-b border-[var(--border)] mb-6">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'readers'}
          onClick={() => updateParams({ tab: 'readers' })}
          className={tabClass(tab === 'readers')}
        >
          Readers
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'friends'}
          onClick={() => updateParams({ tab: 'friends' })}
          className={tabClass(tab === 'friends')}
        >
          Friends
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'requests'}
          onClick={() => updateParams({ tab: 'requests' })}
          className={tabClass(tab === 'requests')}
        >
          Requests
        </button>
      </div>

      {tab === 'readers' ? (
        <section aria-label="Readers directory">
          <div className="mb-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_12rem]">
            <SearchField
              value={searchValue}
              onChange={setSearchValue}
              onSearch={(q) => updateParams({ q })}
              placeholder="Search readers by name or username"
              aria-label="Search readers"
            />
            <label className="flex flex-col gap-1">
              <span className="text-xs text-[var(--text-muted)]">Genre</span>
              <select
                aria-label="Filter readers by genre"
                value={filters.genre}
                onChange={(event) => updateParams({ genre: event.target.value })}
                disabled={genresQuery.isPending}
                className="input-base h-10 px-3 text-sm"
              >
                <option value="">{genresQuery.isPending ? 'Loading genres…' : 'All genres'}</option>
                {(genresQuery.data ?? []).map((genre) => (
                  <option key={genre.id} value={genre.slug}>{genre.name}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs text-[var(--text-muted)]">Country</span>
              <input
                type="text"
                aria-label="Filter readers by country code"
                value={countryValue}
                onChange={(event) => {
                  const value = event.target.value.replace(/[^a-z]/gi, '').slice(0, 2).toUpperCase();
                  setCountryValue(value);
                  updateParams({ country: value.length === 2 ? value : '' });
                }}
                placeholder="Any country"
                maxLength={2}
                autoComplete="off"
                className="input-base h-10 px-3 text-sm uppercase"
              />
              <span className="text-xs text-[var(--text-muted)]">Enter a 2-letter country code.</span>
            </label>
          </div>
          {genresQuery.status === 'error' && (
            <p role="alert" className="mb-4 text-sm text-[var(--error-text)]">
              Couldn’t load genre filters.{' '}
              <button type="button" className="underline" onClick={() => genresQuery.refetch()}>
                Try again
              </button>
            </p>
          )}
          {(filters.q || filters.genre || filters.country) && (
            <div className="mb-4 flex justify-end">
              <button
                type="button"
                onClick={clearReaderFilters}
                className="text-xs text-[var(--text-muted)] underline hover:text-[var(--primary)]"
              >
                Clear filters
              </button>
            </div>
          )}
          {readersQuery.status === 'pending' ? (
            <LoadingState label="Loading readers…" />
          ) : readersQuery.status === 'error' ? (
            <ErrorState message="Couldn't load readers." onRetry={readersQuery.refetch} />
          ) : readers.length === 0 ? (
            <EmptyState
              title="No readers found."
              description="Try changing your search or filters."
            />
          ) : (
            <>
              <ul className="grid gap-4 sm:grid-cols-2" aria-label="Public readers">
                {readers.map((reader) => (
                  <li key={reader.id}>
                    <ReaderCard reader={reader} />
                  </li>
                ))}
              </ul>
              <LoadMoreButton
                hasMore={Boolean(readersQuery.hasNextPage)}
                isLoading={readersQuery.isFetchingNextPage}
                onLoadMore={() => void readersQuery.fetchNextPage()}
                label="Load more readers"
              />
            </>
          )}
        </section>
      ) : tab === 'friends' ? !user ? (
        <LoginPrompt onLogin={() => setAuthModalOpen(true)} />
      ) : (
        friendsQuery.status === 'pending' ? (
          <LoadingState label="Loading friends…" />
        ) : friendsQuery.status === 'error' ? (
          <ErrorState message="Couldn't load your friends." onRetry={friendsQuery.refetch} />
        ) : (friendsQuery.data?.length ?? 0) === 0 ? (
          <EmptyState
            title="No friends yet."
            description="Visit a reader’s profile to send a friendship request."
          />
        ) : (
          <FriendList friends={friendsQuery.data ?? []} />
        )
      ) : !user ? (
        <LoginPrompt onLogin={() => setAuthModalOpen(true)} />
      ) : (
        <section aria-label={direction === 'incoming' ? 'Incoming friend requests' : 'Outgoing friend requests'}>
          <div className="flex gap-2 mb-5">
            <Button
              variant={direction === 'incoming' ? 'primary' : 'outline'}
              size="sm"
              aria-pressed={direction === 'incoming'}
              onClick={() => updateParams({ direction: 'incoming' })}
            >
              Received
            </Button>
            <Button
              variant={direction === 'outgoing' ? 'primary' : 'outline'}
              size="sm"
              aria-pressed={direction === 'outgoing'}
              onClick={() => updateParams({ direction: 'outgoing' })}
            >
              Sent
            </Button>
          </div>
          {requestQuery.status === 'pending' ? (
            <LoadingState label="Loading friend requests…" />
          ) : requestQuery.status === 'error' ? (
            <ErrorState message="Couldn't load friend requests." onRetry={requestQuery.refetch} />
          ) : (requestQuery.data?.length ?? 0) === 0 ? (
            <EmptyState
              title={direction === 'incoming' ? 'No requests received.' : 'No requests sent.'}
              description={
                direction === 'incoming'
                  ? 'New friendship requests will appear here.'
                  : 'Friendship requests you send will appear here.'
              }
            />
          ) : (
            <ul className="flex flex-col gap-3">
              {requestQuery.data?.map((friendRequest) => (
                <li key={friendRequest.id}>
                  <FriendRequestCard
                    request={friendRequest}
                    direction={direction}
                    actionPending={actionPending}
                    pendingRequestId={
                      acceptRequest.isPending
                        ? acceptRequest.variables
                        : rejectRequest.isPending
                          ? rejectRequest.variables
                          : cancelRequest.isPending
                            ? cancelRequest.variables
                            : undefined
                    }
                    pendingAction={
                      acceptRequest.isPending
                        ? 'accept'
                        : rejectRequest.isPending
                          ? 'reject'
                          : cancelRequest.isPending
                            ? 'cancel'
                            : undefined
                    }
                    onAccept={() => handleAccept(friendRequest.id)}
                    onReject={() => handleReject(friendRequest.id)}
                    onCancel={() => handleCancel(friendRequest.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}

function LoginPrompt({ onLogin }: { onLogin: () => void }) {
  return (
    <div className="card p-6 sm:p-8">
      <h2 className="font-serif text-xl text-[var(--text-main)]">Friends &amp; requests</h2>
      <p className="mt-2 mb-5 text-sm text-[var(--text-muted)]">
        Log in to manage your friendship requests and friends.
      </p>
      <Button variant="primary" onClick={onLogin}>Log in</Button>
    </div>
  );
}

function ReaderCard({ reader }: { reader: PublicProfileDTO }) {
  const location = [reader.city, reader.country].filter(Boolean).join(', ');

  return (
    <article className="card flex h-full flex-col gap-4 p-4 sm:p-5">
      <div className="flex min-w-0 items-center gap-3">
        <Avatar src={reader.avatarUrl} alt={reader.displayName} size="lg" />
        <div className="min-w-0">
          <Link
            to={ROUTES.PROFILE(reader.username)}
            className="block truncate text-sm font-medium text-[var(--text-main)] hover:text-[var(--primary)]"
          >
            {reader.displayName}
          </Link>
          <span className="block truncate text-xs text-[var(--text-muted)]">@{reader.username}</span>
          {location && (
            <span className="block truncate text-xs text-[var(--text-muted)]">{location}</span>
          )}
        </div>
      </div>
      <p className="line-clamp-3 min-h-[3.75rem] text-sm text-[var(--text-muted)]">
        {reader.bio || 'This reader hasn’t added a bio yet.'}
      </p>
      {reader.interests.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label={`${reader.username}’s interests`}>
          {reader.interests.map((interest) => (
            <li
              key={interest.id}
              className="rounded-full bg-[var(--surface-elevated)] px-2.5 py-1 text-xs text-[var(--text-muted)]"
            >
              {interest.name}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-[var(--text-muted)]">No interests listed yet.</p>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
        <Link
          to={ROUTES.PROFILE(reader.username)}
          className="text-sm font-medium text-[var(--primary)] hover:underline"
        >
          View profile
        </Link>
        <RelationshipButton profile={reader} />
      </div>
    </article>
  );
}

function tabClass(isSelected: boolean) {
  return `px-4 py-3 text-sm border-b-2 transition-colors ${
    isSelected
      ? 'border-[var(--primary)] text-[var(--text-main)] font-medium'
      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
  }`;
}

function FriendList({ friends }: { friends: FriendshipDTO[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2" aria-label="Your friends">
      {friends.map(({ id, friend }) => (
        <li key={id}>
          <Link
            to={ROUTES.PROFILE(friend.username)}
            className="card p-4 flex items-center gap-3 hover:border-[var(--border-strong)] transition-colors"
          >
            <Avatar src={friend.avatarUrl} alt={friend.displayName} size="md" />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-[var(--text-main)] truncate">
                {friend.displayName}
              </span>
              <span className="block text-xs text-[var(--text-muted)] truncate">
                @{friend.username}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function FriendRequestCard({
  request,
  direction,
  actionPending,
  pendingRequestId,
  pendingAction,
  onAccept,
  onReject,
  onCancel,
}: {
  request: FriendshipRequestDTO;
  direction: RequestDirection;
  actionPending: boolean;
  pendingRequestId?: string;
  pendingAction?: 'accept' | 'reject' | 'cancel';
  onAccept: () => void;
  onReject: () => void;
  onCancel: () => void;
}) {
  const person = direction === 'incoming' ? request.sender : request.recipient;

  return (
    <article className="card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
      <Link to={ROUTES.PROFILE(person.username)} className="flex items-center gap-3 min-w-0 flex-1">
        <Avatar src={person.avatarUrl} alt={person.displayName} size="md" />
        <span className="min-w-0">
          <span className="block text-sm font-medium text-[var(--text-main)] truncate">
            {person.displayName}
          </span>
          <span className="block text-xs text-[var(--text-muted)] truncate">@{person.username}</span>
        </span>
      </Link>
      <div className="flex flex-col sm:items-end gap-2">
        <span className="text-xs text-[var(--text-muted)]">
          {direction === 'incoming' ? 'Received' : 'Sent'} {shortDate(request.createdAt)}
        </span>
        {direction === 'incoming' ? (
          <div className="flex gap-2">
            <Button
              variant="primary"
              size="sm"
              loading={pendingAction === 'accept' && pendingRequestId === request.id}
              disabled={actionPending && !(pendingAction === 'accept' && pendingRequestId === request.id)}
              onClick={onAccept}
            >
              Accept
            </Button>
            <Button
              variant="outline"
              size="sm"
              loading={pendingAction === 'reject' && pendingRequestId === request.id}
              disabled={actionPending && !(pendingAction === 'reject' && pendingRequestId === request.id)}
              onClick={onReject}
            >
              Reject
            </Button>
          </div>
        ) : (
          <Button
            variant="outline"
            size="sm"
            loading={pendingAction === 'cancel' && pendingRequestId === request.id}
            disabled={actionPending && !(pendingAction === 'cancel' && pendingRequestId === request.id)}
            onClick={onCancel}
          >
            Cancel request
          </Button>
        )}
      </div>
    </article>
  );
}
