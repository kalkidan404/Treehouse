import { useNavigate } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import { clsx } from 'clsx';
import { useHome } from '../../hooks/useHome';
import { useAuth } from '../../context/AuthContext';
import { Shelf } from '../../components/common/Shelf';
import { SearchField } from '../../components/common/SearchField';
import { HeroLibraryIllustration } from '../../components/home/HeroLibraryIllustration';
import { ROUTES } from '../../constants';

// ── Stats counter format ──────────────────────────────────────────────────────
function formatStat(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(n);
}

export default function HomePage() {
  const { data, status, refetch } = useHome();
  const { user } = useAuth();
  const navigate = useNavigate();

  function handleSearch(q: string) {
    if (!q) {
      navigate(ROUTES.EXPLORE);
    } else {
      navigate(`${ROUTES.EXPLORE}?q=${encodeURIComponent(q)}`);
    }
  }

  const stats = data?.stats;
  const showStats = stats && (stats.booksListed > 0 || stats.readers > 0 || stats.clubs > 0);

  // Determine whether each shelf has content (hide empty shelves, per spec)
  const featured = data?.featuredShelf ?? [];
  const arrivals  = data?.newArrivals?.items ?? [];
  const toBorrow  = data?.availableToBorrow ?? [];
  const isLocalized = data?.newArrivals?.localized ?? false;
  const arrivalsHref = isLocalized && user?.country
    ? `${ROUTES.EXPLORE}?sort=newest&country=${encodeURIComponent(user.country)}`
    : `${ROUTES.EXPLORE}?sort=newest`;

  return (
    <div className="flex flex-col">
      {/* ── Hero ────────────────────────────────────────────────────────────── */}
      <section
        className={clsx(
          'relative overflow-hidden',
          'bg-[var(--background)]',
          'py-12 sm:py-16 lg:py-20 px-4 sm:px-6 lg:px-8'
        )}
        aria-labelledby="hero-heading"
      >
        {/* Ambient glow behind the text */}
        <div className="hero-light" aria-hidden="true" />
        {/* Architectural stripes */}
        <div className="hero-stripes absolute inset-0 pointer-events-none" aria-hidden="true" />

        <div className="relative z-10 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12 items-center">
          {/* Left on desktop: Hero copy, search, stats, and CTAs */}
          <div className="min-w-0 order-2 lg:order-1 flex flex-col items-center text-center lg:items-start lg:text-left gap-6">
            {/* Wordmark icon */}
            <div className="flex items-center justify-center w-14 h-14 rounded-full bg-[var(--surface)] border border-[var(--border-strong)] shadow-lamp">
              <BookOpen size={26} className="text-[var(--primary)]" aria-hidden="true" />
            </div>

            {/* Headline */}
            <div className="flex flex-col gap-3">
              <h1
                id="hero-heading"
                className="font-serif text-4xl sm:text-5xl lg:text-6xl text-[var(--text-main)] leading-tight"
              >
                Good books deserve
                <br />
                <span className="text-[var(--primary)]">another chapter.</span>
              </h1>
              <p className="text-base sm:text-lg text-[var(--text-muted)] max-w-lg leading-relaxed">
                Discover books on people's shelves near you. Share yours with readers
                who'll love them.
              </p>
            </div>

            {/* Search */}
            <div className="w-full max-w-lg">
              <SearchField
                onSearch={handleSearch}
                size="lg"
                className="shadow-lamp"
                aria-label="Search books on Treehouse"
              />
            </div>

            {/* Stats — only shown when real data is available */}
            {showStats && (
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-6 sm:gap-10 mt-2">
                {stats.booksListed > 0 && (
                  <StatPill value={formatStat(stats.booksListed)} label="books listed" />
                )}
                {stats.readers > 0 && (
                  <StatPill value={formatStat(stats.readers)} label="readers" />
                )}
                {stats.clubs > 0 && (
                  <StatPill value={formatStat(stats.clubs)} label="book clubs" />
                )}
              </div>
            )}

            {/* Guest CTA */}
            {!user && (
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 mt-2">
                <Link
                  to={ROUTES.REGISTER}
                  className="btn-primary h-10 px-6 rounded-md inline-flex items-center text-sm"
                >
                  Join the library
                </Link>
                <Link
                  to={ROUTES.LOGIN}
                  className="text-sm text-[var(--text-muted)] hover:text-[var(--primary)] transition-colors"
                >
                  Log in
                </Link>
              </div>
            )}
          </div>

          {/* Right on desktop: Book-themed editorial illustration (stacks above text on mobile/tablet) */}
          <div className="min-w-0 w-full order-1 lg:order-2">
            <HeroLibraryIllustration />
          </div>
        </div>
      </section>

      {/* ── Shelves ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-16 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">

        {/* Featured Shelf */}
        {(status !== 'success' || featured.length > 0) && (
          <ShelfSection
            title="Featured Shelf"
            viewAllHref={ROUTES.EXPLORE}
            viewAllLabel="View all books"
          >
            <Shelf
              listings={featured}
              status={status === 'pending' ? 'loading' : status === 'error' ? 'error' : 'success'}
              onRetry={refetch}
              emptyTitle="No books on the shelf yet."
              emptyDescription="Be the first to list one."
              aria-label="Featured Shelf"
            />
          </ShelfSection>
        )}

        {/* New Arrivals */}
        {(status !== 'success' || arrivals.length > 0) && (
          <ShelfSection
            title={isLocalized ? 'New Arrivals in the Neighborhood' : 'New Arrivals'}
            viewAllHref={arrivalsHref}
            viewAllLabel="View newest listings"
          >
            <Shelf
              listings={arrivals}
              status={status === 'pending' ? 'loading' : status === 'error' ? 'error' : 'success'}
              onRetry={refetch}
              emptyTitle="No new arrivals yet."
              aria-label="New arrivals"
            />
          </ShelfSection>
        )}

        {/* Available to Borrow */}
        {(status !== 'success' || toBorrow.length > 0) && (
          <ShelfSection
            title="Available to Borrow"
            viewAllHref={`${ROUTES.EXPLORE}?method=BORROW&availability=AVAILABLE`}
            viewAllLabel="View all books to borrow"
          >
            <Shelf
              listings={toBorrow}
              status={status === 'pending' ? 'loading' : status === 'error' ? 'error' : 'success'}
              onRetry={refetch}
              emptyTitle="No books available to borrow yet."
              aria-label="Available to borrow"
            />
          </ShelfSection>
        )}

        {/* Empty state when all shelves are genuinely empty */}
        {status === 'success' &&
          featured.length === 0 &&
          arrivals.length === 0 &&
          toBorrow.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
              <p className="font-serif text-xl text-[var(--text-main)]">No books yet.</p>
              <p className="text-sm text-[var(--text-muted)]">
                {user ? 'Be the first to list a book.' : 'Join and list the first book.'}
              </p>
              {user ? (
                <Link
                  to={ROUTES.SHELF_NEW}
                  className="btn-primary h-10 px-6 rounded-md inline-flex items-center text-sm"
                >
                  List a book
                </Link>
              ) : (
                <Link
                  to={ROUTES.REGISTER}
                  className="btn-primary h-10 px-6 rounded-md inline-flex items-center text-sm"
                >
                  Join the library
                </Link>
              )}
            </div>
          )}
      </div>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatPill({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className="font-serif text-2xl text-[var(--primary)]">{value}</span>
      <span className="text-xs text-[var(--text-muted)]">{label}</span>
    </div>
  );
}

interface ShelfSectionProps {
  title: string;
  viewAllHref: string;
  viewAllLabel: string;
  children: React.ReactNode;
}

function ShelfSection({ title, viewAllHref, viewAllLabel, children }: ShelfSectionProps) {
  return (
    <section aria-labelledby={`section-${title.replace(/\s+/g, '-').toLowerCase()}`}>
      <div className="flex items-baseline justify-between gap-4 mb-6">
        <h2
          id={`section-${title.replace(/\s+/g, '-').toLowerCase()}`}
          className="font-serif text-2xl text-[var(--text-main)]"
        >
          {title}
        </h2>
        <Link
          to={viewAllHref}
          className="text-sm text-[var(--text-muted)] hover:text-[var(--primary)] transition-colors shrink-0"
          aria-label={viewAllLabel}
        >
          View all →
        </Link>
      </div>
      {children}
    </section>
  );
}
