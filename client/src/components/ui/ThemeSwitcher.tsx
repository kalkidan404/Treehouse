import { useRef, useState, useEffect } from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';
import { clsx } from 'clsx';
import { useTheme, type ThemePreference } from '../../context/ThemeContext';

interface Option {
  value: ThemePreference;
  label: string;
  Icon: typeof Sun;
}

const OPTIONS: Option[] = [
  { value: 'light',  label: 'Light',  Icon: Sun },
  { value: 'dark',   label: 'Dark',   Icon: Moon },
  { value: 'system', label: 'System', Icon: Monitor },
];

interface ThemeSwitcherProps {
  /** 'icon' shows just the current mode icon with a dropdown; 'menu' shows all three inline */
  variant?: 'icon' | 'menu';
  className?: string;
}

export function ThemeSwitcher({ variant = 'icon', className }: ThemeSwitcherProps) {
  const { preference, setPreference } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function close(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const current = OPTIONS.find((o) => o.value === preference) ?? OPTIONS[1];

  if (variant === 'menu') {
    return (
      <div
        className={clsx('flex items-center gap-1 p-1 rounded-lg bg-[var(--surface-elevated)]', className)}
        role="radiogroup"
        aria-label="Color theme"
      >
        {OPTIONS.map(({ value, label, Icon }) => (
          <button
            key={value}
            role="radio"
            aria-checked={preference === value}
            onClick={() => setPreference(value)}
            className={clsx(
              'flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors',
              preference === value
                ? 'bg-[var(--primary)] text-[var(--background)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            )}
            title={label}
          >
            <Icon size={13} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div ref={containerRef} className={clsx('relative', className)}>
      <button
        aria-label={`Theme: ${current.label}. Click to change.`}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center justify-center w-9 h-9 rounded-md text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-elevated)] transition-colors"
      >
        <current.Icon size={17} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Choose theme"
          className={clsx(
            'absolute right-0 top-full mt-1 z-50 w-36',
            'bg-[var(--surface-elevated)] border border-[var(--border-strong)] rounded-lg shadow-xl',
            'py-1 overflow-hidden'
          )}
        >
          {OPTIONS.map(({ value, label, Icon }) => (
            <button
              key={value}
              role="option"
              aria-selected={preference === value}
              onClick={() => { setPreference(value); setOpen(false); }}
              className={clsx(
                'w-full flex items-center gap-2.5 px-3 py-2 text-sm transition-colors',
                preference === value
                  ? 'text-[var(--primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface)]'
              )}
            >
              <Icon size={15} aria-hidden="true" />
              <span>{label}</span>
              {preference === value && (
                <span className="ml-auto text-[var(--primary)] text-xs">✓</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
