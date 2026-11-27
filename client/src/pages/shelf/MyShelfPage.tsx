import { Link } from 'react-router-dom';
import { Shelf } from '../../components/common/Shelf';
import { ROUTES } from '../../constants';
import { useMyListings, useSetAvailability } from '../../hooks/useListings';
import type { ListingSummaryDTO } from '../../types/api';
import { getErrorMessage } from '../../lib/errors';
import { useToast } from '../../components/ui/Toast';

export default function MyShelfPage() {
  const { data: listings = [], status, refetch } = useMyListings();
  const setAvailability = useSetAvailability();
  const toast = useToast();
  const shelfStatus = status === 'pending' ? 'loading' : status;

  async function toggleAvailability(listing: ListingSummaryDTO, available: boolean) {
    try {
      await setAvailability.mutateAsync({
        id: listing.id,
        availability: available ? 'AVAILABLE' : 'UNAVAILABLE',
      });
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  function renderActions(listing: ListingSummaryDTO) {
    return (
      <div className="flex flex-col gap-1 mt-1">
        <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
          <input
            type="checkbox"
            role="switch"
            aria-label={`Mark ${listing.title} ${listing.availability === 'AVAILABLE' ? 'unavailable' : 'available'}`}
            checked={listing.availability === 'AVAILABLE'}
            disabled={setAvailability.isPending}
            onChange={(event) => toggleAvailability(listing, event.target.checked)}
            className="accent-[var(--primary)]"
          />
          Available
        </label>
        <Link
          to={ROUTES.SHELF_EDIT(listing.id)}
          className="text-[11px] text-[var(--text-muted)] hover:text-[var(--primary)]"
        >
          Edit listing
        </Link>
        {(listing.pendingRequestCount ?? 0) > 0 && (
          <Link
            to={`${ROUTES.REQUESTS}?listingId=${encodeURIComponent(listing.id)}`}
            className="text-[11px] text-[var(--primary)] hover:underline"
          >
            {listing.pendingRequestCount} pending request
            {listing.pendingRequestCount === 1 ? '' : 's'}
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="font-serif text-3xl text-[var(--text-main)]">My Shelf</h1>
          <p className="text-sm text-[var(--text-muted)] mt-2">
            Books you&apos;re offering to share with other readers.
          </p>
        </div>
        <Link
          to={ROUTES.SHELF_NEW}
          className="btn-primary h-10 px-5 rounded-md inline-flex items-center justify-center text-sm"
        >
          List a book
        </Link>
      </header>

      <Shelf
        listings={listings}
        status={shelfStatus}
        onRetry={refetch}
        emptyTitle="You haven't listed a book yet."
        emptyDescription="Add a book to your shelf when you're ready to share it."
        emptyAction={
          <Link
            to={ROUTES.SHELF_NEW}
            className="btn-primary h-10 px-5 rounded-md inline-flex items-center justify-center text-sm"
          >
            List a book
          </Link>
        }
        renderBookActions={renderActions}
        aria-label="Your listed books"
      />

      <p className="mt-8 text-sm text-[var(--text-muted)]">
        Your personal collection is separate from listings.{' '}
        <Link
          to="/settings?tab=collection"
          className="text-[var(--primary)] hover:underline"
        >
          Manage your collection
        </Link>
      </p>
    </div>
  );
}
