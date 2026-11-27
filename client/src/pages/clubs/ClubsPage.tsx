import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, LockKeyhole } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadMoreButton } from '../../components/common/LoadMoreButton';
import { LoadingState } from '../../components/common/LoadingState';
import { SearchField } from '../../components/common/SearchField';
import { useAuth } from '../../context/AuthContext';
import { useGenres } from '../../hooks/useGenres';
import { useDiscoverClubs, useMyClubs } from '../../hooks/useClubs';
import { ROUTES } from '../../constants';
import type { ClubSummaryDTO } from '../../types/api';

type ClubsTab = 'discover' | 'mine';

export default function ClubsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const tab: ClubsTab = user && requestedTab === 'mine' ? 'mine' : 'discover';
  const filters = {
    q: searchParams.get('q') ?? '',
    genre: searchParams.get('genre') ?? '',
  };
  const [searchValue, setSearchValue] = useState(filters.q);
  useEffect(() => setSearchValue(filters.q), [filters.q]);

  const discoverQuery = useDiscoverClubs(filters, tab === 'discover');
  const myClubsQuery = useMyClubs(Boolean(user && tab === 'mine'));
  const genresQuery = useGenres();
  const clubs = tab === 'discover'
    ? (discoverQuery.data?.pages.flatMap((page) => page.items) ?? [])
        .filter((club) => club.visibility === 'PUBLIC')
    : myClubsQuery.data ?? [];
  const query = tab === 'discover' ? discoverQuery : myClubsQuery;

  function updateParams(patch: { tab?: ClubsTab; q?: string; genre?: string }) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (patch.tab !== undefined) {
        if (patch.tab === 'discover') next.delete('tab');
        else next.set('tab', patch.tab);
      }
      for (const key of ['q', 'genre'] as const) {
        if (patch[key] === undefined) continue;
        if (patch[key]) next.set(key, patch[key]);
        else next.delete(key);
      }
      return next;
    }, { replace: true });
  }

  function clearFilters() {
    setSearchValue('');
    updateParams({ q: '', genre: '' });
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl text-[var(--text-main)]">Book Clubs</h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Find readers to share your next chapter with.
          </p>
        </div>
        {user && (
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={ROUTES.CLUB_REQUESTS}
              className="btn-outline inline-flex h-10 items-center justify-center rounded-md px-4 text-sm font-medium"
            >
              Invitations & requests
            </Link>
            <Link
              to={ROUTES.CLUBS_NEW}
              className="btn-primary inline-flex h-10 items-center justify-center rounded-md px-5 text-sm font-medium"
            >
              Create a club
            </Link>
          </div>
        )}
      </header>

      <div role="tablist" aria-label="Book club sections" className="mb-6 flex border-b border-[var(--border)]">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'discover'}
          onClick={() => updateParams({ tab: 'discover' })}
          className={tabClass(tab === 'discover')}
        >
          Discover Clubs
        </button>
        {user && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'mine'}
            onClick={() => updateParams({ tab: 'mine' })}
            className={tabClass(tab === 'mine')}
          >
            My Clubs
          </button>
        )}
      </div>

      {tab === 'discover' && (
        <section aria-label="Discover public clubs">
          <div className="mb-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_15rem]">
            <SearchField
              value={searchValue}
              onChange={setSearchValue}
              onSearch={(q) => updateParams({ q })}
              placeholder="Search clubs by name"
              aria-label="Search book clubs"
            />
            <label className="flex flex-col gap-1">
              <span className="text-xs text-[var(--text-muted)]">Genre</span>
              <select
                aria-label="Filter clubs by genre"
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
          </div>
          {genresQuery.isError && (
            <p role="alert" className="mb-4 text-sm text-[var(--error-text)]">
              Couldn't load genre filters.{' '}
              <button type="button" className="underline" onClick={() => void genresQuery.refetch()}>
                Try again
              </button>
            </p>
          )}
          {(filters.q || filters.genre) && (
            <div className="mb-4 flex justify-end">
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs text-[var(--text-muted)] underline hover:text-[var(--primary)]"
              >
                Clear filters
              </button>
            </div>
          )}
        </section>
      )}

      {query.isPending ? (
        <LoadingState label={tab === 'discover' ? 'Loading public clubs…' : 'Loading your clubs…'} />
      ) : query.isError ? (
        <ErrorState
          message={tab === 'discover' ? "Couldn't load public clubs." : "Couldn't load your clubs."}
          onRetry={() => void query.refetch()}
        />
      ) : clubs.length === 0 ? (
        <EmptyState
          title={tab === 'discover' ? 'No public clubs found.' : 'You haven’t joined a club yet.'}
          description={
            tab === 'discover'
              ? 'Try another search or genre, or check back later.'
              : 'Explore public clubs and find a reading circle that feels right.'
          }
          action={tab === 'mine' ? (
            <Button variant="outline" onClick={() => updateParams({ tab: 'discover' })}>
              Discover clubs
            </Button>
          ) : undefined}
        />
      ) : (
        <>
          <ul aria-label={tab === 'discover' ? 'Public book clubs' : 'Your book clubs'} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {clubs.map((club) => (
              <li key={club.id}>
                <ClubCard club={club} />
              </li>
            ))}
          </ul>
          {tab === 'discover' && (
            <LoadMoreButton
              onLoadMore={() => { void discoverQuery.fetchNextPage(); }}
              isLoading={discoverQuery.isFetchingNextPage}
              hasMore={Boolean(discoverQuery.hasNextPage) && !discoverQuery.isFetchNextPageError}
              label="Load more clubs"
            />
          )}
          {tab === 'discover' && discoverQuery.isFetchNextPageError && (
            <ErrorState
              message="Couldn't load more clubs."
              onRetry={() => void discoverQuery.fetchNextPage()}
              className="py-6"
            />
          )}
        </>
      )}
    </div>
  );
}

function ClubCard({ club }: { club: ClubSummaryDTO }) {
  return (
    <article className="card flex h-full flex-col overflow-hidden">
      <Link to={ROUTES.CLUB(club.id)} className="group flex h-full flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--primary)]">
        {club.coverUrl ? (
          <img src={club.coverUrl} alt="" className="h-40 w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-40 items-center justify-center bg-[var(--surface-elevated)] text-[var(--secondary-text)]">
            <BookOpen size={34} aria-hidden="true" />
          </div>
        )}
        <div className="flex flex-1 flex-col p-4">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-serif text-xl text-[var(--text-main)] group-hover:text-[var(--primary)]">
              {club.name}
            </h2>
            {club.visibility === 'PRIVATE' && (
              <LockKeyhole size={16} aria-label="Private club" className="mt-1 shrink-0 text-[var(--text-muted)]" />
            )}
          </div>
          <p className="mt-2 line-clamp-3 text-sm text-[var(--text-muted)]">{club.description}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {club.visibility === 'PUBLIC' && (
              <Badge variant="muted">
                {club.membershipPolicy === 'OPEN' ? 'Open to join' : 'Approval required'}
              </Badge>
            )}
            {club.myRole && <Badge variant="primary">{club.myRole === 'OWNER' ? 'Owner' : 'Member'}</Badge>}
            <Badge variant="default">{club.memberCount} {club.memberCount === 1 ? 'member' : 'members'}</Badge>
          </div>
          {club.interests.length > 0 && (
            <ul aria-label={`${club.name} genres`} className="mt-4 flex flex-wrap gap-1.5">
              {club.interests.map((genre) => (
                <li key={genre.id}>
                  <Badge variant="muted">{genre.name}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Link>
    </article>
  );
}

function tabClass(selected: boolean) {
  return [
    'border-b-2 px-4 py-3 text-sm font-medium transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]',
    selected
      ? 'border-[var(--primary)] text-[var(--primary)]'
      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]',
  ].join(' ');
}
