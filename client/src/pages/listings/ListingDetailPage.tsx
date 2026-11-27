import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Flag } from 'lucide-react';
import { AuthModal } from '../../components/common/AuthModal';
import { AvailabilityBadge } from '../../components/common/AvailabilityBadge';
import { BookCover } from '../../components/common/BookCover';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadingState } from '../../components/common/LoadingState';
import { MethodChips } from '../../components/common/MethodChips';
import { ReportDialog } from '../../components/common/ReportDialog';
import { Button } from '../../components/ui/Button';
import { FormField } from '../../components/ui/FormField';
import { Textarea } from '../../components/ui/Textarea';
import { useAuth } from '../../context/AuthContext';
import { ROUTES } from '../../constants';
import { useCancelBookRequest, useCreateBookRequest, useListing } from '../../hooks/useListings';
import { getErrorMessage } from '../../lib/errors';
import { METHOD_LABELS } from '../../lib/format';
import { useToast } from '../../components/ui/Toast';

type RequestMethod = 'BORROW' | 'SWAP' | 'BUY' | 'RENT';

export default function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const { data: listing, status, refetch } = useListing(id);
  const createRequest = useCreateBookRequest();
  const cancelRequest = useCancelBookRequest();
  const [selectedImage, setSelectedImage] = useState(0);
  const [requestedMethod, setRequestedMethod] = useState<RequestMethod>('BORROW');
  const [note, setNote] = useState('');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const requestMethods = useMemo(
    (): RequestMethod[] => (listing?.methods ?? []).map((method) =>
      method === 'SELL' ? 'BUY' : method
    ),
    [listing?.methods]
  );

  useEffect(() => {
    if (requestMethods.length > 0 && !requestMethods.includes(requestedMethod)) {
      setRequestedMethod(requestMethods[0]);
    }
  }, [listing?.methods, requestedMethod, requestMethods]);

  if (status === 'pending') {
    return <LoadingState label="Loading book details…" />;
  }

  if (status === 'error' || !listing) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <ErrorState message="Couldn't load this book." onRetry={refetch} />
      </div>
    );
  }

  const pendingRequest = listing.pendingRequest;
  const isOwner = listing.viewer?.isOwner ?? false;
  const canRequest = listing.viewer?.canRequest ?? false;
  const image = listing.images[selectedImage];
  const location = [listing.owner.city, listing.owner.country].filter(Boolean).join(', ');

  async function handleRequest() {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (!id) return;

    try {
      await createRequest.mutateAsync({
        listingId: id,
        requestedMethod,
        note: note.trim() || undefined,
      });
      setNote('');
      toast.success('Your request has been sent.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  async function handleCancelRequest() {
    if (!id || !pendingRequest) return;
    try {
      await cancelRequest.mutateAsync({ listingId: id, requestId: pendingRequest.id });
      toast.success('Your request was cancelled.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  return (
    <article className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <Link
        to={ROUTES.EXPLORE}
        className="inline-flex items-center gap-2 text-sm text-[var(--text-muted)] hover:text-[var(--primary)] mb-6"
      >
        <span aria-hidden="true">←</span> Back to Explore
      </Link>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.9fr)] lg:gap-12">
        <section aria-label="Book photos" className="min-w-0">
          <div className="mx-auto max-w-md">
            {image ? (
              <img
                src={image.url}
                alt={`Cover of ${listing.title} by ${listing.author}`}
                className="w-full aspect-[2/3] max-h-[660px] object-cover book-cover-frame"
              />
            ) : (
              <BookCover
                src={null}
                title={listing.title}
                author={listing.author}
                width={300}
                className="mx-auto"
              />
            )}
          </div>
          {listing.images.length > 1 && (
            <ul className="flex flex-wrap justify-center gap-3 mt-4" aria-label="Choose a book photo">
              {listing.images.map((item, index) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedImage(index)}
                    aria-label={`Show book photo ${index + 1}`}
                    aria-pressed={selectedImage === index}
                    className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                  >
                    <img
                      src={item.thumbUrl}
                      alt=""
                      className={`w-14 h-[84px] object-cover border ${
                        selectedImage === index
                          ? 'border-[var(--primary)]'
                          : 'border-[var(--border-strong)]'
                      }`}
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="flex flex-col gap-6">
          <header className="flex flex-col gap-3">
            <p className="text-sm text-[var(--text-muted)]">{listing.genre.name}</p>
            <h1 className="font-serif text-3xl sm:text-4xl text-[var(--text-main)] leading-tight">
              {listing.title}
            </h1>
            <p className="text-lg text-[var(--text-muted)]">{listing.author}</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="text-sm text-[var(--secondary-text)]">
                Condition: {listing.condition.replace(/_/g, ' ').toLowerCase()}
              </span>
              <AvailabilityBadge available={listing.availability === 'AVAILABLE'} />
            </div>
            <MethodChips methods={listing.methods} size="md" />
          </header>

          <section aria-label="Book owner" className="border-y border-[var(--border)] py-4">
            <p className="text-xs uppercase tracking-wide text-[var(--secondary-text)] mb-2">
              On the shelf of
            </p>
            <div className="flex items-center gap-3">
              <Link to={ROUTES.PROFILE(listing.owner.username)} className="shrink-0">
                {listing.owner.avatarUrl ? (
                  <img
                    src={listing.owner.avatarUrl}
                    alt={listing.owner.displayName}
                    className="w-10 h-10 rounded-full object-cover"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="w-10 h-10 rounded-full bg-[var(--surface-elevated)] text-[var(--text-muted)] flex items-center justify-center font-serif"
                  >
                    {listing.owner.displayName.slice(0, 1).toUpperCase()}
                  </span>
                )}
              </Link>
              <div>
                <Link
                  to={ROUTES.PROFILE(listing.owner.username)}
                  className="font-medium text-[var(--text-main)] hover:text-[var(--primary)]"
                >
                  {listing.owner.displayName}
                </Link>
                <p className="text-xs text-[var(--text-muted)]">@{listing.owner.username}</p>
              </div>
            </div>
            {location && <p className="text-sm text-[var(--text-muted)] mt-1">{location}</p>}
          </section>

          {listing.description && (
            <section aria-labelledby="listing-description">
              <h2 id="listing-description" className="font-serif text-xl text-[var(--text-main)] mb-2">
                About this copy
              </h2>
              <p className="text-sm leading-relaxed text-[var(--text-muted)] whitespace-pre-wrap">
                {listing.description}
              </p>
            </section>
          )}

          {isOwner ? (
            <section className="card p-5 flex flex-col gap-3">
              <p className="text-sm text-[var(--text-main)]">This is your listing.</p>
              <Button variant="outline" onClick={() => navigate(ROUTES.SHELF_EDIT(listing.id))}>
                Edit listing
              </Button>
            </section>
          ) : pendingRequest ? (
            <section className="card p-5 flex flex-col gap-3" aria-live="polite">
              <h2 className="font-serif text-xl text-[var(--text-main)]">Request pending</h2>
              <p className="text-sm text-[var(--text-muted)]">
                Your {METHOD_LABELS[pendingRequest.requestedMethod] ?? pendingRequest.requestedMethod.toLowerCase()} request is awaiting a response.
              </p>
              <Button
                variant="outline"
                loading={cancelRequest.isPending}
                onClick={handleCancelRequest}
              >
                Cancel request
              </Button>
            </section>
          ) : listing.availability === 'UNAVAILABLE' ? (
            <section className="card p-5">
              <h2 className="font-serif text-xl text-[var(--text-main)]">Not available right now</h2>
              <p className="text-sm text-[var(--text-muted)] mt-2">
                The owner isn&apos;t sharing this copy right now.
              </p>
            </section>
          ) : (
            <section className="card p-5 flex flex-col gap-4" aria-labelledby="request-heading">
              <h2 id="request-heading" className="font-serif text-xl text-[var(--text-main)]">
                Request this book
              </h2>
              {!user && (
                <p className="text-sm text-[var(--text-muted)]">
                  Log in or join the library to request a copy.
                </p>
              )}
              {canRequest && (
                <>
                  <fieldset>
                    <legend className="text-sm font-medium text-[var(--text-main)] mb-2">
                      How would you like to share?
                    </legend>
                    <div className="flex flex-col gap-2">
                      {requestMethods.map((method) => (
                        <label key={method} className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
                          <input
                            type="radio"
                            name="request-method"
                            value={method}
                            checked={requestedMethod === method}
                            onChange={() => setRequestedMethod(method)}
                            className="accent-[var(--primary)]"
                          />
                          {METHOD_LABELS[method] ?? method}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <FormField
                    label="Note (optional)"
                    htmlFor="request-note"
                    hint={`${note.length}/300 characters`}
                  >
                    <Textarea
                      id="request-note"
                      value={note}
                      maxLength={300}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder="Add a short note for the owner"
                    />
                  </FormField>
                </>
              )}
              <Button
                variant="primary"
                fullWidth
                loading={createRequest.isPending}
                disabled={Boolean(user) && !canRequest}
                onClick={handleRequest}
              >
                {user ? 'Send request' : 'Log in to request'}
              </Button>
            </section>
          )}
          {user && !isOwner && (
            <div className="pt-1">
              <Button variant="ghost" size="sm" onClick={() => setReportOpen(true)}>
                <Flag size={14} aria-hidden="true" />
                <span className="ml-1.5">Report listing</span>
              </Button>
            </div>
          )}
        </div>
      </div>

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
      {user && !isOwner && (
        <ReportDialog
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          targetType="LISTING"
          targetId={listing.id}
          targetLabel={`"${listing.title}"`}
        />
      )}
    </article>
  );
}
