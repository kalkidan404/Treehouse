import type { ReactNode } from 'react';
import { clsx } from 'clsx';

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  icon?: ReactNode;
}

export function EmptyState({ title, description, action, className, icon }: EmptyStateProps) {
  return (
    <div
      className={clsx(
        'flex flex-col items-center justify-center gap-4 py-16 text-center px-6',
        className
      )}
    >
      {icon && (
        <div className="text-[var(--secondary-text)] opacity-60" aria-hidden="true">
          {icon}
        </div>
      )}
      <div className="space-y-1.5 max-w-xs">
        <p className="font-serif text-lg text-[var(--text-main)]">{title}</p>
        {description && (
          <p className="text-sm text-[var(--text-muted)]">{description}</p>
        )}
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}
