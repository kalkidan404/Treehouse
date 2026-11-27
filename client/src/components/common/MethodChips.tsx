import { clsx } from 'clsx';
import { METHOD_LABELS } from '../../lib/format';

interface MethodChipsProps {
  methods: string[];
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Sharing-method chips: Borrow, Swap, Sell, Rent.
 * Text only — never color alone — per accessibility rules.
 */
export function MethodChips({ methods, size = 'sm', className }: MethodChipsProps) {
  if (!methods.length) return null;
  return (
    <div className={clsx('flex flex-wrap gap-1', className)} aria-label="Sharing methods">
      {methods.map((m) => (
        <span
          key={m}
          className={clsx(
            'inline-flex items-center rounded font-medium leading-none',
            'bg-[var(--surface-elevated)] text-[var(--text-muted)] border border-[var(--border-strong)]',
            size === 'sm' ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-1 text-xs'
          )}
        >
          {METHOD_LABELS[m] ?? m}
        </span>
      ))}
    </div>
  );
}
