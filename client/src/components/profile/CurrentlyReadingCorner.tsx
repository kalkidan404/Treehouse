import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Pencil, Trash2 } from 'lucide-react';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { FormField } from '../ui/FormField';
import { Input } from '../ui/Input';
import { useAuth, type AuthUser } from '../../context/AuthContext';
import { apiClient } from '../../lib/axios';
import type { ApiEnvelope } from '../../types/api';

interface CurrentlyReadingCornerProps {
  displayName: string;
  title: string | null;
  author: string | null;
  isMe: boolean;
}

export function CurrentlyReadingCorner({
  displayName,
  title,
  author,
  isMe,
}: CurrentlyReadingCornerProps) {
  const { updateUser } = useAuth();
  const qc = useQueryClient();

  const [editOpen, setEditOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title ?? '');
  const [draftAuthor, setDraftAuthor] = useState(author ?? '');
  const [error, setError] = useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: async (payload: { title: string; author: string } | null) => {
      const res = await apiClient.patch<ApiEnvelope<AuthUser>>('/users/me', {
        currentlyReading: payload,
      });
      return res.data.data;
    },
    onSuccess: (updated) => {
      updateUser({
        currentReadingTitle: updated.currentReadingTitle,
        currentReadingAuthor: updated.currentReadingAuthor,
      });
      void qc.invalidateQueries({ queryKey: ['profile'] });
      setEditOpen(false);
      setError(null);
    },
    onError: () => {
      setError('Could not update currently reading book. Please try again.');
    },
  });

  function openEditor() {
    setDraftTitle(title ?? '');
    setDraftAuthor(author ?? '');
    setError(null);
    setEditOpen(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!draftTitle.trim()) {
      setError('Please enter the book title.');
      return;
    }
    saveMutation.mutate({
      title: draftTitle.trim(),
      author: draftAuthor.trim(),
    });
  }

  const hasBook = Boolean(title || author);

  return (
    <div
      className="relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-sm"
      data-testid="currently-reading-corner"
    >
      {/* Warm ambient lamp glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 right-6 h-48 w-48 rounded-full opacity-35 blur-2xl"
        style={{
          background:
            'radial-gradient(circle, var(--primary) 0%, transparent 70%)',
        }}
      />

      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
        {/* Cozy Living-Room Reading Corner Illustration */}
        <div className="mx-auto w-full max-w-[15rem] shrink-0 sm:mx-0">
          <CozyCornerIllustration hasBook={hasBook} />
        </div>

        {/* Book Spotlight & Editorial Copy */}
        <div className="min-w-0 flex-1">
          {hasBook ? (
            <div className="flex flex-col gap-4">
              <p className="font-serif text-xl sm:text-2xl leading-snug text-[var(--text-main)]">
                {displayName} is currently reading{' '}
                <span className="italic text-[var(--primary)]">
                  {title || 'Untitled'}
                </span>
                .
              </p>

              {/* Prominent Book Cover Card */}
              <div className="flex items-center gap-4 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-3.5 shadow-sm">
                <div
                  aria-hidden="true"
                  className="relative flex h-24 w-16 shrink-0 flex-col justify-between overflow-hidden rounded-r-md rounded-l-sm border border-[var(--border-strong)] bg-gradient-to-br from-[#8C6A48] via-[#B5844C] to-[#73563A] p-2 text-[#FAF7F2] shadow-md"
                >
                  <div className="absolute inset-y-0 left-0 w-1.5 bg-black/20" />
                  <BookOpen size={14} className="ml-1 opacity-80" />
                  <span className="ml-1 line-clamp-3 font-serif text-[10px] leading-tight font-medium">
                    {title || 'Untitled'}
                  </span>
                </div>
                <div className="min-w-0">
                  <h3 className="font-serif text-lg text-[var(--text-main)] break-words">
                    {title || 'Untitled'}
                  </h3>
                  {author && (
                    <p className="mt-1 text-sm text-[var(--text-muted)]">
                      by {author}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="font-serif text-xl text-[var(--text-main)]">
                {isMe
                  ? 'Your reading chair is waiting for its next book.'
                  : `${displayName} isn’t sharing a current read right now.`}
              </p>
              <p className="text-sm text-[var(--text-muted)]">
                {isMe
                  ? 'Pick a book to set the mood in your reading corner.'
                  : 'Check back later or browse their shelf and collection.'}
              </p>
            </div>
          )}

          {isMe && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={openEditor}
                aria-label={hasBook ? 'Update currently reading book' : 'Set currently reading book'}
              >
                <Pencil size={14} aria-hidden="true" />
                <span className="ml-1.5">
                  {hasBook ? 'Update book' : 'Set currently reading'}
                </span>
              </Button>
              {hasBook && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={saveMutation.isPending}
                  onClick={() => saveMutation.mutate(null)}
                  aria-label="Remove currently reading book"
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span className="ml-1.5">Remove</span>
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Edit Dialog */}
      {isMe && (
        <Dialog
          open={editOpen}
          onClose={() => setEditOpen(false)}
          title="Currently reading"
        >
          <form onSubmit={handleSave} className="space-y-4">
            <FormField label="Book title" htmlFor="reading-corner-title" required>
              <Input
                id="reading-corner-title"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                maxLength={200}
                placeholder="e.g. Anna Karenina"
              />
            </FormField>
            <FormField label="Author" htmlFor="reading-corner-author">
              <Input
                id="reading-corner-author"
                value={draftAuthor}
                onChange={(e) => setDraftAuthor(e.target.value)}
                maxLength={200}
                placeholder="e.g. Leo Tolstoy"
              />
            </FormField>
            {error && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditOpen(false)}
                disabled={saveMutation.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Saving…' : 'Save'}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}

function CozyCornerIllustration({ hasBook }: { hasBook: boolean }) {
  return (
    <svg
      viewBox="0 0 240 190"
      role="img"
      aria-label="Cozy illustrated reading corner with armchair, lamp, side table, and tea"
      className="h-auto w-full select-none"
    >
      <defs>
        <radialGradient id="lampGlow" cx="50%" cy="25%" r="55%">
          <stop offset="0%" stopColor="#F5C97B" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#F5C97B" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Warm lamp light cone */}
      <ellipse cx="184" cy="95" rx="54" ry="70" fill="url(#lampGlow)" />

      {/* Floor rug */}
      <ellipse cx="115" cy="170" rx="95" ry="12" fill="#D6C9B6" opacity="0.45" />

      {/* Small wall bookshelf */}
      <rect x="22" y="28" width="66" height="6" rx="2" fill="#8C6A48" />
      <rect x="28" y="12" width="8" height="16" rx="1" fill="#B5844C" />
      <rect x="38" y="15" width="7" height="13" rx="1" fill="#73563A" />
      <rect x="47" y="10" width="9" height="18" rx="1" fill="#C89D66" />
      {/* Potted trailing plant on shelf */}
      <path d="M68 18 h12 l-2 10 h-8 z" fill="#8C6A48" />
      <circle cx="71" cy="14" r="5" fill="#6B8E6E" />
      <circle cx="77" cy="15" r="4" fill="#557A58" />

      {/* Standing Reading Lamp */}
      <rect x="182" y="54" width="4" height="114" fill="#73563A" />
      <ellipse cx="184" cy="168" rx="14" ry="3.5" fill="#73563A" />
      <path d="M168 56 L200 56 L193 34 L175 34 Z" fill="#E2C6A3" stroke="#8C6A48" strokeWidth="1.5" />

      {/* Cozy Armchair */}
      {/* Backrest */}
      <rect x="36" y="72" width="78" height="58" rx="14" fill="#9E6B47" />
      {/* Cushion */}
      <rect x="44" y="114" width="62" height="24" rx="8" fill="#B5844C" />
      {/* Throw pillow */}
      <rect x="46" y="88" width="24" height="24" rx="6" transform="rotate(-8 58 100)" fill="#E2C6A3" />
      {/* Draped knit blanket */}
      <path d="M90 88 Q106 94 108 134 L94 134 Q92 108 82 96 Z" fill="#D4B48C" />
      {/* Armrests */}
      <rect x="28" y="104" width="18" height="44" rx="8" fill="#7D5234" />
      <rect x="104" y="104" width="18" height="44" rx="8" fill="#7D5234" />
      {/* Chair base & legs */}
      <rect x="34" y="136" width="82" height="14" rx="4" fill="#73563A" />
      <rect x="40" y="150" width="6" height="16" rx="2" fill="#4A3525" />
      <rect x="104" y="150" width="6" height="16" rx="2" fill="#4A3525" />

      {/* Small Wooden Side Table */}
      <rect x="134" y="122" width="44" height="7" rx="3" fill="#8C6A48" />
      <rect x="142" y="129" width="5" height="38" rx="2" fill="#73563A" />
      <rect x="165" y="129" width="5" height="38" rx="2" fill="#73563A" />

      {/* Steaming Mug of Tea */}
      <rect x="141" y="110" width="12" height="12" rx="2" fill="#FAF7F2" stroke="#8C6A48" strokeWidth="1.2" />
      <path d="M153 113 Q158 113 158 116 Q158 119 153 119" fill="none" stroke="#8C6A48" strokeWidth="1.2" />
      <path d="M145 106 Q143 102 146 99" fill="none" stroke="#C89D66" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M149 106 Q147 102 150 99" fill="none" stroke="#C89D66" strokeWidth="1.2" strokeLinecap="round" />

      {/* Open book resting on table/armrest when currently reading */}
      {hasBook && (
        <g transform="translate(159, 111)">
          <rect x="0" y="3" width="16" height="8" rx="1" fill="#C89D66" stroke="#73563A" strokeWidth="1" />
          <line x1="8" y1="3" x2="8" y2="11" stroke="#73563A" strokeWidth="1" />
        </g>
      )}
    </svg>
  );
}
