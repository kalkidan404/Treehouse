import { useRef, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { clsx } from 'clsx';

interface SearchFieldProps {
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  onSearch: (query: string) => void;
  onChange?: (value: string) => void;
  size?: 'md' | 'lg';
  className?: string;
  autoFocus?: boolean;
  'aria-label'?: string;
}

/**
 * Search input with an inline Search button.
 * - Submits on Enter or button click.
 * - Controlled (value + onChange) or uncontrolled (defaultValue + onSearch).
 */
export function SearchField({
  value,
  defaultValue,
  placeholder = 'Search by title, author or ISBN',
  onSearch,
  onChange,
  size = 'md',
  className,
  autoFocus,
  'aria-label': ariaLabel,
}: SearchFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const q = inputRef.current?.value.trim() ?? '';
    onSearch(q);
  }

  return (
    <form
      role="search"
      aria-label={ariaLabel ?? 'Search books'}
      onSubmit={handleSubmit}
      className={clsx('flex w-full', className)}
    >
      <label className="sr-only" htmlFor="search-input">
        {placeholder}
      </label>
      <div className="relative flex-1">
        <Search
          size={16}
          aria-hidden="true"
          className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--secondary-text)] pointer-events-none"
        />
        <input
          ref={inputRef}
          id="search-input"
          type="search"
          value={value}
          defaultValue={defaultValue}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          autoComplete="off"
          spellCheck={false}
          className={clsx(
            'input-base w-full rounded-r-none border-r-0',
            'pl-9 pr-3',
            size === 'lg' ? 'h-12 text-base' : 'h-10 text-sm'
          )}
        />
      </div>
      <button
        type="submit"
        className={clsx(
          'btn-primary shrink-0 rounded-l-none font-medium transition-none',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-1',
          size === 'lg' ? 'h-12 px-6 text-base' : 'h-10 px-4 text-sm'
        )}
      >
        Search
      </button>
    </form>
  );
}
