import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X } from 'lucide-react';
import { clsx } from 'clsx';
import { useListingSearch, flattenListings } from '../../hooks/useListings';
import { useGenres } from '../../hooks/useGenres';
import { Shelf } from '../../components/common/Shelf';
import { SearchField } from '../../components/common/SearchField';
import { LoadMoreButton } from '../../components/common/LoadMoreButton';
import { Button } from '../../components/ui/Button';

// ── URL-state helpers ─────────────────────────────────────────────────────────
function useExploreFilters() {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = {
    q:            searchParams.get('q') || '',
    genre:        searchParams.get('genre') || '',
    author:       searchParams.get('author') || '',
    country:      (searchParams.get('country') || '').toUpperCase(),
    city:         searchParams.get('city') || '',
    availability: (searchParams.get('availability') || '') as '' | 'AVAILABLE' | 'UNAVAILABLE',
    method:       searchParams.get('method') || '',
    sort:         (searchParams.get('sort') || 'newest') as 'newest' | 'title',
  };

  const setFilters = useCallback(
    (patch: Partial<typeof filters>) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(patch).forEach(([k, v]) => {
          if (v) next.set(k, v as string);
          else next.delete(k);
        });
        if (patch.country === '') next.delete('city');
        return next;
      }, { replace: true });
    },
    [setSearchParams]
  );

  const clearFilters = useCallback(() => {
    setSearchParams({}, { replace: true });
  }, [setSearchParams]);

  const hasActiveFilters = !!(
    filters.q || filters.genre || filters.author ||
    filters.country || filters.city || filters.availability || filters.method ||
    filters.sort !== 'newest'
  );

  return { filters, setFilters, clearFilters, hasActiveFilters };
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function ExplorePage() {
  const { filters, setFilters, clearFilters, hasActiveFilters } = useExploreFilters();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const { data: genresData } = useGenres();
  const genres = genresData ?? [];

  // Build query params (omit empty strings)
  const queryParams = {
    ...(filters.q           && { q: filters.q }),
    ...(filters.genre       && { genre: filters.genre }),
    ...(filters.author      && { author: filters.author }),
    ...(filters.country.match(/^[A-Z]{2}$/) && { country: filters.country }),
    ...(filters.country.match(/^[A-Z]{2}$/) && filters.city && { city: filters.city }),
    ...(filters.availability && { availability: filters.availability as 'AVAILABLE' | 'UNAVAILABLE' }),
    ...(filters.method      && { method: filters.method }),
    sort: filters.sort,
  };

  const {
    data,
    status,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch,
  } = useListingSearch(queryParams);

  const listings = flattenListings(data);

  function handleSearch(q: string) {
    setFilters({ q });
  }

  const shelfStatus =
    status === 'pending'  ? 'loading' :
    status === 'error'    ? 'error'   : 'success';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Page title */}
      <h1 className="font-serif text-3xl text-[var(--text-main)] mb-8">Explore books</h1>

      {/* Search */}
      <div className="mb-6">
        <SearchField
          value={filters.q}
          onChange={(v) => setFilters({ q: v })}
          onSearch={handleSearch}
          size="md"
          className="max-w-xl"
        />
      </div>

      {/* Genre chips — horizontally scrollable row */}
      <div
        className="flex gap-2 overflow-x-auto pb-1 mb-4 scrollbar-hide"
        role="list"
        aria-label="Filter by genre"
      >
        <GenreChip
          label="All genres"
          active={!filters.genre}
          onClick={() => setFilters({ genre: '' })}
        />
        {genres.map((g) => (
          <GenreChip
            key={g.id}
            label={g.name}
            active={filters.genre === g.slug}
            onClick={() => setFilters({ genre: filters.genre === g.slug ? '' : g.slug })}
          />
        ))}
      </div>

      {/* Filter bar */}
      <div className="flex items-center gap-3 mb-2 flex-wrap">
        {/* Toggle filter panel on mobile */}
        <Button
          variant="outline"
          size="sm"
          onClick={() => setFiltersOpen((v) => !v)}
          className="sm:hidden"
          aria-expanded={filtersOpen}
          aria-controls="filter-panel"
        >
          <SlidersHorizontal size={14} aria-hidden="true" />
          Filters
          {hasActiveFilters && (
            <span className="ml-1 w-4 h-4 rounded-full bg-[var(--primary)] text-[var(--background)] text-[10px] flex items-center justify-center">
              •
            </span>
          )}
        </Button>

        {/* Desktop inline filters */}
        <div className="hidden sm:flex items-center gap-3 flex-wrap" id="filter-panel">
            <FilterControls filters={filters} setFilters={setFilters} />
        </div>

        {hasActiveFilters && (
          <button
            onClick={clearFilters}
            className="flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--primary)] transition-colors"
          >
            <X size={12} aria-hidden="true" />
            Clear filters
          </button>
        )}
      </div>

      {/* Mobile filter panel */}
      {filtersOpen && (
        <div
          id="filter-panel"
          className="sm:hidden card p-4 mb-4 flex flex-col gap-3"
        >
          <FilterControls filters={filters} setFilters={setFilters} />
        </div>
      )}

      {/* Result count hint */}
      {status === 'success' && (
        <p className="text-xs text-[var(--secondary-text)] mb-4">
          {listings.length === 0
            ? 'No books match these filters.'
            : `Showing ${listings.length} book${listings.length === 1 ? '' : 's'}`}
        </p>
      )}

      {/* Shelf */}
      <Shelf
        listings={listings}
        status={shelfStatus}
        onRetry={refetch}
        emptyTitle="No books match these filters."
        emptyDescription="Try adjusting or clearing your filters."
        emptyAction={
          hasActiveFilters ? (
            <Button variant="outline" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
        aria-label="Explore results"
      />

      {/* Pagination */}
      <LoadMoreButton
        hasMore={!!hasNextPage}
        isLoading={isFetchingNextPage}
        onLoadMore={() => fetchNextPage()}
      />
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function GenreChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      role="listitem"
      onClick={onClick}
      aria-pressed={active}
      className={clsx(
        'shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap',
        active
          ? 'bg-[var(--primary)] text-[var(--background)]'
          : 'bg-[var(--surface-elevated)] text-[var(--text-muted)] border border-[var(--border-strong)] hover:border-[var(--primary)] hover:text-[var(--primary)]'
      )}
    >
      {label}
    </button>
  );
}

type Filters = ReturnType<typeof useExploreFilters>['filters'];
type SetFilters = ReturnType<typeof useExploreFilters>['setFilters'];

function FilterControls({
  filters,
  setFilters,
}: {
  filters: Filters;
  setFilters: SetFilters;
}) {
  return (
    <>
      {/* Author */}
      <div className="flex flex-col gap-1">
        <label htmlFor="filter-author" className="text-xs text-[var(--text-muted)]">
          Author
        </label>
        <input
          id="filter-author"
          type="text"
          value={filters.author}
          onChange={(e) => setFilters({ author: e.target.value })}
          placeholder="Author name"
          className="input-base h-8 px-2.5 text-xs w-36"
        />
      </div>

      {/* Sharing method */}
      <div className="flex flex-col gap-1">
        <label htmlFor="filter-country" className="text-xs text-[var(--text-muted)]">
          Country code
        </label>
        <input
          id="filter-country"
          type="text"
          value={filters.country}
          onChange={(e) => {
            const country = e.target.value.toUpperCase().slice(0, 2);
            setFilters({ country, city: '' });
          }}
          placeholder="e.g. US"
          maxLength={2}
          autoComplete="country"
          className="input-base h-8 px-2.5 text-xs w-24"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="filter-city" className="text-xs text-[var(--text-muted)]">
          City
        </label>
        <input
          id="filter-city"
          type="text"
          value={filters.city}
          onChange={(e) => setFilters({ city: e.target.value })}
          placeholder={filters.country ? 'City name' : 'Choose a country first'}
          disabled={!/^[A-Z]{2}$/.test(filters.country)}
          className="input-base h-8 px-2.5 text-xs w-36"
        />
      </div>

      {/* Sharing method */}
      <div className="flex flex-col gap-1">
        <label htmlFor="filter-method" className="text-xs text-[var(--text-muted)]">
          Sharing method
        </label>
        <select
          id="filter-method"
          value={filters.method}
          onChange={(e) => setFilters({ method: e.target.value })}
          className="input-base h-8 px-2 text-xs"
        >
          <option value="">Any method</option>
          <option value="BORROW">Borrow</option>
          <option value="SWAP">Swap</option>
          <option value="SELL">Sell</option>
          <option value="RENT">Rent</option>
        </select>
      </div>

      {/* Availability */}
      <div className="flex flex-col gap-1">
        <label htmlFor="filter-availability" className="text-xs text-[var(--text-muted)]">
          Availability
        </label>
        <select
          id="filter-availability"
          value={filters.availability}
          onChange={(e) => setFilters({ availability: e.target.value as '' | 'AVAILABLE' | 'UNAVAILABLE' })}
          className="input-base h-8 px-2 text-xs"
        >
          <option value="">Any</option>
          <option value="AVAILABLE">Available</option>
          <option value="UNAVAILABLE">Unavailable</option>
        </select>
      </div>

      {/* Sort */}
      <div className="flex flex-col gap-1">
        <label htmlFor="filter-sort" className="text-xs text-[var(--text-muted)]">
          Sort
        </label>
        <select
          id="filter-sort"
          value={filters.sort}
          onChange={(e) => setFilters({ sort: e.target.value as 'newest' | 'title' })}
          className="input-base h-8 px-2 text-xs"
        >
          <option value="newest">Newest</option>
          <option value="title">Title A–Z</option>
        </select>
      </div>
    </>
  );
}
