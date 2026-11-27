import { clsx } from 'clsx';
import type { ReactNode } from 'react';

type BadgeVariant = 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'muted';

interface BadgeProps {
  variant?: BadgeVariant;
  className?: string;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default:  'bg-[var(--surface-elevated)] text-[var(--text-muted)] border border-[var(--border-strong)]',
  primary:  'bg-[var(--primary)] text-[var(--background)]',
  success:  'bg-[var(--success)] text-[var(--success-text)]',
  warning:  'bg-amber-500/15 text-amber-400',
  danger:   'bg-[var(--error)] text-[var(--error-text)]',
  muted:    'bg-[var(--surface)] text-[var(--secondary-text)] border border-[var(--border)]',
};

export function Badge({ variant = 'default', className, children }: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center px-2 py-0.5 rounded text-xs font-medium leading-none',
        VARIANT_CLASSES[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
