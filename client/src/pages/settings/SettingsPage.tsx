import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BookMarked, ShieldBan, Trash2 } from 'lucide-react';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { FormField } from '../../components/ui/FormField';
import { Input } from '../../components/ui/Input';
import { Textarea } from '../../components/ui/Textarea';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorState } from '../../components/common/ErrorState';
import { useAuth, type AuthUser } from '../../context/AuthContext';
import { useGenres } from '../../hooks/useGenres';
import { apiClient } from '../../lib/axios';
import { LIMITS, ROUTES } from '../../constants';
import type { ApiEnvelope, CollectionItemDTO } from '../../types/api';

interface BlockedUserItem {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  blockedAt: string;
}

export default function SettingsPage() {
  const { user, updateUser, clearSession } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const genresQuery = useGenres();

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [city, setCity] = useState(user?.city ?? '');
  const [country, setCountry] = useState(user?.country ?? '');
  const [locationVisibility, setLocationVisibility] = useState<'PUBLIC' | 'HIDDEN'>(
    user?.locationVisibility ?? 'PUBLIC'
  );
  const [readingTitle, setReadingTitle] = useState(user?.currentReadingTitle ?? '');
  const [readingAuthor, setReadingAuthor] = useState(user?.currentReadingAuthor ?? '');
  const [interestIds, setInterestIds] = useState<number[]>(
    user?.interests.map((g) => g.id) ?? []
  );
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [colTitle, setColTitle] = useState('');
  const [colAuthor, setColAuthor] = useState('');
  const [colError, setColError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName);
    setBio(user.bio ?? '');
    setCity(user.city ?? '');
    setCountry(user.country ?? '');
    setLocationVisibility(user.locationVisibility);
    setReadingTitle(user.currentReadingTitle ?? '');
    setReadingAuthor(user.currentReadingAuthor ?? '');
    setInterestIds(user.interests.map((g) => g.id));
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const blocksQuery = useQuery({
    queryKey: ['safety', 'blocks'],
    queryFn: async () => {
      const res = await apiClient.get<ApiEnvelope<BlockedUserItem[]>>('/safety/blocks');
      return res.data.data;
    },
    enabled: Boolean(user),
  });

  const collectionQuery = useQuery({
    queryKey: ['collection', 'mine'],
    queryFn: async () => {
      const res = await apiClient.get<ApiEnvelope<CollectionItemDTO[]>>('/collection');
      return res.data.data;
    },
    enabled: Boolean(user),
  });

  const uploadAvatarMutation = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append('file', file);
      const res = await apiClient.put<ApiEnvelope<{ avatarUrl: string }>>('/users/me/avatar', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return res.data.data;
    },
    onSuccess: ({ avatarUrl }) => {
      updateUser({ avatarUrl });
      setAvatarError(null);
      void qc.invalidateQueries({ queryKey: ['profile'] });
    },
    onError: () => setAvatarError('Could not upload avatar image.'),
  });

  const removeAvatarMutation = useMutation({
    mutationFn: async () => {
      await apiClient.delete('/users/me/avatar');
    },
    onSuccess: () => {
      updateUser({ avatarUrl: null });
      setAvatarError(null);
      void qc.invalidateQueries({ queryKey: ['profile'] });
    },
    onError: () => setAvatarError('Could not remove avatar.'),
  });

  const addCollectionMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post<ApiEnvelope<CollectionItemDTO>>('/collection', {
        title: colTitle.trim(),
        author: colAuthor.trim(),
      });
      return res.data.data;
    },
    onSuccess: () => {
      setColTitle('');
      setColAuthor('');
      setColError(null);
      void qc.invalidateQueries({ queryKey: ['collection', 'mine'] });
      void qc.invalidateQueries({ queryKey: ['profile'] });
    },
    onError: () => setColError('Could not add book to collection.'),
  });

  const removeCollectionMutation = useMutation({
    mutationFn: async (itemId: string) => {
      await apiClient.delete(`/collection/${itemId}`);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['collection', 'mine'] });
      void qc.invalidateQueries({ queryKey: ['profile'] });
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.patch<ApiEnvelope<AuthUser>>('/users/me', {
        displayName: displayName.trim(),
        bio: bio.trim() || null,
        city: city.trim() || null,
        country: country.trim().toUpperCase() || null,
        locationVisibility,
        interestIds,
        currentlyReading:
          readingTitle.trim() || readingAuthor.trim()
            ? { title: readingTitle.trim(), author: readingAuthor.trim() }
            : null,
      });
      return res.data.data;
    },
    onSuccess: (updated) => {
      updateUser(updated);
      setProfileSaved(true);
      setProfileError(null);
      void qc.invalidateQueries({ queryKey: ['profile'] });
    },
    onError: () => {
      setProfileSaved(false);
      setProfileError('Could not save profile settings. Check your inputs and try again.');
    },
  });

  const unblockMutation = useMutation({
    mutationFn: async (userId: string) => {
      await apiClient.delete(`/safety/blocks/${userId}`);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['safety', 'blocks'] });
      void qc.invalidateQueries({ queryKey: ['readers'] });
      void qc.invalidateQueries({ queryKey: ['profile'] });
      void qc.invalidateQueries({ queryKey: ['listings'] });
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: async (password: string) => {
      await apiClient.delete('/users/me', { data: { password } });
    },
    onSuccess: () => {
      clearSession();
      navigate(ROUTES.HOME, { replace: true });
    },
    onError: () => {
      setDeleteError('Incorrect password or could not delete account. Please try again.');
    },
  });

  function toggleInterest(id: number) {
    setInterestIds((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : prev.length < LIMITS.INTERESTS_MAX
        ? [...prev, id]
        : prev
    );
  }

  function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    setProfileSaved(false);
    if (displayName.trim().length < LIMITS.DISPLAY_NAME_MIN) {
      setProfileError(`Display name must be at least ${LIMITS.DISPLAY_NAME_MIN} characters.`);
      return;
    }
    if (city.trim() && !country.trim()) {
      setProfileError('Please provide a 2-letter country code when setting a city.');
      return;
    }
    setProfileError(null);
    updateProfileMutation.mutate();
  }

  function handleDeleteSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!deletePassword) {
      setDeleteError('Please enter your password to confirm account deletion.');
      return;
    }
    setDeleteError(null);
    deleteAccountMutation.mutate(deletePassword);
  }

  return (
    <main id="main-content" className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <header className="mb-8">
        <h1 className="font-serif text-3xl text-[var(--text-main)]">Settings</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Manage your profile, privacy, blocked users, and account.
        </p>
      </header>

      <div className="space-y-8">
        {/* Avatar */}
        <section aria-label="Profile avatar" className="card p-6 sm:p-8">
          <h2 className="mb-4 font-serif text-2xl text-[var(--text-main)]">Profile photo</h2>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <Avatar src={user?.avatarUrl ?? null} alt={user?.displayName ?? 'Reader'} size="xl" />
            <div className="flex flex-col gap-2">
              <label htmlFor="settings-avatar-input" className="sr-only">
                Upload profile photo
              </label>
              <input
                id="settings-avatar-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploadAvatarMutation.isPending || removeAvatarMutation.isPending}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (file.size > LIMITS.IMAGE_SIZE_MB * 1024 * 1024) {
                    setAvatarError(`Avatar must be ${LIMITS.IMAGE_SIZE_MB} MB or smaller.`);
                    return;
                  }
                  setAvatarError(null);
                  uploadAvatarMutation.mutate(file);
                }}
                className="block text-sm text-[var(--text-muted)] file:mr-3 file:rounded-md file:border file:border-[var(--border)] file:bg-[var(--surface)] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[var(--text-main)]"
              />
              {user?.avatarUrl && (
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => removeAvatarMutation.mutate()}
                    disabled={removeAvatarMutation.isPending || uploadAvatarMutation.isPending}
                  >
                    Remove photo
                  </Button>
                </div>
              )}
              {avatarError && (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {avatarError}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Profile settings */}
        <section aria-label="Profile settings" className="card p-6 sm:p-8">
          <h2 className="mb-5 font-serif text-2xl text-[var(--text-main)]">Profile</h2>
          <form onSubmit={handleProfileSubmit} noValidate className="space-y-5">
            <FormField label="Display name" htmlFor="settings-display-name" required>
              <Input
                id="settings-display-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={LIMITS.DISPLAY_NAME_MAX}
              />
            </FormField>

            <FormField label="Bio" htmlFor="settings-bio">
              <Textarea
                id="settings-bio"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={LIMITS.BIO_MAX}
                rows={3}
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="City" htmlFor="settings-city">
                <Input
                  id="settings-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  maxLength={LIMITS.CITY_MAX}
                />
              </FormField>
              <FormField label="Country code (2 letters)" htmlFor="settings-country">
                <Input
                  id="settings-country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value.toUpperCase())}
                  maxLength={2}
                  placeholder="e.g. US"
                />
              </FormField>
            </div>

            <fieldset>
              <legend className="mb-2 text-sm font-medium text-[var(--text-main)]">
                Location visibility
              </legend>
              <div className="flex flex-wrap gap-6">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--text-main)]">
                  <input
                    type="radio"
                    name="locationVisibility"
                    value="PUBLIC"
                    checked={locationVisibility === 'PUBLIC'}
                    onChange={() => setLocationVisibility('PUBLIC')}
                  />
                  Public (shown on profile and listings)
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--text-main)]">
                  <input
                    type="radio"
                    name="locationVisibility"
                    value="HIDDEN"
                    checked={locationVisibility === 'HIDDEN'}
                    onChange={() => setLocationVisibility('HIDDEN')}
                  />
                  Hidden
                </label>
              </div>
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Currently reading (title)" htmlFor="settings-reading-title">
                <Input
                  id="settings-reading-title"
                  value={readingTitle}
                  onChange={(e) => setReadingTitle(e.target.value)}
                  maxLength={200}
                />
              </FormField>
              <FormField label="Currently reading (author)" htmlFor="settings-reading-author">
                <Input
                  id="settings-reading-author"
                  value={readingAuthor}
                  onChange={(e) => setReadingAuthor(e.target.value)}
                  maxLength={200}
                />
              </FormField>
            </div>

            <div>
              <p className="mb-2 text-sm font-medium text-[var(--text-main)]">
                Reading interests (up to {LIMITS.INTERESTS_MAX})
              </p>
              <ul className="flex flex-wrap gap-2" aria-label="Reading interests">
                {(genresQuery.data ?? []).map((genre) => {
                  const selected = interestIds.includes(genre.id);
                  return (
                    <li key={genre.id}>
                      <button
                        type="button"
                        onClick={() => toggleInterest(genre.id)}
                        aria-pressed={selected}
                        className={[
                          'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                          selected
                            ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--espresso)]'
                            : 'border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--primary)]',
                        ].join(' ')}
                      >
                        {genre.name}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {profileError && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {profileError}
              </p>
            )}
            {profileSaved && (
              <p role="status" className="text-sm text-emerald-600 dark:text-emerald-400">
                Profile settings saved.
              </p>
            )}

            <div className="flex justify-end">
              <Button type="submit" variant="primary" disabled={updateProfileMutation.isPending}>
                {updateProfileMutation.isPending ? 'Saving…' : 'Save profile'}
              </Button>
            </div>
          </form>
        </section>

        {/* Personal collection */}
        <section id="collection" aria-label="Personal collection" className="card p-6 sm:p-8">
          <h2 className="mb-2 flex items-center gap-2 font-serif text-2xl text-[var(--text-main)]">
            <BookMarked size={20} aria-hidden="true" /> Personal collection
          </h2>
          <p className="mb-4 text-sm text-[var(--text-muted)]">
            Books you own and cherish, kept separate from books listed for sharing.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!colTitle.trim() || !colAuthor.trim()) {
                setColError('Please enter both a book title and author.');
                return;
              }
              addCollectionMutation.mutate();
            }}
            className="mb-5 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          >
            <FormField label="Book title" htmlFor="collection-title">
              <Input
                id="collection-title"
                value={colTitle}
                onChange={(e) => setColTitle(e.target.value)}
                maxLength={200}
                placeholder="e.g. Jane Eyre"
              />
            </FormField>
            <FormField label="Author" htmlFor="collection-author">
              <Input
                id="collection-author"
                value={colAuthor}
                onChange={(e) => setColAuthor(e.target.value)}
                maxLength={200}
                placeholder="e.g. Charlotte Brontë"
              />
            </FormField>
            <Button type="submit" variant="primary" disabled={addCollectionMutation.isPending}>
              {addCollectionMutation.isPending ? 'Adding…' : 'Add book'}
            </Button>
          </form>

          {colError && (
            <p role="alert" className="mb-3 text-sm text-red-600 dark:text-red-400">
              {colError}
            </p>
          )}

          {collectionQuery.isPending ? (
            <LoadingState label="Loading collection…" />
          ) : collectionQuery.isError ? (
            <ErrorState
              message="Couldn't load your collection."
              onRetry={() => void collectionQuery.refetch()}
            />
          ) : (collectionQuery.data ?? []).length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">No books in your personal collection yet.</p>
          ) : (
            <ul className="space-y-2.5" aria-label="Personal collection items">
              {(collectionQuery.data ?? []).map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-[var(--border)] p-3"
                >
                  <div>
                    <p className="font-serif text-base text-[var(--text-main)]">{item.title}</p>
                    <p className="text-xs text-[var(--text-muted)]">{item.author}</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => removeCollectionMutation.mutate(item.id)}
                    disabled={removeCollectionMutation.isPending}
                    aria-label={`Remove ${item.title} from collection`}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Blocked users */}
        <section aria-label="Blocked users" className="card p-6 sm:p-8">
          <h2 className="mb-4 flex items-center gap-2 font-serif text-2xl text-[var(--text-main)]">
            <ShieldBan size={20} aria-hidden="true" /> Blocked users
          </h2>
          {blocksQuery.isPending ? (
            <LoadingState label="Loading blocked users…" />
          ) : blocksQuery.isError ? (
            <ErrorState
              message="Couldn't load blocked users."
              onRetry={() => void blocksQuery.refetch()}
            />
          ) : (blocksQuery.data ?? []).length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">You haven’t blocked any readers.</p>
          ) : (
            <ul className="space-y-2.5" aria-label="Blocked readers list">
              {(blocksQuery.data ?? []).map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-[var(--border)] p-3"
                >
                  <div>
                    <p className="text-sm font-medium text-[var(--text-main)]">
                      {entry.displayName}
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">@{entry.username}</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => unblockMutation.mutate(entry.id)}
                    disabled={unblockMutation.isPending}
                  >
                    Unblock
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Danger zone: Account deletion */}
        <section aria-label="Account deletion" className="card border-red-500/30 p-6 sm:p-8">
          <h2 className="mb-2 flex items-center gap-2 font-serif text-2xl text-[var(--text-main)]">
            <Trash2 size={20} className="text-red-500" aria-hidden="true" /> Delete account
          </h2>
          <p className="mb-4 text-sm text-[var(--text-muted)]">
            Deleting your account permanently removes your personal profile data, stored images, and
            active listings, cancels pending requests, and transfers or closes clubs you own.
            Existing messages remain anonymized as “Deleted user”.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              setDeletePassword('');
              setDeleteError(null);
              setDeleteDialogOpen(true);
            }}
            aria-label="Delete account"
          >
            Delete my account
          </Button>
        </section>
      </div>

      <Dialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        title="Confirm account deletion"
      >
        <form onSubmit={handleDeleteSubmit} className="space-y-4">
          <div className="flex gap-3">
            <AlertTriangle size={20} className="mt-0.5 shrink-0 text-red-500" aria-hidden="true" />
            <p className="text-sm text-[var(--text-muted)]">
              This action cannot be undone. Enter your current password to permanently delete your
              Treehouse account.
            </p>
          </div>
          <FormField label="Current password" htmlFor="delete-account-password" error={deleteError ?? undefined} required>
            <Input
              id="delete-account-password"
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              autoComplete="current-password"
            />
          </FormField>
          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
              disabled={deleteAccountMutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={deleteAccountMutation.isPending}>
              {deleteAccountMutation.isPending ? 'Deleting…' : 'Permanently delete'}
            </Button>
          </div>
        </form>
      </Dialog>
    </main>
  );
}
