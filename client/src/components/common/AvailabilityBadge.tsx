import { clsx } from 'clsx';

interface AvailabilityBadgeProps {
  available: boolean;
  className?: string;
}

/**
 * Availability label — text only, never color alone.
 * Unavailable books are de-emphasised but still readable.
 */
export function AvailabilityBadge({ available, className }: AvailabilityBadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 text-xs font-medium',
        available
          ? 'text-[var(--success-text)]'
          : 'text-[var(--secondary-text)]',
        className
      )}
      aria-label={available ? 'Available' : 'Unavailable'}
    >
      <span
        aria-hidden="true"
        className={clsx(
          'inline-block w-1.5 h-1.5 rounded-full',
          available ? 'bg-[var(--success-text)]' : 'bg-[var(--secondary-text)] opacity-50'
        )}
      />
      {available ? 'Available' : 'Unavailable'}
    </span>
  );
}
