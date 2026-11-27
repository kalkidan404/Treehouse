import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, Check, Clock, Mail, MailOpen, UserPlus, X, XCircle } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Avatar } from '../../components/ui/Avatar';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadingState } from '../../components/common/LoadingState';
import { useAuth } from '../../context/AuthContext';
import {
  useMyInvitations,
  useAcceptInvitation,
  useDeclineInvitation,
} from '../../hooks/useClubInvitations';
import {
  useMyJoinRequests,
  useCancelJoinRequest,
} from '../../hooks/useClubJoinRequests';
import { relativeTime } from '../../lib/format';
import { ROUTES } from '../../constants';
import type { ClubInvitationDTO, ClubJoinRequestDTO, InvitationStatusDTO, JoinRequestStatusDTO } from '../../types/api';

type RequestsTab = 'invitations' | 'join-requests';

export default function ClubRequestsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<RequestsTab>('invitations');

  const invitationsQuery = useMyInvitations(Boolean(user));
  const joinRequestsQuery = useMyJoinRequests(Boolean(user));

  const invitations = invitationsQuery.data ?? [];
  const joinRequests = joinRequestsQuery.data ?? [];

  const pendingInvitations = invitations.filter((i) => i.status === 'PENDING' && !i.isExpired);
  const otherInvitations = invitations.filter((i) => i.status !== 'PENDING' || i.isExpired);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <header className="mb-7">
        <h1 className="font-serif text-3xl text-[var(--text-main)]">Club Requests</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Manage your club invitations and join requests.
        </p>
      </header>

      <div
        role="tablist"
        aria-label="Club request sections"
        className="mb-6 flex border-b border-[var(--border)]"
      >
        <TabButton
          label="Invitations"
          icon={<Mail size={16} aria-hidden="true" />}
          count={pendingInvitations.length}
          selected={tab === 'invitations'}
          onClick={() => setTab('invitations')}
        />
        <TabButton
          label="Join Requests"
          icon={<UserPlus size={16} aria-hidden="true" />}
          count={joinRequests.filter((r) => r.status === 'PENDING').length}
          selected={tab === 'join-requests'}
          onClick={() => setTab('join-requests')}
        />
      </div>

      {tab === 'invitations' && (
        <InvitationsSection
          pending={pendingInvitations}
          history={otherInvitations}
          isLoading={invitationsQuery.isPending}
          isError={invitationsQuery.isError}
          onRetry={() => void invitationsQuery.refetch()}
        />
      )}

      {tab === 'join-requests' && (
        <JoinRequestsSection
          requests={joinRequests}
          isLoading={joinRequestsQuery.isPending}
          isError={joinRequestsQuery.isError}
          onRetry={() => void joinRequestsQuery.refetch()}
        />
      )}
    </div>
  );
}

/* ═══════════ Invitations Section ═══════════ */

function InvitationsSection({
  pending,
  history,
  isLoading,
  isError,
  onRetry,
}: {
  pending: ClubInvitationDTO[];
  history: ClubInvitationDTO[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  if (isLoading) return <LoadingState label="Loading your invitations…" />;
  if (isError) return <ErrorState message="Couldn't load your invitations." onRetry={onRetry} />;

  if (pending.length === 0 && history.length === 0) {
    return (
      <EmptyState
        title="No invitations yet."
        description="When someone invites you to a club, it will appear here."
      />
    );
  }

  return (
    <div className="space-y-8">
      {pending.length > 0 && (
        <section aria-label="Pending invitations">
          <h2 className="mb-4 text-sm font-medium uppercase tracking-wide text-[var(--text-muted)]">
            Pending ({pending.length})
          </h2>
          <ul className="space-y-3" aria-label="Pending club invitations">
            {pending.map((invitation) => (
              <li key={invitation.id}>
                <InvitationCard invitation={invitation} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {history.length > 0 && (
        <section aria-label="Invitation history">
          <h2 className="mb-4 text-sm font-medium uppercase tracking-wide text-[var(--text-muted)]">
            History
          </h2>
          <ul className="space-y-3" aria-label="Invitation history">
            {history.map((invitation) => (
              <li key={invitation.id}>
                <InvitationCard invitation={invitation} isHistory />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function InvitationCard({
  invitation,
  isHistory = false,
}: {
  invitation: ClubInvitationDTO;
  isHistory?: boolean;
}) {
  const navigate = useNavigate();
  const acceptMutation = useAcceptInvitation();
  const declineMutation = useDeclineInvitation();

  const isExpired = invitation.isExpired || invitation.status === 'EXPIRED';
  const displayStatus = isExpired ? 'EXPIRED' : invitation.status;
  const isPending = displayStatus === 'PENDING';

  async function handleAccept() {
    try {
      const result = await acceptMutation.mutateAsync(invitation.id);
      navigate(ROUTES.CLUB(result.clubId));
    } catch {
      // Mutation error state handles display
    }
  }

  function handleDecline() {
    declineMutation.mutate(invitation.id);
  }

  const clubName = invitation.club?.name ?? 'Unknown club';

  return (
    <article
      className={`card flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:gap-5 ${
        isHistory ? 'opacity-70' : ''
      }`}
    >
      {/* Club info */}
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-elevated)] text-[var(--secondary-text)]">
          <BookOpen size={20} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-serif text-lg text-[var(--text-main)]">{clubName}</p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Invited by{' '}
            <span className="font-medium text-[var(--text-main)]">
              {invitation.inviter.displayName}
            </span>
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <InvitationStatusBadge status={displayStatus as InvitationStatusDTO} />
            <span className="text-xs text-[var(--secondary-text)]">
              {relativeTime(invitation.createdAt)}
            </span>
            {isPending && (
              <span className="text-xs text-[var(--secondary-text)]">
                · Expires {new Date(invitation.expiresAt).toLocaleDateString()}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Actions for pending */}
      {isPending && !isHistory && (
        <div className="flex flex-col items-end gap-1.5 shrink-0 sm:self-center">
          <div className="flex gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={handleAccept}
              disabled={acceptMutation.isPending || declineMutation.isPending}
              aria-label={`Accept invitation to ${clubName}`}
            >
              <Check size={16} aria-hidden="true" />
              <span className="ml-1.5">Accept</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleDecline}
              disabled={acceptMutation.isPending || declineMutation.isPending}
              aria-label={`Decline invitation to ${clubName}`}
            >
              <X size={16} aria-hidden="true" />
              <span className="ml-1.5">Decline</span>
            </Button>
          </div>
          {(acceptMutation.isError || declineMutation.isError) && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              Could not update invitation. Please try again.
            </p>
          )}
        </div>
      )}
    </article>
  );
}

/* ═══════════ Join Requests Section ═══════════ */

function JoinRequestsSection({
  requests,
  isLoading,
  isError,
  onRetry,
}: {
  requests: ClubJoinRequestDTO[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  if (isLoading) return <LoadingState label="Loading your join requests…" />;
  if (isError) return <ErrorState message="Couldn't load your join requests." onRetry={onRetry} />;

  if (requests.length === 0) {
    return (
      <EmptyState
        title="No join requests."
        description="When you request to join a club, it will appear here."
      />
    );
  }

  const pending = requests.filter((r) => r.status === 'PENDING');
  const history = requests.filter((r) => r.status !== 'PENDING');

  return (
    <div className="space-y-8">
      {pending.length > 0 && (
        <section aria-label="Pending join requests">
          <h2 className="mb-4 text-sm font-medium uppercase tracking-wide text-[var(--text-muted)]">
            Pending ({pending.length})
          </h2>
          <ul className="space-y-3" aria-label="Pending join requests">
            {pending.map((request) => (
              <li key={request.id}>
                <JoinRequestCard request={request} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {history.length > 0 && (
        <section aria-label="Join request history">
          <h2 className="mb-4 text-sm font-medium uppercase tracking-wide text-[var(--text-muted)]">
            History
          </h2>
          <ul className="space-y-3" aria-label="Join request history">
            {history.map((request) => (
              <li key={request.id}>
                <JoinRequestCard request={request} isHistory />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function JoinRequestCard({
  request,
  isHistory = false,
}: {
  request: ClubJoinRequestDTO;
  isHistory?: boolean;
}) {
  const cancelMutation = useCancelJoinRequest();
  const isPending = request.status === 'PENDING';
  const clubName = request.clubName ?? 'Club';

  return (
    <article
      className={`card flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:gap-5 ${
        isHistory ? 'opacity-70' : ''
      }`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-elevated)] text-[var(--secondary-text)]">
          <UserPlus size={20} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-serif text-lg text-[var(--text-main)]">{clubName}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <JoinRequestStatusBadge status={request.status} />
            <span className="text-xs text-[var(--secondary-text)]">
              {relativeTime(request.createdAt)}
            </span>
          </div>
        </div>
      </div>

      {isPending && !isHistory && (
        <div className="flex flex-col items-end gap-1.5 shrink-0 sm:self-center">
          <Button
            variant="outline"
            size="sm"
            onClick={() => cancelMutation.mutate(request.id)}
            disabled={cancelMutation.isPending}
            aria-label={`Cancel join request for ${clubName}`}
          >
            <XCircle size={16} aria-hidden="true" />
            <span className="ml-1.5">Cancel</span>
          </Button>
          {cancelMutation.isError && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              Could not cancel request. Please try again.
            </p>
          )}
        </div>
      )}
    </article>
  );
}

/* ═══════════ Owner's Pending Join Requests View ═══════════ */
/* Exported for use on the ClubPage/ClubSettingsPage by owners */

export function OwnerJoinRequestsList({
  requests,
  isLoading,
  isError,
  onRetry,
  onApprove,
  onReject,
  approvingId,
  rejectingId,
}: {
  requests: ClubJoinRequestDTO[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  approvingId?: string | null;
  rejectingId?: string | null;
}) {
  if (isLoading) return <LoadingState label="Loading join requests…" />;
  if (isError) return <ErrorState message="Couldn't load join requests." onRetry={onRetry} />;

  const pendingRequests = requests.filter((r) => r.status === 'PENDING');

  if (pendingRequests.length === 0) {
    return (
      <EmptyState
        title="No pending join requests."
        description="New requests will appear here when someone asks to join your club."
      />
    );
  }

  return (
    <ul className="space-y-3" aria-label="Pending join requests for your club">
      {pendingRequests.map((request) => (
        <li key={request.id}>
          <article className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-5">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Link
                to={ROUTES.PROFILE(request.requester.username)}
                className="flex min-w-0 items-center gap-3 hover:text-[var(--primary)]"
              >
                <Avatar
                  src={request.requester.avatarUrl}
                  alt={request.requester.displayName}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="font-medium text-[var(--text-main)]">
                    {request.requester.displayName}
                  </p>
                  <p className="text-sm text-[var(--text-muted)]">
                    @{request.requester.username} · {relativeTime(request.createdAt)}
                  </p>
                </div>
              </Link>
            </div>

            <div className="flex shrink-0 gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => onApprove(request.id)}
                disabled={approvingId === request.id || rejectingId === request.id}
                aria-label={`Approve ${request.requester.displayName}`}
              >
                <Check size={16} aria-hidden="true" />
                <span className="ml-1.5">Approve</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onReject(request.id)}
                disabled={approvingId === request.id || rejectingId === request.id}
                aria-label={`Reject ${request.requester.displayName}`}
              >
                <X size={16} aria-hidden="true" />
                <span className="ml-1.5">Reject</span>
              </Button>
            </div>
          </article>
        </li>
      ))}
    </ul>
  );
}

/* ═══════════ Status Badges ═══════════ */

function InvitationStatusBadge({ status }: { status: InvitationStatusDTO }) {
  const config: Record<InvitationStatusDTO, { label: string; variant: 'primary' | 'default' | 'muted'; icon: React.ReactNode }> = {
    PENDING:   { label: 'Pending',   variant: 'primary', icon: <Clock size={12} aria-hidden="true" /> },
    ACCEPTED:  { label: 'Accepted',  variant: 'primary', icon: <Check size={12} aria-hidden="true" /> },
    DECLINED:  { label: 'Declined',  variant: 'muted',   icon: <X size={12} aria-hidden="true" /> },
    CANCELLED: { label: 'Cancelled', variant: 'muted',   icon: <XCircle size={12} aria-hidden="true" /> },
    EXPIRED:   { label: 'Expired',   variant: 'default', icon: <MailOpen size={12} aria-hidden="true" /> },
  };

  const { label, variant, icon } = config[status] ?? config.PENDING;

  return (
    <Badge variant={variant}>
      <span className="inline-flex items-center gap-1">
        {icon} {label}
      </span>
    </Badge>
  );
}

function JoinRequestStatusBadge({ status }: { status: JoinRequestStatusDTO }) {
  const config: Record<JoinRequestStatusDTO, { label: string; variant: 'primary' | 'default' | 'muted' }> = {
    PENDING:   { label: 'Pending',   variant: 'primary' },
    APPROVED:  { label: 'Approved',  variant: 'primary' },
    REJECTED:  { label: 'Rejected',  variant: 'muted' },
    CANCELLED: { label: 'Cancelled', variant: 'muted' },
  };

  const { label, variant } = config[status] ?? config.PENDING;

  return <Badge variant={variant}>{label}</Badge>;
}

/* ═══════════ Shared Tab Button ═══════════ */

function TabButton({
  label,
  icon,
  count,
  selected,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  count: number;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onClick}
      className={[
        'inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]',
        selected
          ? 'border-[var(--primary)] text-[var(--primary)]'
          : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]',
      ].join(' ')}
    >
      {icon}
      {label}
      {count > 0 && (
        <span className="ml-1 inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-[var(--primary)] px-1.5 text-xs font-semibold text-[var(--espresso)]">
          {count}
        </span>
      )}
    </button>
  );
}
