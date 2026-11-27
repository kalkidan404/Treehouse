import { clsx } from 'clsx';
import type { CSSProperties } from 'react';

interface SkeletonProps {
  className?: string;
  style?: CSSProperties;
  'aria-label'?: string;
}

export function Skeleton({ className, style, 'aria-label': ariaLabel }: SkeletonProps) {
  return (
    <span
      role="status"
      aria-label={ariaLabel ?? 'Loading…'}
      style={style}
      className={clsx(
        'block rounded bg-[var(--surface-elevated)] animate-pulse',
        className
      )}
    />
  );
}
