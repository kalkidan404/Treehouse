import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { FormField } from '../../components/ui/FormField';
import { Input } from '../../components/ui/Input';
import { Textarea } from '../../components/ui/Textarea';
import { useGenres } from '../../hooks/useGenres';
import { useCreateClub, useUploadClubCover } from '../../hooks/useClubs';
import { ROUTES, LIMITS } from '../../constants';

type Visibility = 'PUBLIC' | 'PRIVATE';
type Policy = 'OPEN' | 'APPROVAL_REQUIRED';

export default function ClubFormPage() {
  const navigate = useNavigate();
  const genresQuery = useGenres();
  const createMutation = useCreateClub();
  const uploadCoverMutation = useUploadClubCover();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('PUBLIC');
  const [policy, setPolicy] = useState<Policy>('APPROVAL_REQUIRED');
  const [selectedGenreIds, setSelectedGenreIds] = useState<number[]>([]);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function validate() {
    const e: Record<string, string> = {};
    if (name.trim().length < 3) e.name = 'Club name must be at least 3 characters.';
    if (name.trim().length > 80) e.name = 'Club name must be at most 80 characters.';
    if (!description.trim()) e.description = 'Description is required.';
    if (description.trim().length > 1000) e.description = 'Description must be at most 1000 characters.';
    return e;
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const e = validate();
    if (Object.keys(e).length > 0) { setErrors(e); return; }
    setErrors({});
    try {
      const club = await createMutation.mutateAsync({
        name: name.trim(),
        description: description.trim(),
        visibility,
        membershipPolicy: visibility === 'PUBLIC' ? policy : null,
        genreIds: selectedGenreIds,
      });
      if (coverFile) {
        try {
          await uploadCoverMutation.mutateAsync({ clubId: club.id, file: coverFile });
        } catch {
          // Club was already created; redirect to club space rather than risking duplicate creation.
          navigate(ROUTES.CLUB_SPACE(club.id), { state: { coverUploadFailed: true } });
          return;
        }
      }
      navigate(ROUTES.CLUB_SPACE(club.id));
    } catch {
      setErrors({ submit: 'Could not create the club. Please try again.' });
    }
  }

  function toggleGenre(id: number) {
    setSelectedGenreIds((prev) =>
      prev.includes(id) ? prev.filter((g) => g !== id) : prev.length < LIMITS.CLUB_INTERESTS_MAX ? [...prev, id] : prev
    );
  }

  return (
    <main id="main-content" className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <header className="mb-8">
        <h1 className="font-serif text-3xl text-[var(--text-main)]">Create a Book Club</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Start a reading community and invite others to join.
        </p>
      </header>

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="card space-y-6 p-6 sm:p-8">
        {/* Name */}
        <FormField label="Club name" htmlFor="club-name" error={errors.name} required>
          <Input
            id="club-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder="e.g. Midnight Readers"
            aria-describedby={errors.name ? 'club-name-error' : undefined}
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
            placeholder="What will your club read and discuss?"
            aria-describedby={errors.description ? 'club-description-error' : undefined}
          />
          <p className="mt-1 text-xs text-[var(--text-muted)]">{description.length}/1000</p>
        </FormField>

        {/* Visibility */}
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-[var(--text-main)]">
            Visibility <span aria-hidden="true" className="text-[var(--primary)]">*</span>
          </legend>
          <div className="space-y-2">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="radio"
                name="visibility"
                value="PUBLIC"
                checked={visibility === 'PUBLIC'}
                onChange={() => setVisibility('PUBLIC')}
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
                onChange={() => setVisibility('PRIVATE')}
                className="mt-0.5"
              />
              <div>
                <span className="text-sm font-medium text-[var(--text-main)]">Private</span>
                <p className="text-xs text-[var(--text-muted)]">Only visible to invited members. Does not appear in discovery.</p>
              </div>
            </label>
          </div>
        </fieldset>

        {/* Membership policy (public only) */}
        {visibility === 'PUBLIC' && (
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-[var(--text-main)]">
              Membership policy
            </legend>
            <div className="space-y-2">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="radio"
                  name="policy"
                  value="APPROVAL_REQUIRED"
                  checked={policy === 'APPROVAL_REQUIRED'}
                  onChange={() => setPolicy('APPROVAL_REQUIRED')}
                  className="mt-0.5"
                />
                <div>
                  <span className="text-sm font-medium text-[var(--text-main)]">Approval required</span>
                  <p className="text-xs text-[var(--text-muted)]">You approve or reject each join request. (Recommended)</p>
                </div>
              </label>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="radio"
                  name="policy"
                  value="OPEN"
                  checked={policy === 'OPEN'}
                  onChange={() => setPolicy('OPEN')}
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

        {/* Optional Cover Photo */}
        <div>
          <label htmlFor="club-cover-input" className="mb-2 block text-sm font-medium text-[var(--text-main)]">
            Cover image <span className="font-normal text-[var(--text-muted)]">(optional, JPEG/PNG/WebP up to {LIMITS.IMAGE_SIZE_MB} MB)</span>
          </label>
          <input
            id="club-cover-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              if (file && file.size > LIMITS.IMAGE_SIZE_MB * 1024 * 1024) {
                setErrors((prev) => ({ ...prev, cover: `Cover must be ${LIMITS.IMAGE_SIZE_MB} MB or smaller.` }));
                return;
              }
              setErrors((prev) => {
                const { cover: _c, ...rest } = prev;
                return rest;
              });
              setCoverFile(file);
            }}
            className="block w-full text-sm text-[var(--text-muted)] file:mr-3 file:rounded-md file:border file:border-[var(--border)] file:bg-[var(--surface)] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[var(--text-main)]"
          />
          {errors.cover && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.cover}</p>}
        </div>

        {/* Reading interests */}
        <div>
          <p className="mb-2 text-sm font-medium text-[var(--text-main)]">
            Reading interests <span className="font-normal text-[var(--text-muted)]">(up to {LIMITS.CLUB_INTERESTS_MAX})</span>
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
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate(ROUTES.CLUBS)}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={createMutation.isPending}
          >
            {createMutation.isPending ? 'Creating…' : 'Create club'}
          </Button>
        </div>
      </form>
    </main>
  );
}
