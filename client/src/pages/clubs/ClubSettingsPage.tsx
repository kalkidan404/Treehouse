import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, AlertTriangle } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { FormField } from '../../components/ui/FormField';
import { Input } from '../../components/ui/Input';
import { Textarea } from '../../components/ui/Textarea';
import { Dialog } from '../../components/ui/Dialog';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorState } from '../../components/common/ErrorState';
import { useGenres } from '../../hooks/useGenres';
import {
  useClubDetail,
  useRemoveClubCover,
  useUpdateClub,
  useUploadClubCover,
} from '../../hooks/useClubs';
import {
  useClubJoinRequests,
  useApproveJoinRequest,
  useRejectJoinRequest,
} from '../../hooks/useClubJoinRequests';
import { OwnerJoinRequestsList } from './ClubRequestsPage';
import { useAuth } from '../../context/AuthContext';
import { ROUTES, LIMITS } from '../../constants';
import type { ClubDetailDTO } from '../../types/api';

type Visibility = 'PUBLIC' | 'PRIVATE';
type Policy = 'OPEN' | 'APPROVAL_REQUIRED';

export default function ClubSettingsPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const clubQuery = useClubDetail(id, Boolean(id));

  if (!id) return <PageShell><ErrorState message="Club not found." /></PageShell>;
  if (clubQuery.isPending) return <PageShell><LoadingState label="Loading club settings…" /></PageShell>;
  if (clubQuery.isError) return <PageShell><ErrorState message="Could not load club settings." onRetry={() => void clubQuery.refetch()} /></PageShell>;

  const club = clubQuery.data;
  if (!club) return <PageShell><ErrorState message="Club not found." /></PageShell>;

  // Only the owner can access settings
  if (!user || club.role !== 'OWNER') {
    return (
      <PageShell>
        <ErrorState message="Only the club owner can access settings." />
        <div className="mt-4">
          <Link to={ROUTES.CLUB(id)} className="text-sm text-[var(--primary)] hover:underline">
            ← Back to club
          </Link>
        </div>
      </PageShell>
    );
  }

  return <ClubSettingsForm club={club} />;
}

function ClubSettingsForm({ club }: { club: ClubDetailDTO }) {
  const navigate = useNavigate();
  const genresQuery = useGenres();
  const updateMutation = useUpdateClub();
  const uploadCoverMutation = useUploadClubCover();
  const removeCoverMutation = useRemoveClubCover();
  const [coverError, setCoverError] = useState<string | null>(null);
  const joinRequestsQuery = useClubJoinRequests(club.id, club.visibility === 'PUBLIC');
  const approveMutation = useApproveJoinRequest();
  const rejectMutation = useRejectJoinRequest();
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);

  const [name, setName] = useState(club.name);
  const [description, setDescription] = useState(club.description);
  const [visibility, setVisibility] = useState<Visibility>(club.visibility as Visibility);
  const [policy, setPolicy] = useState<Policy>(
    (club.membershipPolicy as Policy | null) ?? 'APPROVAL_REQUIRED'
  );
  const [selectedGenreIds, setSelectedGenreIds] = useState<number[]>(
    club.interests.map((g) => g.id)
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmDialog, setConfirmDialog] = useState<{
    type: 'public-to-private' | 'private-to-public' | 'policy';
    pendingVisibility?: Visibility;
    pendingPolicy?: Policy;
  } | null>(null);

  // Keep local state in sync when club detail reloads
  useEffect(() => {
    setName(club.name);
    setDescription(club.description);
    setVisibility(club.visibility as Visibility);
    setPolicy((club.membershipPolicy as Policy | null) ?? 'APPROVAL_REQUIRED');
    setSelectedGenreIds(club.interests.map((g) => g.id));
  }, [club.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function validate() {
    const e: Record<string, string> = {};
    if (name.trim().length < 3) e.name = 'Club name must be at least 3 characters.';
    if (name.trim().length > 80) e.name = 'Club name must be at most 80 characters.';
    if (!description.trim()) e.description = 'Description is required.';
    if (description.trim().length > 1000) e.description = 'Description must be at most 1000 characters.';
    return e;
  }

  function handleVisibilityChange(next: Visibility) {
    if (next === visibility) return;
    if (visibility === 'PUBLIC' && next === 'PRIVATE') {
      setConfirmDialog({ type: 'public-to-private', pendingVisibility: next });
    } else if (visibility === 'PRIVATE' && next === 'PUBLIC') {
      setConfirmDialog({ type: 'private-to-public', pendingVisibility: next });
    } else {
      setVisibility(next);
    }
  }

  function handlePolicyChange(next: Policy) {
    if (next === policy) return;
    setConfirmDialog({ type: 'policy', pendingPolicy: next });
  }

  function confirmTransition() {
    if (!confirmDialog) return;
    if (confirmDialog.pendingVisibility) setVisibility(confirmDialog.pendingVisibility);
    if (confirmDialog.pendingPolicy) setPolicy(confirmDialog.pendingPolicy);
    setConfirmDialog(null);
  }

  function toggleGenre(id: number) {
    setSelectedGenreIds((prev) =>
      prev.includes(id)
        ? prev.filter((g) => g !== id)
        : prev.length < LIMITS.CLUB_INTERESTS_MAX
        ? [...prev, id]
        : prev
    );
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const e = validate();
    if (Object.keys(e).length > 0) { setErrors(e); return; }
    setErrors({});
    try {
      await updateMutation.mutateAsync({
        clubId: club.id,
        name: name.trim(),
        description: description.trim(),
        visibility,
        membershipPolicy: visibility === 'PUBLIC' ? policy : null,
        genreIds: selectedGenreIds,
      });
      navigate(ROUTES.CLUB_SPACE(club.id));
    } catch {
      setErrors({ submit: 'Could not save settings. Please try again.' });
    }
  }

  return (
    <main id="main-content" className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <Link
        to={ROUTES.CLUB_SPACE(club.id)}
        className="mb-6 inline-flex items-center gap-2 text-sm text-[var(--text-muted)] hover:text-[var(--primary)]"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Back to member space
      </Link>

      <header className="mb-8">
        <h1 className="font-serif text-3xl text-[var(--text-main)]">Club Settings</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">{club.name}</p>
      </header>

      {/* Cover Photo Management */}
      <section aria-label="Club cover" className="card mb-6 p-6 sm:p-8">
        <h2 className="mb-3 font-serif text-xl text-[var(--text-main)]">Cover image</h2>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          {club.coverUrl ? (
            <img
              src={club.coverUrl}
              alt={`${club.name} cover`}
              className="h-24 w-40 rounded-md object-cover border border-[var(--border)]"
            />
          ) : (
            <div className="flex h-24 w-40 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] text-xs text-[var(--text-muted)]">
              No cover image
            </div>
          )}
          <div className="flex flex-col gap-2">
            <label htmlFor="settings-club-cover" className="sr-only">
              Upload club cover
            </label>
            <input
              id="settings-club-cover"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploadCoverMutation.isPending || removeCoverMutation.isPending}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > LIMITS.IMAGE_SIZE_MB * 1024 * 1024) {
                  setCoverError(`Cover must be ${LIMITS.IMAGE_SIZE_MB} MB or smaller.`);
                  return;
                }
                setCoverError(null);
                uploadCoverMutation.mutate(
                  { clubId: club.id, file },
                  { onError: () => setCoverError('Could not upload cover image.') }
                );
              }}
              className="block text-sm text-[var(--text-muted)] file:mr-3 file:rounded-md file:border file:border-[var(--border)] file:bg-[var(--surface)] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[var(--text-main)]"
            />
            {club.coverUrl && (
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={removeCoverMutation.isPending || uploadCoverMutation.isPending}
                  onClick={() => {
                    setCoverError(null);
                    removeCoverMutation.mutate(club.id, {
                      onError: () => setCoverError('Could not remove cover image.'),
                    });
                  }}
                >
                  Remove cover
                </Button>
              </div>
            )}
            {coverError && (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                {coverError}
              </p>
            )}
          </div>
        </div>
      </section>

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="card space-y-6 p-6 sm:p-8">
        {/* Name */}
        <FormField label="Club name" htmlFor="club-name" error={errors.name} required>
          <Input
            id="club-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
          />
        </FormField>

        {/* Description */}
        <FormField label="Description" htmlFor="club-description" error={errors.description} required>
          <Textarea
            id="club-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={1000}
            rows={4}
          />
          <p className="mt-1 text-xs text-[var(--text-muted)]">{description.length}/1000</p>
        </FormField>

        {/* Visibility */}
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-[var(--text-main)]">Visibility</legend>
          <div className="space-y-2">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="radio"
                name="visibility"
                value="PUBLIC"
                checked={visibility === 'PUBLIC'}
                onChange={() => handleVisibilityChange('PUBLIC')}
                className="mt-0.5"
              />
              <div>
                <span className="text-sm font-medium text-[var(--text-main)]">Public</span>
                <p className="text-xs text-[var(--text-muted)]">Anyone can discover and join or request to join.</p>
              </div>
            </label>
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="radio"
                name="visibility"
                value="PRIVATE"
                checked={visibility === 'PRIVATE'}
                onChange={() => handleVisibilityChange('PRIVATE')}
                className="mt-0.5"
              />
              <div>
                <span className="text-sm font-medium text-[var(--text-main)]">Private</span>
                <p className="text-xs text-[var(--text-muted)]">Only visible to invited members.</p>
              </div>
            </label>
          </div>
        </fieldset>

        {/* Membership policy (public only) */}
        {visibility === 'PUBLIC' && (
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-[var(--text-main)]">Membership policy</legend>
            <div className="space-y-2">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="radio"
                  name="policy"
                  value="APPROVAL_REQUIRED"
                  checked={policy === 'APPROVAL_REQUIRED'}
                  onChange={() => handlePolicyChange('APPROVAL_REQUIRED')}
                  className="mt-0.5"
                />
                <div>
                  <span className="text-sm font-medium text-[var(--text-main)]">Approval required</span>
                  <p className="text-xs text-[var(--text-muted)]">You approve or reject each join request.</p>
                </div>
              </label>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="radio"
                  name="policy"
                  value="OPEN"
                  checked={policy === 'OPEN'}
                  onChange={() => handlePolicyChange('OPEN')}
                  className="mt-0.5"
                />
                <div>
                  <span className="text-sm font-medium text-[var(--text-main)]">Open</span>
                  <p className="text-xs text-[var(--text-muted)]">Anyone can join immediately without approval.</p>
                </div>
              </label>
            </div>
          </fieldset>
        )}

        {/* Reading interests */}
        <div>
          <p className="mb-2 text-sm font-medium text-[var(--text-main)]">
            Reading interests{' '}
            <span className="font-normal text-[var(--text-muted)]">(up to {LIMITS.CLUB_INTERESTS_MAX})</span>
          </p>
          {genresQuery.isPending ? (
            <p className="text-xs text-[var(--text-muted)]">Loading genres…</p>
          ) : (
            <ul className="flex flex-wrap gap-2" aria-label="Genre interests">
              {(genresQuery.data ?? []).map((genre) => {
                const selected = selectedGenreIds.includes(genre.id);
                return (
                  <li key={genre.id}>
                    <button
                      type="button"
                      onClick={() => toggleGenre(genre.id)}
                      aria-pressed={selected}
                      disabled={!selected && selectedGenreIds.length >= LIMITS.CLUB_INTERESTS_MAX}
                      className={[
                        'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                        selected
                          ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--espresso)]'
                          : 'border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--primary)] hover:text-[var(--primary)]',
                        (!selected && selectedGenreIds.length >= LIMITS.CLUB_INTERESTS_MAX) ? 'opacity-50 cursor-not-allowed' : '',
                      ].join(' ')}
                    >
                      {genre.name}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {errors.submit && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">{errors.submit}</p>
        )}

        <div className="flex justify-end gap-3 border-t border-[var(--border)] pt-6">
          <Button type="button" variant="outline" onClick={() => navigate(ROUTES.CLUB_SPACE(club.id))}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={updateMutation.isPending}>
            {updateMutation.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>

      {club.visibility === 'PUBLIC' && (
        <section aria-label="Pending join requests" className="mt-10">
          <h2 className="mb-4 font-serif text-2xl text-[var(--text-main)]">Pending join requests</h2>
          {(approveMutation.isError || rejectMutation.isError) && (
            <p role="alert" className="mb-3 text-sm text-red-600 dark:text-red-400">
              Could not process join request. Please try again.
            </p>
          )}
          <OwnerJoinRequestsList
            requests={joinRequestsQuery.data ?? []}
            isLoading={joinRequestsQuery.isPending}
            isError={joinRequestsQuery.isError}
            onRetry={() => void joinRequestsQuery.refetch()}
            approvingId={approvingId}
            rejectingId={rejectingId}
            onApprove={(requestId) => {
              setApprovingId(requestId);
              approveMutation.mutate(requestId, {
                onSettled: () => setApprovingId(null),
              });
            }}
            onReject={(requestId) => {
              setRejectingId(requestId);
              rejectMutation.mutate(requestId, {
                onSettled: () => setRejectingId(null),
              });
            }}
          />
        </section>
      )}

      {/* Confirmation dialogs for visibility/policy transitions */}
      {confirmDialog && (
        <Dialog
          open
          onClose={() => setConfirmDialog(null)}
          title={
            confirmDialog.type === 'public-to-private'
              ? 'Make club private?'
              : confirmDialog.type === 'private-to-public'
              ? 'Make club public?'
              : 'Change membership policy?'
          }
        >
          <div className="space-y-4">
            <div className="flex gap-3">
              <AlertTriangle size={20} className="mt-0.5 shrink-0 text-amber-500" aria-hidden="true" />
              <p className="text-sm text-[var(--text-muted)]">
                {confirmDialog.type === 'public-to-private' && (
                  <>
                    Making this club private will <strong>remove it from discovery</strong> immediately.
                    Active members keep access; pending join requests will be cancelled with a notification.
                    Pending invitations are preserved.
                  </>
                )}
                {confirmDialog.type === 'private-to-public' && (
                  <>
                    Making this club public will <strong>publish it in discovery</strong>.
                    Current members keep access. The membership policy will be set as configured below.
                  </>
                )}
                {confirmDialog.type === 'policy' && (
                  <>
                    Changing the membership policy affects <strong>future join requests only</strong>.
                    Pending requests are preserved for you to process.
                  </>
                )}
              </p>
            </div>
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => setConfirmDialog(null)}>Cancel</Button>
              <Button variant="primary" onClick={confirmTransition}>Confirm</Button>
            </div>
          </div>
        </Dialog>
      )}
    </main>
  );
}

function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <main id="main-content" className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      {children}
    </main>
  );
}
