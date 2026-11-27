/** Human-readable sharing method labels */
export const METHOD_LABELS: Record<string, string> = {
  BORROW: 'Borrow',
  SWAP:   'Swap',
  SELL:   'Sell',
  RENT:   'Rent',
  BUY:    'Buy', // request side of SELL
};

/** Human-readable condition labels */
export const CONDITION_LABELS: Record<string, string> = {
  NEW:       'New',
  LIKE_NEW:  'Like new',
  GOOD:      'Good',
  FAIR:      'Fair',
  POOR:      'Poor',
};

/** Format a UTC ISO string as a relative time (e.g. "3 days ago") */
export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins  = Math.floor(diff / 60_000);
  const hours = Math.floor(diff / 3_600_000);
  const days  = Math.floor(diff / 86_400_000);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(days / 30);
  const years = Math.floor(days / 365);

  if (mins < 1)    return 'just now';
  if (mins < 60)   return `${mins}m ago`;
  if (hours < 24)  return `${hours}h ago`;
  if (days < 7)    return `${days}d ago`;
  if (weeks < 5)   return `${weeks}w ago`;
  if (months < 12) return `${months}mo ago`;
  return `${years}y ago`;
}

/** Format a UTC ISO string as an absolute date (e.g. "14 Jan 2025") */
export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Truncate text to maxLen characters, appending "…" */
export function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen - 1) + '…';
}
