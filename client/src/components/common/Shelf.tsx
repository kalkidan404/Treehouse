import { clsx } from 'clsx';
import { Skeleton } from '../ui/Skeleton';
import { ShelfBook } from './ShelfBook';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import type { ListingSummaryDTO } from '../../types/api';

// ── Layout constants ──────────────────────────────────────────────────────────
// Minimum cover width from spec: 120px (two per row at 360px viewport).
// Gap between books on the shelf.
const COVER_WIDTH = 128;
const GAP = 16;

interface ShelfProps {
  listings: ListingSummaryDTO[];
  status: 'idle' | 'loading' | 'error' | 'success';
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  renderBookActions?: (listing: ListingSummaryDTO) => React.ReactNode;
  /** Number of skeleton covers to show while loading */
  skeletonCount?: number;
  className?: string;
  'aria-label'?: string;
}

/**
 * The signature Treehouse wooden bookshelf component.
 *
 * Layout: books stand on a wooden ledge. The ledge is purely decorative
 * (pointer-events: none, aria-hidden). Books wrap into multiple rows at
 * narrow widths; each row gets its own ledge.
 *
 * Accessibility: `<ul>` of `<li>` items; focus ring on each cover.
 * Reduced-motion: hover transitions are suppressed via CSS media query.
 */
export function Shelf({
  listings,
  status,
  onRetry,
  emptyTitle = 'No books here yet.',
  emptyDescription,
  emptyAction,
  renderBookActions,
  skeletonCount = 6,
  className,
  'aria-label': ariaLabel,
}: ShelfProps) {
  if (status === 'loading') {
    return (
      <ShelfContainer className={className} ariaLabel={ariaLabel ?? 'Loading books'} ariaLive>
        <ShelfRow>
          {Array.from({ length: skeletonCount }).map((_, i) => (
            <SkeletonBook key={i} />
          ))}
        </ShelfRow>
      </ShelfContainer>
    );
  }

  if (status === 'error') {
    return (
      <div className={clsx('py-8', className)}>
        <ErrorState message="Couldn't load these books." onRetry={onRetry} />
      </div>
    );
  }

  if (status === 'success' && listings.length === 0) {
    return (
      <div className={clsx('py-4', className)}>
        <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
      </div>
    );
  }

  return (
    <ShelfContainer className={className} ariaLabel={ariaLabel ?? 'Book shelf'}>
      <ShelfRow>
        {listings.map((listing) => (
          <ShelfBook
            key={listing.id}
            listing={listing}
            coverWidth={COVER_WIDTH}
            actions={renderBookActions?.(listing)}
          />
        ))}
      </ShelfRow>
    </ShelfContainer>
  );
}

// ── Internal layout pieces ────────────────────────────────────────────────────

function ShelfContainer({
  children,
  className,
  ariaLabel,
  ariaLive,
}: {
  children: React.ReactNode;
  className?: string;
  ariaLabel: string;
  ariaLive?: boolean;
}) {
  return (
    <div
      className={clsx('w-full', className)}
      aria-label={ariaLabel}
      aria-live={ariaLive ? 'polite' : undefined}
      aria-atomic={ariaLive ? 'true' : undefined}
    >
      {children}
    </div>
  );
}

function ShelfRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative">
      {/* Books */}
      <ul
        className="flex flex-wrap pb-5"
        style={{ gap: GAP }}
        role="list"
      >
        {children}
      </ul>

      {/* Wooden ledge — purely decorative, sits behind the books visually */}
      <div
        aria-hidden="true"
        className="absolute bottom-0 left-0 right-0 h-[14px] wood-shelf-plank pointer-events-none"
        style={{ zIndex: 0 }}
      />
    </div>
  );
}

function SkeletonBook() {
  return (
    <li className="flex flex-col gap-2" style={{ width: COVER_WIDTH }}>
      {/* Cover skeleton: 2:3 ratio */}
      <Skeleton
        className="rounded-sm"
        style={{ width: COVER_WIDTH, height: Math.round(COVER_WIDTH * 1.5) } as React.CSSProperties}
        aria-label="Loading book cover"
      />
      {/* Title lines */}
      <Skeleton className="h-3 w-full rounded" />
      <Skeleton className="h-3 w-3/4 rounded" />
      {/* Method chips */}
      <Skeleton className="h-4 w-16 rounded" />
    </li>
  );
}
