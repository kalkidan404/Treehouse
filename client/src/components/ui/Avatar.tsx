import { clsx } from 'clsx';

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface AvatarProps {
  src?: string | null;
  alt: string;
  size?: AvatarSize;
  className?: string;
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'w-6 h-6 text-xs',
  sm: 'w-8 h-8 text-sm',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

function initials(alt: string): string {
  const parts = alt.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return alt.slice(0, 2).toUpperCase();
}

export function Avatar({ src, alt, size = 'md', className }: AvatarProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center justify-center rounded-full overflow-hidden shrink-0',
        'bg-[var(--surface-elevated)] text-[var(--text-muted)] font-semibold select-none',
        SIZE_CLASSES[size],
        className
      )}
      aria-label={alt}
    >
      {src ? (
        <img src={src} alt={alt} className="w-full h-full object-cover" draggable={false} />
      ) : (
        <span aria-hidden="true">{initials(alt)}</span>
      )}
    </span>
  );
}
