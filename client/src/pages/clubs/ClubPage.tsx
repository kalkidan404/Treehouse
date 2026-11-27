import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, Flag, LogIn, UserPlus } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadingState } from '../../components/common/LoadingState';
import { Avatar } from '../../components/ui/Avatar';
import { AuthModal } from '../../components/common/AuthModal';
import { ReportDialog } from '../../components/common/ReportDialog';
import { useAuth } from '../../context/AuthContext';
import { ROUTES } from '../../constants';
import {
  useClubDetail,
  useClubInvitationPreview,
  useJoinClub,
  useCreateJoinRequest,
} from '../../hooks/useClubs';
import type { ClubDetailDTO } from '../../types/api';

export default function ClubPage() {
  const { id, invitationId } = useParams<{ id?: string; invitationId?: string }>();
  const invitationQuery = useClubInvitationPreview(invitationId, Boolean(invitationId));
  const clubQuery = useClubDetail(id, !invitationId);

  if (invitationId) {
    if (invitationQuery.isPending) return <LoadingState label="Loading private club invitation…" />;
    if (invitationQuery.isError) {
      return (
        <ClubPageFrame>
          <ErrorState message="This invitation is no longer available." onRetry={() => void invitationQuery.refetch()} />
        </ClubPageFrame>
      );
    }

    const invitation = invitationQuery.data;
    if (!invitation) return <ClubPageFrame><EmptyState title="Invitation not found." /></ClubPageFrame>;

    return (
      <ClubPageFrame>
        <Link
          to={ROUTES.CLUBS}
          className="mb-6 inline-flex items-center gap-2 text-sm text-[var(--text-muted)] hover:text-[var(--primary)]"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Book Clubs
        </Link>
        <article className="card mx-auto max-w-2xl p-5 sm:p-8">
          <div className="mb-5 flex items-center gap-2 text-sm text-[var(--text-muted)]">
            <BookOpen size={16} aria-hidden="true" />
            Club invitation
          </div>
          <h1 className="font-serif text-3xl text-[var(--text-main)]">{invitation.club.name}</h1>
          <p className="mt-4 whitespace-pre-line text-sm leading-6 text-[var(--text-muted)]">
            {invitation.club.description}
          </p>
          <div className="mt-6 flex items-center gap-3 border-t border-[var(--border)] pt-5">
            <Link to={ROUTES.PROFILE(invitation.inviter.username)} className="shrink-0">
              <Avatar alt={invitation.inviter.displayName} size="md" />
            </Link>
            <div>
              <p className="text-sm text-[var(--text-muted)]">Invited by</p>
              <Link
                to={ROUTES.PROFILE(invitation.inviter.username)}
                className="text-sm font-medium text-[var(--text-main)] hover:text-[var(--primary)]"
              >
                {invitation.inviter.displayName}
              </Link>
            </div>
          </div>
          <p className="mt-5 text-xs text-[var(--text-muted)]">
            Invitation expires {new Date(invitation.expiresAt).toLocaleDateString()}.
          </p>
          <p className="mt-4 rounded-md border border-[var(--border)] bg-[var(--surface)] p-3 text-sm text-[var(--text-muted)]">
            This invitation preview contains only basic club information. Members and conversations are available only after you join.
          </p>
          <div className="mt-6">
            <Link
              to={ROUTES.CLUB_REQUESTS}
              className="btn-primary inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-sm font-medium"
            >
              View invitation in Club Requests
            </Link>
          </div>
        </article>
      </ClubPageFrame>
    );
  }

  if (clubQuery.isPending) return <LoadingState label="Loading club preview…" />;
  if (clubQuery.isError) {
    return (
      <ClubPageFrame>
        <ErrorState message="This club isn't available or you don't have access." onRetry={() => void clubQuery.refetch()} />
      </ClubPageFrame>
    );
  }

  const club = clubQuery.data;
  if (!club) return <ClubPageFrame><EmptyState title="Club not found." /></ClubPageFrame>;

  return (
    <ClubPageFrame>
      <Link
        to={ROUTES.CLUBS}
        className="mb-6 inline-flex items-center gap-2 text-sm text-[var(--text-muted)] hover:text-[var(--primary)]"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Discover Clubs
      </Link>
      <PublicClubPreview club={club} />
    </ClubPageFrame>
  );
}

/* ═══════════ Public Club Preview ═══════════ */

function PublicClubPreview({ club }: { club: ClubDetailDTO }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [authOpen, setAuthOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [joinRequested, setJoinRequested] = useState(false);
  const joinMutation = useJoinClub();
  const requestMutation = useCreateJoinRequest();

  const isOwner = club.role === 'OWNER';
  const isMember = club.isMember;
  const hasRequest = Boolean(club.pendingJoinRequest);

  async function handleJoin() {
    if (!user) { setAuthOpen(true); return; }
    if (club.membershipPolicy === 'OPEN') {
      try {
        await joinMutation.mutateAsync(club.id);
        navigate(ROUTES.CLUB_SPACE(club.id));
      } catch {
        // error state from mutation
      }
    } else {
      try {
        await requestMutation.mutateAsync(club.id);
        setJoinRequested(true);
      } catch {
        // error state from mutation
      }
    }
  }

  return (
    <>
      <article className="card mx-auto max-w-3xl overflow-hidden">
        {club.coverUrl ? (
          <img src={club.coverUrl} alt="" className="max-h-80 w-full object-cover" />
        ) : (
          <div className="flex h-48 items-center justify-center bg-[var(--surface-elevated)] text-[var(--secondary-text)]">
            <BookOpen size={42} aria-hidden="true" />
          </div>
        )}
        <div className="p-5 sm:p-8">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge variant="muted">Public club</Badge>
            <Badge variant="muted">
              {club.membershipPolicy === 'OPEN' ? 'Open to join' : 'Approval required'}
            </Badge>
            {isMember && <Badge variant="primary">{isOwner ? "You're the owner" : "You're a member"}</Badge>}
          </div>
          <h1 className="font-serif text-3xl text-[var(--text-main)]">{club.name}</h1>
          <p className="mt-4 whitespace-pre-line text-base leading-7 text-[var(--text-muted)]">
            {club.description}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-y border-[var(--border)] py-4">
            <div>
              <p className="text-xs text-[var(--text-muted)]">Started by</p>
              <Link
                to={ROUTES.PROFILE(club.creator.username)}
                className="text-sm font-medium text-[var(--text-main)] hover:text-[var(--primary)]"
              >
                {club.creator.displayName}
              </Link>
            </div>
            <p className="text-sm text-[var(--text-muted)]">
              {club.memberCount} {club.memberCount === 1 ? 'member' : 'members'}
            </p>
          </div>

          {club.interests.length > 0 && (
            <section aria-label="Club genres" className="mt-6">
              <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
                Reading interests
              </h2>
              <ul className="flex flex-wrap gap-2">
                {club.interests.map((genre) => (
                  <li key={genre.id}><Badge variant="muted">{genre.name}</Badge></li>
                ))}
              </ul>
            </section>
          )}

          {/* Member action area */}
          <div className="mt-8">
            {isMember ? (
              <Link
                to={ROUTES.CLUB_SPACE(club.id)}
                className="btn-primary inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-sm font-medium"
              >
                Go to member space
              </Link>
            ) : (hasRequest || joinRequested) ? (
              <p className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-4 text-sm text-[var(--text-muted)]">
                Your join request is pending approval from the club owner.
                {' '}
                <Link to={ROUTES.CLUB_REQUESTS} className="text-[var(--primary)] hover:underline">
                  Manage your requests
                </Link>
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                <Button
                  variant="primary"
                  onClick={() => void handleJoin()}
                  disabled={joinMutation.isPending || requestMutation.isPending}
                  aria-label={club.membershipPolicy === 'OPEN' ? 'Join club' : 'Request to join'}
                >
                  {user ? (
                    <>
                      <UserPlus size={16} aria-hidden="true" />
                      <span className="ml-2">
                        {club.membershipPolicy === 'OPEN' ? 'Join club' : 'Request to join'}
                      </span>
                    </>
                  ) : (
                    <>
                      <LogIn size={16} aria-hidden="true" />
                      <span className="ml-2">
                        {club.membershipPolicy === 'OPEN' ? 'Join club' : 'Request to join'}
                      </span>
                    </>
                  )}
                </Button>
                {(joinMutation.isError || requestMutation.isError) && (
                  <p className="text-sm text-red-600 dark:text-red-400">
                    {joinMutation.isError
                      ? 'Could not join the club. Please try again.'
                      : 'Could not send your join request. Please try again.'}
                  </p>
                )}
                {!user && (
                  <p className="text-xs text-[var(--text-muted)]">
                    You'll need to sign in to join this club.
                  </p>
                )}
                <p className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-4 text-sm text-[var(--text-muted)]">
                  Club members have access to the member list and conversation.
                </p>
              </div>
            )}
          </div>
          {user && !isOwner && (
            <div className="mt-4">
              <Button variant="ghost" size="sm" onClick={() => setReportOpen(true)}>
                <Flag size={14} aria-hidden="true" />
                <span className="ml-1.5">Report club</span>
              </Button>
            </div>
          )}
        </div>
      </article>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
      {user && !isOwner && (
        <ReportDialog
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          targetType="CLUB"
          targetId={club.id}
          targetLabel={club.name}
        />
      )}
    </>
  );
}

function ClubPageFrame({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">{children}</div>;
}
