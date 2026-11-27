import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import type { ReactNode } from 'react';
import { BookCover } from './BookCover';
import { MethodChips } from './MethodChips';
import { AvailabilityBadge } from './AvailabilityBadge';
import { ROUTES } from '../../constants';
import type { ListingSummaryDTO } from '../../types/api';

interface ShelfBookProps {
  listing: ListingSummaryDTO;
  coverWidth?: number;
  actions?: ReactNode;
}

/**
 * One book standing on the shelf.
 * Cover is the primary tap target. Metadata sits below.
 * Unavailable books are de-emphasised but remain clickable.
 */
export function ShelfBook({ listing, coverWidth = 120, actions }: ShelfBookProps) {
  const isAvailable = listing.availability === 'AVAILABLE';

  return (
    <li className={clsx('flex flex-col gap-2', !isAvailable && 'opacity-70')}>
      <Link
        to={ROUTES.LISTING(listing.id)}
        className={clsx(
          'block rounded-sm focus-visible:outline-none',
          'focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2'
        )}
        aria-label={`${listing.title} by ${listing.author}`}
      >
        <BookCover
          src={listing.coverThumbUrl}
          title={listing.title}
          author={listing.author}
          width={coverWidth}
          interactive
        />
      </Link>

      {/* Metadata below the cover */}
      <div className="flex flex-col gap-1" style={{ width: coverWidth }}>
        <Link
          to={ROUTES.LISTING(listing.id)}
          tabIndex={-1}
          aria-hidden="true"
          className="block"
        >
          <p className="font-serif text-xs leading-tight text-[var(--text-main)] line-clamp-2 hover:text-[var(--primary)] transition-colors">
            {listing.title}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
            {listing.author}
          </p>
        </Link>

        <MethodChips methods={listing.methods} size="sm" />

        {!isAvailable && (
          <AvailabilityBadge available={false} className="mt-0.5" />
        )}
        {actions}
      </div>
    </li>
  );
}
