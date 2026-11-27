import { clsx } from 'clsx';

interface BookCoverProps {
  /** Cover image URL — null triggers the placeholder */
  src: string | null | undefined;
  title: string;
  author: string;
  /** Width in pixels for the cover frame */
  width?: number;
  /** Additional classes on the outer frame */
  className?: string;
  /** Whether to show the 3D lift-on-hover effect */
  interactive?: boolean;
}

/**
 * 2:3 book cover frame.
 * - Shows a cover image when available.
 * - Falls back to a warm wood-toned placeholder with the title.
 * - Interactive variant adds the 3D shadow + hover lift from globals.css.
 * - `alt` describes the content; decorative shadow is aria-hidden.
 */
export function BookCover({
  src,
  title,
  author,
  width = 120,
  className,
  interactive = false,
}: BookCoverProps) {
  const height = Math.round(width * 1.5); // strict 2:3

  return (
    <div
      className={clsx(
        'relative overflow-hidden shrink-0',
        interactive && 'book-cover-frame',
        className
      )}
      style={{ width, height, minWidth: width }}
    >
      {src ? (
        <img
          src={src}
          alt={`Cover of ${title} by ${author}`}
          className="w-full h-full object-cover"
          loading="lazy"
          draggable={false}
        />
      ) : (
        <PlaceholderCover title={title} />
      )}
    </div>
  );
}

function PlaceholderCover({ title }: { title: string }) {
  return (
    <div
      aria-hidden="true"
      className={clsx(
        'w-full h-full flex items-end p-2',
        'bg-gradient-to-b from-walnut to-espresso'
      )}
    >
      <span className="font-serif text-[10px] leading-tight text-amber/80 line-clamp-4 break-words">
        {title}
      </span>
    </div>
  );
}
