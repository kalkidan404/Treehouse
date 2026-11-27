import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { BookOpen, Flag, LockKeyhole, MapPin, MessageSquare, Pencil, ShieldBan, Users } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Avatar } from '../../components/ui/Avatar';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { EmptyState } from '../../components/common/EmptyState';
import { ErrorState } from '../../components/common/ErrorState';
import { LoadingState } from '../../components/common/LoadingState';
import { RelationshipButton } from '../../components/common/RelationshipButton';
import { ReportDialog } from '../../components/common/ReportDialog';
import { Shelf } from '../../components/common/Shelf';
import { CurrentlyReadingCorner } from '../../components/profile/CurrentlyReadingCorner';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../lib/axios';
import { ROUTES } from '../../constants';
import {
  useProfile,
  useProfileClubs,
  useProfileCollection,
  useProfileFriends,
  useProfileListings,
} from '../../hooks/useProfile';
import type { ClubSummaryDTO, CollectionItemDTO, FriendshipDTO } from '../../types/api';

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [reportOpen, setReportOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [blockError, setBlockError] = useState<string | null>(null);

  const profileQuery = useProfile(username);
  const listingsQuery = useProfileListings(username);
  const canViewPublicSections = profileQuery.isSuccess;
  const collectionQuery = useProfileCollection(username, canViewPublicSections);
  const friendsQuery = useProfileFriends(username, canViewPublicSections);
  const clubsQuery = useProfileClubs(username, canViewPublicSections);

  if (profileQuery.status === 'pending') {
    return <LoadingState label="Loading reader profile…" />;
  }

  if (profileQuery.status === 'error' || !profileQuery.data) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <ErrorState message="Couldn't load this profile." onRetry={profileQuery.refetch} />
      </div>
    );
  }

  const profile = profileQuery.data;
  const location = [profile.city, profile.country].filter(Boolean).join(', ');
  const listingStatus = listingsQuery.status === 'pending' ? 'loading' : listingsQuery.status;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <header className="card p-5 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <Avatar
            src={profile.avatarUrl}
            alt={profile.displayName}
            size="xl"
            className="w-24 h-24 text-2xl"
          />
          <div className="min-w-0 flex-1">
            <h1 className="font-serif text-3xl sm:text-4xl text-[var(--text-main)] break-words">
              {profile.displayName}
            </h1>
            <p className="text-sm text-[var(--text-muted)] mt-1">@{profile.username}</p>
            {location && (
              <p className="inline-flex items-center gap-1.5 text-sm text-[var(--text-muted)] mt-3">
                <MapPin size={16} aria-hidden="true" />
                <span>{location}</span>
              </p>
            )}
          </div>
          {profile.isMe ? (
            <Link
              to={ROUTES.SETTINGS}
              className="btn-outline h-10 px-4 rounded-md inline-flex items-center justify-center gap-2 text-sm shrink-0"
            >
              <Pencil size={16} aria-hidden="true" />
              Edit profile
            </Link>
          ) : (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <RelationshipButton profile={profile} />
              {user && profile.viewer?.canMessage && profile.viewer?.conversationId && (
                <Link
                  to={ROUTES.CONVERSATION(profile.viewer.conversationId)}
                  className="btn-outline h-9 px-3 rounded-md inline-flex items-center justify-center gap-1.5 text-sm"
                >
                  <MessageSquare size={14} aria-hidden="true" />
                  Message
                </Link>
              )}
              {user && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setReportOpen(true)}
                    aria-label="Report user"
                  >
                    <Flag size={14} aria-hidden="true" />
                    <span className="ml-1.5">Report</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setBlockError(null);
                      setBlockOpen(true);
                    }}
                    aria-label="Block user"
                  >
                    <ShieldBan size={14} aria-hidden="true" />
                    <span className="ml-1.5">Block</span>
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)] mt-8">
        <div className="min-w-0">
          <ProfileSection title="About">
            <p className="text-sm leading-6 text-[var(--text-main)] whitespace-pre-wrap break-words">
              {profile.bio || 'This reader hasn’t shared a bio yet.'}
            </p>
          </ProfileSection>

          <ProfileSection title="Interests">
            {profile.interests.length > 0 ? (
              <ul className="flex flex-wrap gap-2" aria-label="Reading interests">
                {profile.interests.map((interest) => (
                  <li
                    key={interest.id}
                    className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-sm text-[var(--text-main)]"
                  >
                    {interest.name}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">No interests added yet.</p>
            )}
          </ProfileSection>

          <ProfileSection title="Currently reading">
            <CurrentlyReadingCorner
              displayName={profile.displayName}
              title={profile.currentReadingTitle}
              author={profile.currentReadingAuthor}
              isMe={profile.isMe}
            />
          </ProfileSection>

          <ProfileSection title="Active listings">
            <Shelf
              listings={listingsQuery.data ?? []}
              status={listingStatus}
              onRetry={listingsQuery.refetch}
              emptyTitle="No active listings yet."
              emptyDescription="Books this reader is sharing will appear here."
              aria-label="Active listings"
            />
          </ProfileSection>
        </div>

        <aside className="flex flex-col gap-8 min-w-0">
          <ProfileSection title="Personal collection">
            <CollectionSection
              data={collectionQuery.data}
              status={collectionQuery.status}
              onRetry={collectionQuery.refetch}
            />
          </ProfileSection>

          <ProfileSection title="Friends">
            <FriendsSection
              data={friendsQuery.data}
              status={friendsQuery.status}
              onRetry={friendsQuery.refetch}
            />
          </ProfileSection>

          <ProfileSection title="Book clubs">
            <ClubsSection
              data={clubsQuery.data}
              status={clubsQuery.status}
              onRetry={clubsQuery.refetch}
            />
          </ProfileSection>
        </aside>
      </div>

      {user && !profile.isMe && (
        <>
          <ReportDialog
            open={reportOpen}
            onClose={() => setReportOpen(false)}
            targetType="USER"
            targetId={profile.id}
            targetLabel={`@${profile.username}`}
          />
          <Dialog
            open={blockOpen}
            onClose={() => setBlockOpen(false)}
            title={`Block ${profile.displayName}?`}
          >
            <div className="space-y-4">
              <p className="text-sm text-[var(--text-muted)]">
                Blocking @{profile.username} prevents book requests, friendship requests, club
                invitations, and new messages between you. You can unblock them later in Settings.
              </p>
              {blockError && (
                <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                  {blockError}
                </p>
              )}
              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={() => setBlockOpen(false)} disabled={blocking}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  disabled={blocking}
                  onClick={async () => {
                    setBlocking(true);
                    setBlockError(null);
                    try {
                      await apiClient.post('/safety/blocks', { userId: profile.id });
                      await Promise.all([
                        queryClient.invalidateQueries({ queryKey: ['readers'] }),
                        queryClient.invalidateQueries({ queryKey: ['profile'] }),
                        queryClient.invalidateQueries({ queryKey: ['friend-requests'] }),
                        queryClient.invalidateQueries({ queryKey: ['conversations'] }),
                        queryClient.invalidateQueries({ queryKey: ['listings'] }),
                      ]);
                      setBlockOpen(false);
                      navigate(ROUTES.COMMUNITY);
                    } catch {
                      setBlockError('Could not block this user. Please try again.');
                    } finally {
                      setBlocking(false);
                    }
                  }}
                >
                  {blocking ? 'Blocking…' : 'Block user'}
                </Button>
              </div>
            </div>
          </Dialog>
        </>
      )}
    </div>
  );
}

function ProfileSection({ title, children }: { title: string; children: React.ReactNode }) {
  const id = title.toLowerCase().replace(/\s+/g, '-') + '-heading';

  return (
    <section aria-labelledby={id} className="mb-8 last:mb-0">
      <h2 id={id} className="font-serif text-2xl text-[var(--text-main)] mb-4">
        {title}
      </h2>
      {children}
    </section>
  );
}

function CollectionSection({
  data,
  status,
  onRetry,
}: {
  data: CollectionItemDTO[] | undefined;
  status: 'pending' | 'error' | 'success';
  onRetry: () => void;
}) {
  if (status === 'pending') return <LoadingState label="Loading collection…" />;
  if (status === 'error') return <ErrorState message="Couldn't load this collection." onRetry={onRetry} />;
  if (!data || data.length === 0) {
    return (
      <EmptyState
        title="No books in this collection yet."
        description="A personal collection is separate from books listed for sharing."
        className="py-8"
      />
    );
  }

  return (
    <ul className="flex flex-col gap-3" aria-label="Personal collection">
      {data.map((item) => (
        <li key={item.id} className="card p-4">
          <h3 className="font-serif text-base text-[var(--text-main)] break-words">{item.title}</h3>
          <p className="text-sm text-[var(--text-muted)] mt-1">{item.author}</p>
        </li>
      ))}
    </ul>
  );
}

function FriendsSection({
  data,
  status,
  onRetry,
}: {
  data: FriendshipDTO[] | undefined;
  status: 'pending' | 'error' | 'success';
  onRetry: () => void;
}) {
  if (status === 'pending') return <LoadingState label="Loading friends…" />;
  if (status === 'error') return <ErrorState message="Couldn't load these friends." onRetry={onRetry} />;
  if (!data || data.length === 0) {
    return <EmptyState title="No friends to show yet." className="py-8" />;
  }

  return (
    <ul className="flex flex-col gap-3" aria-label="Friends">
      {data.map(({ id, friend }) => (
        <li key={id}>
          <Link
            to={ROUTES.PROFILE(friend.username)}
            className="card p-3 flex items-center gap-3 hover:border-[var(--border-strong)] transition-colors"
          >
            <Avatar src={friend.avatarUrl} alt={friend.displayName} size="md" />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-[var(--text-main)] truncate">
                {friend.displayName}
              </span>
              <span className="block text-xs text-[var(--text-muted)] truncate">
                @{friend.username}
              </span>
            </span>
            <Users size={16} className="ml-auto text-[var(--secondary-text)] shrink-0" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ClubsSection({
  data,
  status,
  onRetry,
}: {
  data: ClubSummaryDTO[] | undefined;
  status: 'pending' | 'error' | 'success';
  onRetry: () => void;
}) {
  if (status === 'pending') return <LoadingState label="Loading clubs…" />;
  if (status === 'error') return <ErrorState message="Couldn't load these clubs." onRetry={onRetry} />;
  if (!data || data.length === 0) {
    return <EmptyState title="No book clubs to show yet." className="py-8" />;
  }

  return (
    <ul className="flex flex-col gap-3" aria-label="Book clubs">
      {data.map((club) => (
        <li key={club.id}>
          <Link
            to={club.visibility === 'PRIVATE' ? ROUTES.CLUB_SPACE(club.id) : ROUTES.CLUB(club.id)}
            className="card p-3 flex items-center gap-3 hover:border-[var(--border-strong)] transition-colors"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[var(--surface-elevated)] text-[var(--secondary-text)]">
              <BookOpen size={18} aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-sm font-medium text-[var(--text-main)] truncate">
                <span className="truncate">{club.name}</span>
                {club.visibility === 'PRIVATE' && (
                  <LockKeyhole size={13} aria-label="Private club" className="shrink-0 text-[var(--text-muted)]" />
                )}
              </span>
              <span className="block text-xs text-[var(--text-muted)] mt-0.5">
                {club.memberCount} {club.memberCount === 1 ? 'member' : 'members'}
              </span>
            </div>
            {club.visibility === 'PRIVATE' && (
              <Badge variant="muted">Private</Badge>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
