import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookCover } from '../../components/common/BookCover';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadMoreButton } from '../../components/common/LoadMoreButton';
import { LoadingState } from '../../components/common/LoadingState';
import { Button } from '../../components/ui/Button';
import { useCancelBookRequest } from '../../hooks/useListings';
import {
  useAcceptBookRequest,
  useBookRequests,
  useRejectBookRequest,
} from '../../hooks/useRequests';
import { ROUTES } from '../../constants';
import { getErrorMessage } from '../../lib/errors';
import { METHOD_LABELS, relativeTime, shortDate } from '../../lib/format';
import { useToast } from '../../components/ui/Toast';
import type { BookRequestDTO, RequestStatusDTO } from '../../types/api';

const REQUEST_STATUSES: RequestStatusDTO[] = [
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'CANCELLED',
];

const STATUS_LABELS: Record<RequestStatusDTO, string> = {
  PENDING: 'Pending',
  ACCEPTED: 'Accepted',
  REJECTED: 'Declined',
  CANCELLED: 'Cancelled',
};

const STATUS_STYLES: Record<RequestStatusDTO, string> = {
  PENDING: 'text-[var(--primary)] border-[var(--primary)]',
  ACCEPTED: 'text-[var(--success-text)] border-[var(--success-text)]',
  REJECTED: 'text-[var(--text-muted)] border-[var(--border-strong)]',
  CANCELLED: 'text-[var(--text-muted)] border-[var(--border-strong)]',
};

function parseStatus(value: string | null): RequestStatusDTO | undefined {
  return REQUEST_STATUSES.find((status) => status === value);
}

export default function RequestsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const direction = searchParams.get('direction') === 'outgoing' ? 'outgoing' : 'incoming';
  const statusFilter = parseStatus(searchParams.get('status'));
  const listingId = searchParams.get('listingId') || undefined;
  const { data, status, refetch, fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError } =
    useBookRequests({ direction, status: statusFilter, listingId });
  const acceptRequest = useAcceptBookRequest();
  const rejectRequest = useRejectBookRequest();
  const cancelRequest = useCancelBookRequest();
  const [acceptedConversations, setAcceptedConversations] = useState<Record<string, string>>({});
  const requests = data?.pages.flatMap((page) => page.items) ?? [];
  const actionPending =
    acceptRequest.isPending || rejectRequest.isPending || cancelRequest.isPending;
  const pendingRequestId = acceptRequest.isPending
    ? acceptRequest.variables
    : rejectRequest.isPending
      ? rejectRequest.variables
      : cancelRequest.isPending
        ? cancelRequest.variables?.requestId
        : undefined;
  const pendingAction = acceptRequest.isPending
    ? 'accept'
    : rejectRequest.isPending
      ? 'reject'
      : cancelRequest.isPending
        ? 'cancel'
        : undefined;

  function updateSearchParams(patch: {
    direction?: 'incoming' | 'outgoing';
    status?: RequestStatusDTO | null;
    listingId?: string | null;
  }) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (patch.direction) {
        if (patch.direction === 'incoming') next.delete('direction');
        else next.set('direction', patch.direction);
      }
      if (patch.status !== undefined) {
        if (patch.status) next.set('status', patch.status);
        else next.delete('status');
      }
      if (patch.listingId !== undefined) {
        if (patch.listingId) next.set('listingId', patch.listingId);
        else next.delete('listingId');
      }
      return next;
    }, { replace: true });
  }

  async function handleAccept(request: BookRequestDTO) {
    try {
      const result = await acceptRequest.mutateAsync(request.id);
      setAcceptedConversations((current) => ({
        ...current,
        [request.id]: result.conversationId,
      }));
      toast.success('Request accepted. A private conversation is ready.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  async function handleReject(requestId: string) {
    try {
      await rejectRequest.mutateAsync(requestId);
      toast.success('Request declined.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  async function handleCancel(request: BookRequestDTO) {
    try {
      await cancelRequest.mutateAsync({
        listingId: request.listing.id,
        requestId: request.id,
      });
      toast.success('Your request was cancelled.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  function retryNextPage() {
    return fetchNextPage();
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <header className="mb-7">
        <h1 className="font-serif text-3xl text-[var(--text-main)]">Book requests</h1>
        <p className="text-sm text-[var(--text-muted)] mt-2">
          Keep track of books you&apos;ve requested and requests for your listings.
        </p>
      </header>

      <div role="group" aria-label="Request direction" className="flex border-b border-[var(--border)] mb-6">
        <button
          type="button"
          aria-pressed={direction === 'incoming'}
          onClick={() => updateSearchParams({ direction: 'incoming' })}
          className={`px-4 py-3 text-sm border-b-2 transition-colors ${
            direction === 'incoming'
              ? 'border-[var(--primary)] text-[var(--text-main)] font-medium'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
          }`}
        >
          Received
        </button>
        <button
          type="button"
          aria-pressed={direction === 'outgoing'}
          onClick={() => updateSearchParams({ direction: 'outgoing' })}
          className={`px-4 py-3 text-sm border-b-2 transition-colors ${
            direction === 'outgoing'
              ? 'border-[var(--primary)] text-[var(--text-main)] font-medium'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
          }`}
        >
          Sent
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-6">
        <div className="flex flex-col gap-1">
          <label htmlFor="request-status" className="text-xs text-[var(--text-muted)]">
            Request status
          </label>
          <select
            id="request-status"
            value={statusFilter ?? ''}
            onChange={(event) =>
              updateSearchParams({
                status: parseStatus(event.target.value) ?? null,
              })
            }
            className="input-base h-10 px-3 text-sm min-w-44"
          >
            <option value="">All statuses</option>
            {REQUEST_STATUSES.map((statusValue) => (
              <option key={statusValue} value={statusValue}>
                {STATUS_LABELS[statusValue]}
              </option>
            ))}
          </select>
        </div>
        {listingId && (
          <div className="flex items-center gap-3 text-sm text-[var(--text-muted)]">
            <Link
              to={ROUTES.LISTING(listingId)}
              className="text-[var(--primary)] hover:underline"
            >
              View filtered listing
            </Link>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => updateSearchParams({ listingId: null })}
            >
              Clear listing filter
            </Button>
          </div>
        )}
      </div>

      {status === 'pending' ? (
        <LoadingState label="Loading book requests…" />
      ) : status === 'error' ? (
        <ErrorState message="Couldn't load your requests." onRetry={refetch} />
      ) : requests.length === 0 ? (
        <EmptyState
          title={emptyTitle(direction, statusFilter)}
          description={emptyDescription(direction, statusFilter, Boolean(listingId))}
          action={
            direction === 'outgoing' ? (
              <Link
                to={ROUTES.EXPLORE}
                className="btn-primary h-10 px-5 rounded-md inline-flex items-center text-sm"
              >
                Explore books
              </Link>
            ) : undefined
          }
        />
      ) : (
        <section aria-label={direction === 'incoming' ? 'Received requests' : 'Sent requests'}>
          <ul className="flex flex-col gap-4">
            {requests.map((request) => (
              <li key={request.id}>
                <RequestCard
                  request={request}
                  direction={direction}
                  actionPending={actionPending}
                  pendingRequestId={pendingRequestId}
                  pendingAction={pendingAction}
                  conversationId={acceptedConversations[request.id]}
                  onAccept={() => handleAccept(request)}
                  onReject={() => handleReject(request.id)}
                  onCancel={() => handleCancel(request)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {status === 'success' && (
        <>
          {isFetchNextPageError && (
            <ErrorState
              message="Couldn't load more requests."
              onRetry={retryNextPage}
              className="py-8"
            />
          )}
          <LoadMoreButton
            label="Load more requests"
            hasMore={Boolean(hasNextPage)}
            isLoading={isFetchingNextPage}
            onLoadMore={() => fetchNextPage()}
          />
        </>
      )}
    </div>
  );
}

function emptyTitle(
  direction: 'incoming' | 'outgoing',
  status?: RequestStatusDTO
): string {
  if (status) return `No ${STATUS_LABELS[status].toLowerCase()} requests here.`;
  return direction === 'incoming'
    ? 'No requests received yet.'
    : 'You haven’t requested a book yet.';
}

function emptyDescription(
  direction: 'incoming' | 'outgoing',
  status?: RequestStatusDTO,
  listingFiltered = false
): string {
  if (listingFiltered) return 'There are no requests matching this listing and status.';
  if (status) return 'Choose another status to see more of your request history.';
  return direction === 'incoming'
    ? 'Requests for your listed books will appear here.'
    : 'Find a book in Explore and send a request to its owner.';
}

function RequestCard({
  request,
  direction,
  actionPending,
  pendingRequestId,
  pendingAction,
  conversationId,
  onAccept,
  onReject,
  onCancel,
}: {
  request: BookRequestDTO;
  direction: 'incoming' | 'outgoing';
  actionPending: boolean;
  pendingRequestId?: string;
  pendingAction?: 'accept' | 'reject' | 'cancel';
  conversationId?: string;
  onAccept: () => void;
  onReject: () => void;
  onCancel: () => void;
}) {
  const isPending = request.status === 'PENDING';

  return (
    <article className="card p-4 sm:p-5">
      <div className="flex flex-col sm:flex-row gap-4 sm:gap-5">
        <Link
          to={ROUTES.LISTING(request.listing.id)}
          aria-label={`View ${request.listing.title}`}
          className="self-start rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
        >
          <BookCover
            src={request.listing.coverThumbUrl}
            title={request.listing.title}
            author={request.listing.author}
            width={84}
          />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-wide text-[var(--secondary-text)]">
                {direction === 'incoming' ? 'Request for your book' : 'Your request'}
              </p>
              <h2 className="font-serif text-xl text-[var(--text-main)] mt-1">
                <Link
                  to={ROUTES.LISTING(request.listing.id)}
                  className="hover:text-[var(--primary)]"
                >
                  {request.listing.title}
                </Link>
              </h2>
              <p className="text-sm text-[var(--text-muted)]">{request.listing.author}</p>
            </div>
            <span
              className={`inline-flex self-start px-2.5 py-1 border rounded-full text-xs font-medium ${STATUS_STYLES[request.status]}`}
              aria-label={`Request status: ${STATUS_LABELS[request.status]}`}
            >
              {STATUS_LABELS[request.status]}
            </span>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-muted)] mt-3">
            <span>Method: {METHOD_LABELS[request.requestedMethod]}</span>
            <span title={shortDate(request.createdAt)}>
              Requested {relativeTime(request.createdAt)}
            </span>
            {request.respondedAt && (
              <span title={shortDate(request.respondedAt)}>
                Updated {relativeTime(request.respondedAt)}
              </span>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 mt-4">
            <RequestParty
              label="Requester"
              person={request.requester}
              isCurrentUser={direction === 'outgoing'}
            />
            <RequestParty
              label="Owner"
              person={request.owner}
              isCurrentUser={direction === 'incoming'}
            />
          </div>

          {request.note && (
            <div className="mt-4">
              <p className="text-xs font-medium text-[var(--text-muted)] mb-1">Note</p>
              <p className="text-sm text-[var(--text-main)] whitespace-pre-wrap break-words">
                {request.note}
              </p>
            </div>
          )}

          {isPending || conversationId ? (
            <div className="flex flex-wrap gap-2 mt-5">
              {isPending && direction === 'incoming' && (
                <>
                  <Button
                    variant="primary"
                    loading={pendingAction === 'accept' && pendingRequestId === request.id}
                    disabled={
                      actionPending &&
                      !(pendingAction === 'accept' && pendingRequestId === request.id)
                    }
                    onClick={onAccept}
                  >
                    Accept request
                  </Button>
                  <Button
                    variant="danger"
                    loading={pendingAction === 'reject' && pendingRequestId === request.id}
                    disabled={
                      actionPending &&
                      !(pendingAction === 'reject' && pendingRequestId === request.id)
                    }
                    onClick={onReject}
                  >
                    Decline
                  </Button>
                </>
              )}
              {isPending && direction === 'outgoing' && (
                <Button
                  variant="outline"
                  loading={pendingAction === 'cancel' && pendingRequestId === request.id}
                  disabled={
                    actionPending &&
                    !(pendingAction === 'cancel' && pendingRequestId === request.id)
                  }
                  onClick={onCancel}
                >
                  Cancel request
                </Button>
              )}
              {conversationId && (
                <Link
                  to={ROUTES.CONVERSATION(conversationId)}
                  className="btn-primary h-10 px-5 rounded-md inline-flex items-center text-sm"
                >
                  Message requester
                </Link>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function RequestParty({
  label,
  person,
  isCurrentUser,
}: {
  label: string;
  person: BookRequestDTO['requester'];
  isCurrentUser: boolean;
}) {
  return (
    <div>
      <p className="text-xs text-[var(--secondary-text)] mb-1">{label}</p>
      <Link
        to={ROUTES.PROFILE(person.username)}
        className="inline-flex items-center gap-2 group"
      >
        {person.avatarUrl ? (
          <img
            src={person.avatarUrl}
            alt=""
            className="w-8 h-8 rounded-full object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="w-8 h-8 rounded-full bg-[var(--surface-elevated)] text-[var(--text-muted)] flex items-center justify-center text-xs font-medium"
          >
            {person.displayName.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="min-w-0">
          <span className="block text-sm text-[var(--text-main)] group-hover:text-[var(--primary)] truncate">
            {person.displayName}{isCurrentUser ? ' (you)' : ''}
          </span>
          <span className="block text-xs text-[var(--text-muted)] truncate">
            @{person.username}
          </span>
        </span>
      </Link>
    </div>
  );
}
