import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Crown,
  LogOut,
  Send,
  Settings,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Avatar } from '../../components/ui/Avatar';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Input } from '../../components/ui/Input';
import { Textarea } from '../../components/ui/Textarea';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadingState } from '../../components/common/LoadingState';
import { useAuth } from '../../context/AuthContext';
import {
  useClubDetail,
  useClubMembers,
  useLeaveClub,
  useRemoveClubMember,
  useTransferClubOwnership,
} from '../../hooks/useClubs';
import {
  useCancelInvitation,
  useClubPendingInvitations,
  useInviteToClub,
} from '../../hooks/useClubInvitations';
import { useReaders } from '../../hooks/useFriends';
import {
  useMarkConversationRead,
  useMessages,
  useSendMessage,
} from '../../hooks/useMessages';
import {
  useConversationRealtime,
  type RealtimeMessage,
} from '../../hooks/useConversationRealtime';
import { LIMITS, ROUTES } from '../../constants';
import { relativeTime } from '../../lib/format';
import type { ClubDetailDTO, ClubMemberDTO, MessageDTO } from '../../types/api';

type ConfirmAction =
  | { type: 'leave' }
  | { type: 'remove'; member: ClubMemberDTO }
  | { type: 'transfer'; member: ClubMemberDTO };

export default function ClubSpacePage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const clubQuery = useClubDetail(id, Boolean(id));
  const club = clubQuery.data;
  const isMember = Boolean(club?.isMember);
  const isOwner = club?.role === 'OWNER';

  const membersQuery = useClubMembers(id, isMember);
  const pendingInvitationsQuery = useClubPendingInvitations(id, isMember && isOwner);
  const leaveMutation = useLeaveClub();
  const removeMutation = useRemoveClubMember();
  const transferMutation = useTransferClubOwnership();

  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [accessRevoked, setAccessRevoked] = useState(false);

  if (!id) return <EmptyState title="Club not found." />;
  if (clubQuery.isPending) return <LoadingState label="Loading club…" />;
  if (clubQuery.isError) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <ErrorState
          message="Could not load this club. You may not have access."
          onRetry={() => void clubQuery.refetch()}
        />
      </div>
    );
  }

  if (!club) return <EmptyState title="Club not found." />;

  if (!club.isMember || accessRevoked) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <EmptyState
          title={accessRevoked ? 'Membership ended' : 'Members only'}
          description={
            accessRevoked
              ? 'Your membership in this club has ended, so the group chat is closed.'
              : 'You need to be a member of this club to access the member space.'
          }
          action={
            <Link
              to={club.visibility === 'PUBLIC' ? ROUTES.CLUB(id) : ROUTES.CLUBS}
              className="btn-primary inline-flex rounded-md px-5 py-2.5 text-sm font-medium"
            >
              {club.visibility === 'PUBLIC' ? 'View club preview' : 'Back to Book Clubs'}
            </Link>
          }
        />
      </div>
    );
  }

  async function handleConfirm() {
    if (!confirmAction || !id) return;
    setActionError(null);
    try {
      if (confirmAction.type === 'leave') {
        await leaveMutation.mutateAsync(id);
        setConfirmAction(null);
        navigate(ROUTES.CLUBS);
      } else if (confirmAction.type === 'remove') {
        await removeMutation.mutateAsync({ clubId: id, userId: confirmAction.member.user.id });
        setConfirmAction(null);
      } else if (confirmAction.type === 'transfer') {
        await transferMutation.mutateAsync({ clubId: id, userId: confirmAction.member.user.id });
        setConfirmAction(null);
      }
    } catch {
      setActionError('Could not complete that action. Please try again.');
    }
  }

  const members = membersQuery.data ?? [];
  const isMutating =
    leaveMutation.isPending || removeMutation.isPending || transferMutation.isPending;

  return (
    <main
      id="main-content"
      className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8"
    >
      <Link
        to={ROUTES.CLUBS}
        className="mb-6 inline-flex items-center gap-2 text-sm text-[var(--text-muted)] hover:text-[var(--primary)]"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Book Clubs
      </Link>

      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          {club.coverUrl ? (
            <img
              src={club.coverUrl}
              alt=""
              className="h-20 w-20 rounded-lg object-cover shadow"
            />
          ) : (
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-elevated)] text-[var(--secondary-text)]">
              <BookOpen size={28} aria-hidden="true" />
            </div>
          )}
          <div>
            <h1 className="font-serif text-3xl text-[var(--text-main)]">{club.name}</h1>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge variant={club.visibility === 'PRIVATE' ? 'muted' : 'default'}>
                {club.visibility === 'PRIVATE' ? 'Private' : 'Public'}
              </Badge>
              {club.visibility === 'PUBLIC' && club.membershipPolicy && (
                <Badge variant="muted">
                  {club.membershipPolicy === 'OPEN' ? 'Open to join' : 'Approval required'}
                </Badge>
              )}
              <Badge variant="primary">{isOwner ? 'Owner' : 'Member'}</Badge>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isOwner && user && (
            <>
              <Button
                variant="primary"
                size="sm"
                onClick={() => setInviteModalOpen(true)}
                aria-label="Invite reader"
              >
                <UserPlus size={16} aria-hidden="true" />
                <span className="ml-1.5">Invite</span>
              </Button>
              <Link
                to={ROUTES.CLUB_SETTINGS(id)}
                className="inline-flex h-8 items-center gap-1.5 rounded border border-[var(--border)] px-3 text-sm font-medium text-[var(--text-muted)] hover:border-[var(--primary)] hover:text-[var(--primary)]"
                aria-label="Club settings"
              >
                <Settings size={16} aria-hidden="true" /> Settings
              </Link>
            </>
          )}
          {!isOwner ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setActionError(null);
                setConfirmAction({ type: 'leave' });
              }}
              aria-label="Leave club"
            >
              <LogOut size={16} aria-hidden="true" />
              <span className="ml-1.5">Leave club</span>
            </Button>
          ) : (
            <span
              className="text-xs text-[var(--text-muted)]"
              title="Transfer ownership to another member before leaving."
            >
              Transfer ownership before leaving
            </span>
          )}
        </div>
      </header>

      <section aria-label="Club description" className="card mb-6 p-5">
        <p className="whitespace-pre-line text-sm leading-6 text-[var(--text-muted)]">
          {club.description}
        </p>
        {club.interests.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Club genres">
            {club.interests.map((genre) => (
              <li key={genre.id}>
                <Badge variant="muted">{genre.name}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
        {/* Group chat */}
        <section aria-label="Club group chat" className="card flex flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
            <h2 className="font-serif text-xl text-[var(--text-main)]">Group chat</h2>
            <span className="text-xs text-[var(--text-muted)]">
              {club.memberCount} {club.memberCount === 1 ? 'member' : 'members'}
            </span>
          </div>
          {club.conversationId ? (
            <ClubChatPanel
              conversationId={club.conversationId}
              onAccessRevoked={() => setAccessRevoked(true)}
            />
          ) : (
            <div className="p-6">
              <EmptyState title="Group conversation unavailable." />
            </div>
          )}
        </section>

        {/* Members & invitations sidebar */}
        <aside className="flex flex-col gap-6">
          <section aria-label="Club members" className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-serif text-xl text-[var(--text-main)]">
                <Users size={18} aria-hidden="true" />
                Members ({members.length || club.memberCount})
              </h2>
            </div>

            {membersQuery.isPending ? (
              <LoadingState label="Loading members…" />
            ) : membersQuery.isError ? (
              <ErrorState
                message="Couldn't load club members."
                onRetry={() => void membersQuery.refetch()}
              />
            ) : members.length === 0 ? (
              <EmptyState title="No members found." />
            ) : (
              <ul className="space-y-3" aria-label="Active club members">
                {members.map((member) => {
                  const isSelf = member.user.id === user?.id;
                  return (
                    <li
                      key={member.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-[var(--border)] bg-[var(--surface)] p-2.5"
                    >
                      <Link
                        to={ROUTES.PROFILE(member.user.username)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 hover:text-[var(--primary)]"
                      >
                        <Avatar
                          src={member.user.avatarUrl}
                          alt={member.user.displayName}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[var(--text-main)]">
                            {member.user.displayName}
                          </p>
                          <p className="truncate text-xs text-[var(--text-muted)]">
                            @{member.user.username}
                          </p>
                        </div>
                      </Link>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {member.role === 'OWNER' && <Badge variant="primary">Owner</Badge>}
                        {isOwner && !isSelf && member.role !== 'OWNER' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setActionError(null);
                                setConfirmAction({ type: 'transfer', member });
                              }}
                              title={`Transfer ownership to ${member.user.displayName}`}
                              aria-label={`Transfer ownership to ${member.user.displayName}`}
                              className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--primary)]"
                            >
                              <Crown size={15} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActionError(null);
                                setConfirmAction({ type: 'remove', member });
                              }}
                              title={`Remove ${member.user.displayName}`}
                              aria-label={`Remove ${member.user.displayName}`}
                              className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-elevated)] hover:text-red-500"
                            >
                              <UserMinus size={15} aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {isOwner && (
            <PendingInvitationsSidebar
              clubId={club.id}
              invitations={pendingInvitationsQuery.data ?? []}
              isLoading={pendingInvitationsQuery.isPending}
              isError={pendingInvitationsQuery.isError}
              onRetry={() => void pendingInvitationsQuery.refetch()}
            />
          )}
        </aside>
      </div>

      {/* Confirmation Dialogs */}
      {confirmAction && (
        <Dialog
          open
          onClose={() => setConfirmAction(null)}
          title={
            confirmAction.type === 'leave'
              ? 'Leave this club?'
              : confirmAction.type === 'remove'
              ? `Remove ${confirmAction.member.user.displayName}?`
              : `Transfer ownership to ${confirmAction.member.user.displayName}?`
          }
        >
          <div className="space-y-4">
            <p className="text-sm text-[var(--text-muted)]">
              {confirmAction.type === 'leave' &&
                'You will lose access to the member list and group chat immediately. You can rejoin later if the club allows it.'}
              {confirmAction.type === 'remove' &&
                `${confirmAction.member.user.displayName} will immediately lose access to this club and its group chat.`}
              {confirmAction.type === 'transfer' &&
                `${confirmAction.member.user.displayName} will become the club owner and you will become a regular member.`}
            </p>
            {actionError && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {actionError}
              </p>
            )}
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => setConfirmAction(null)} disabled={isMutating}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={() => void handleConfirm()}
                disabled={isMutating}
              >
                {confirmAction.type === 'leave'
                  ? 'Leave club'
                  : confirmAction.type === 'remove'
                  ? 'Remove member'
                  : 'Transfer ownership'}
              </Button>
            </div>
          </div>
        </Dialog>
      )}

      {/* Owner Invite Modal */}
      {isOwner && inviteModalOpen && (
        <InviteReaderDialog
          club={club}
          members={members}
          onClose={() => setInviteModalOpen(false)}
        />
      )}
    </main>
  );
}

/* ═══════════ Group Chat Panel ═══════════ */

function ClubChatPanel({
  conversationId,
  onAccessRevoked,
}: {
  conversationId: string;
  onAccessRevoked: () => void;
}) {
  const messagesQuery = useMessages(conversationId);
  const sendMutation = useSendMessage();
  const markReadMutation = useMarkConversationRead();
  const [realtimeMessages, setRealtimeMessages] = useState<MessageDTO[]>([]);
  const [draft, setDraft] = useState('');
  const [failedBody, setFailedBody] = useState<string | null>(null);
  const [liveNotice, setLiveNotice] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setRealtimeMessages([]);
    setFailedBody(null);
    markReadMutation.mutate(conversationId);
  }, [conversationId]); // eslint-disable-line react-hooks/exhaustive-deps

  useConversationRealtime(conversationId, {
    onMessage: (incoming: RealtimeMessage) => {
      const normalized: MessageDTO = {
        id: incoming.id,
        conversationId: incoming.conversationId,
        sender: incoming.sender ?? null,
        body: incoming.body,
        createdAt: incoming.createdAt,
        isMine: incoming.isMine,
      };
      setRealtimeMessages((prev) =>
        prev.some((m) => m.id === normalized.id) ? prev : [...prev, normalized]
      );
      if (!incoming.isMine) {
        setLiveNotice(
          `New message from ${incoming.sender?.displayName ?? 'a club member'}: ${incoming.body}`
        );
        markReadMutation.mutate(conversationId);
      }
    },
    onMessagesRecovered: (page) => {
      const recovered = page.items.map<MessageDTO>((m) => ({
        id: m.id,
        conversationId: m.conversationId,
        sender: m.sender ?? null,
        body: m.body,
        createdAt: m.createdAt,
        isMine: m.isMine,
      }));
      setRealtimeMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const next = [...prev];
        for (const item of recovered) {
          if (!seen.has(item.id)) next.push(item);
        }
        return next;
      });
    },
    onAccessRevoked,
  });

  const messages = useMemo(() => {
    const pages = messagesQuery.data?.pages ?? [];
    const chronologicalPages = [...pages].reverse().flatMap((page) => [...page.items].reverse());
    const map = new Map<string, MessageDTO>();
    for (const msg of chronologicalPages) map.set(msg.id, msg);
    for (const msg of realtimeMessages) map.set(msg.id, msg);
    return Array.from(map.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [messagesQuery.data, realtimeMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages.length]);

  async function submitBody(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setFailedBody(null);
    try {
      const sent = await sendMutation.mutateAsync({ conversationId, body: trimmed });
      setRealtimeMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      setDraft('');
    } catch {
      setFailedBody(trimmed);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitBody(draft);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <div role="status" aria-live="polite" className="sr-only">
        {liveNotice}
      </div>

      <div className="flex max-h-[28rem] min-h-[16rem] flex-1 flex-col gap-3 overflow-y-auto p-5">
        {messagesQuery.hasNextPage && (
          <div className="flex justify-center">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void messagesQuery.fetchNextPage()}
              disabled={messagesQuery.isFetchingNextPage}
            >
              {messagesQuery.isFetchingNextPage ? 'Loading older messages…' : 'Load older messages'}
            </Button>
          </div>
        )}

        {messagesQuery.isPending ? (
          <LoadingState label="Loading messages…" />
        ) : messagesQuery.isError ? (
          <ErrorState
            message="Couldn't load club messages."
            onRetry={() => void messagesQuery.refetch()}
          />
        ) : messages.length === 0 ? (
          <EmptyState
            title="No messages yet."
            description="Say hello and kick off the club discussion."
          />
        ) : (
          <ul className="space-y-3" aria-label="Club messages">
            {messages.map((msg) => (
              <li
                key={msg.id}
                className={`flex flex-col ${msg.isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={[
                    'max-w-[85%] rounded-lg px-3.5 py-2.5 text-sm',
                    msg.isMine
                      ? 'bg-[var(--primary)] text-[var(--espresso)]'
                      : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-main)]',
                  ].join(' ')}
                >
                  {!msg.isMine && (
                    <p className="mb-1 text-xs font-semibold text-[var(--secondary-text)]">
                      {msg.sender?.displayName ?? 'Deleted user'}
                    </p>
                  )}
                  <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                </div>
                <span className="mt-1 text-[11px] text-[var(--text-muted)]">
                  {relativeTime(msg.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitBody(draft);
        }}
        className="border-t border-[var(--border)] p-4"
      >
        {failedBody && (
          <div className="mb-2 flex items-center justify-between gap-2 text-xs text-red-600 dark:text-red-400">
            <span>Message failed to send.</span>
            <button
              type="button"
              onClick={() => void submitBody(failedBody)}
              className="underline hover:opacity-80"
            >
              Retry
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <label htmlFor="club-message-input" className="sr-only">
            Message the club
          </label>
          <Textarea
            id="club-message-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            maxLength={LIMITS.MESSAGE_MAX}
            rows={2}
            placeholder="Write a message to the club…"
            className="min-h-[44px] flex-1"
          />
          <Button
            type="submit"
            variant="primary"
            disabled={!draft.trim() || sendMutation.isPending}
            aria-label="Send message"
          >
            <Send size={16} aria-hidden="true" />
          </Button>
        </div>
      </form>
    </div>
  );
}

/* ═══════════ Pending Invitations Sidebar ═══════════ */

function PendingInvitationsSidebar({
  invitations,
  isLoading,
  isError,
  onRetry,
}: {
  clubId: string;
  invitations: Array<{
    id: string;
    status: string;
    isExpired: boolean;
    invitee?: { id: string; username: string; displayName: string; avatarUrl: string | null };
  }>;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  const cancelMutation = useCancelInvitation();
  const pending = invitations.filter((inv) => inv.status === 'PENDING' && !inv.isExpired);

  return (
    <section aria-label="Pending invitations" className="card p-5">
      <h2 className="mb-3 font-serif text-xl text-[var(--text-main)]">Pending invitations</h2>
      {cancelMutation.isError && (
        <p role="alert" className="mb-3 text-xs text-red-600 dark:text-red-400">
          Could not cancel invitation. Please try again.
        </p>
      )}
      {isLoading ? (
        <LoadingState label="Loading invitations…" />
      ) : isError ? (
        <ErrorState message="Couldn't load pending invitations." onRetry={onRetry} />
      ) : pending.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">No pending invitations.</p>
      ) : (
        <ul className="space-y-2.5" aria-label="Club pending invitations">
          {pending.map((inv) => (
            <li
              key={inv.id}
              className="flex items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] p-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-[var(--text-main)]">
                  {inv.invitee?.displayName ?? 'Invited reader'}
                </p>
                {inv.invitee?.username && (
                  <p className="truncate text-xs text-[var(--text-muted)]">
                    @{inv.invitee.username}
                  </p>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => cancelMutation.mutate(inv.id)}
                disabled={cancelMutation.isPending}
                aria-label={`Cancel invitation for ${inv.invitee?.displayName ?? 'reader'}`}
              >
                <X size={14} aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ═══════════ Invite Reader Dialog ═══════════ */

function InviteReaderDialog({
  club,
  members,
  onClose,
}: {
  club: ClubDetailDTO;
  members: ClubMemberDTO[];
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const readersQuery = useReaders({ q: query.trim() }, query.trim().length >= 2);
  const inviteMutation = useInviteToClub();

  const memberIds = useMemo(() => new Set(members.map((m) => m.user.id)), [members]);
  const readers = (readersQuery.data?.pages.flatMap((p) => p.items) ?? []).filter(
    (r) => !memberIds.has(r.id)
  );

  async function handleInvite(userId: string) {
    setErrorMsg(null);
    try {
      await inviteMutation.mutateAsync({ clubId: club.id, userId });
      setInvitedIds((prev) => new Set(prev).add(userId));
    } catch {
      setErrorMsg('Could not send invitation. They may already have a pending invitation.');
    }
  }

  return (
    <Dialog open onClose={onClose} title={`Invite readers to ${club.name}`}>
      <div className="space-y-4">
        <div>
          <label htmlFor="invite-reader-search" className="mb-1.5 block text-sm font-medium text-[var(--text-main)]">
            Search by name or username
          </label>
          <Input
            id="invite-reader-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type at least 2 characters…"
          />
        </div>

        {errorMsg && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {errorMsg}
          </p>
        )}

        {query.trim().length < 2 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Search for a reader to send a 30-day club invitation.
          </p>
        ) : readersQuery.isPending ? (
          <LoadingState label="Searching readers…" />
        ) : readers.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No matching readers available to invite.</p>
        ) : (
          <ul className="max-h-60 space-y-2 overflow-y-auto" aria-label="Search results">
            {readers.map((reader) => {
              const sent = invitedIds.has(reader.id);
              return (
                <li
                  key={reader.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-[var(--border)] p-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar src={reader.avatarUrl} alt={reader.displayName} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--text-main)]">
                        {reader.displayName}
                      </p>
                      <p className="truncate text-xs text-[var(--text-muted)]">@{reader.username}</p>
                    </div>
                  </div>
                  <Button
                    variant={sent ? 'outline' : 'primary'}
                    size="sm"
                    disabled={sent || inviteMutation.isPending}
                    onClick={() => void handleInvite(reader.id)}
                  >
                    {sent ? 'Invited' : 'Invite'}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Dialog>
  );
}
