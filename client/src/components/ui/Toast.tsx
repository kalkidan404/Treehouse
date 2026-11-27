/**
 * Minimal toast system — imperative API: `toast.success(msg)`, `toast.error(msg)`.
 * Renders into a portal at the bottom-right (desktop) / bottom (mobile).
 * Uses aria-live="polite" for accessibility.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { clsx } from 'clsx';
import { CheckCircle, XCircle, Info, X } from 'lucide-react';

type ToastType = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

interface ToastContextValue {
  success: (msg: string) => void;
  error:   (msg: string) => void;
  info:    (msg: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let _counter = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const add = useCallback((type: ToastType, message: string) => {
    const id = ++_counter;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const ctx: ToastContextValue = {
    success: (msg) => add('success', msg),
    error:   (msg) => add('error', msg),
    info:    (msg) => add('info', msg),
  };

  return (
    <ToastContext.Provider value={ctx}>
      {children}
      {createPortal(
        <div
          aria-live="polite"
          aria-atomic="false"
          className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none"
        >
          {toasts.map((t) => (
            <ToastCard key={t.id} toast={t} onDismiss={dismiss} />
          ))}
        </div>,
        document.body
      )}
    </ToastContext.Provider>
  );
}

function ToastCard({ toast, onDismiss }: { toast: ToastItem; onDismiss: (id: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Trigger entry animation
    requestAnimationFrame(() => {
      ref.current?.classList.remove('opacity-0', 'translate-y-2');
    });
  }, []);

  const ICON = { success: CheckCircle, error: XCircle, info: Info }[toast.type];
  const COLOR = {
    success: 'text-[var(--success-text)]',
    error:   'text-[var(--error-text)]',
    info:    'text-[var(--info-text)]',
  }[toast.type];

  return (
    <div
      ref={ref}
      role="status"
      className={clsx(
        'pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-lg shadow-lg',
        'bg-[var(--surface-elevated)] border border-[var(--border-strong)]',
        'opacity-0 translate-y-2 transition-all duration-200'
      )}
    >
      <ICON size={18} className={clsx('shrink-0 mt-0.5', COLOR)} aria-hidden="true" />
      <p className="text-sm text-[var(--text-main)] flex-1">{toast.message}</p>
      <button
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss notification"
        className="text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors shrink-0"
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
