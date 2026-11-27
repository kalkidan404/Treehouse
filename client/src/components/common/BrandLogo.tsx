import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import { ROUTES } from '../../constants';

interface BrandLogoProps {
  className?: string;
  /** Whether to render as a plain span (non-navigable) */
  asSpan?: boolean;
}

/**
 * Treehouse wordmark.
 * Uses the SVG logo from /logo.svg alongside a typographic wordmark.
 * The name "Treehouse" is in Libre Caslon Display (serif).
 */
export function BrandLogo({ className, asSpan }: BrandLogoProps) {
  const content = (
    <span className={clsx('inline-flex items-center gap-2', className)}>
      <img
        src="/logo.svg"
        alt=""
        aria-hidden="true"
        className="w-6 h-6 shrink-0"
      />
      <span className="font-serif text-xl font-normal tracking-tight text-[var(--text-main)] leading-none">
        Treehouse
      </span>
    </span>
  );

  if (asSpan) return content;

  return (
    <Link
      to={ROUTES.HOME}
      aria-label="Treehouse — home"
      className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] rounded"
    >
      {content}
    </Link>
  );
}
