import { forwardRef, type InputHTMLAttributes } from 'react';
import { clsx } from 'clsx';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ error, className, ...props }, ref) => (
    <input
      ref={ref}
      className={clsx(
        'input-base w-full px-3 py-2 text-sm',
        error && 'border-[var(--error-text)] focus:border-[var(--error-text)] focus:shadow-[0_0_0_2px_rgba(244,160,160,0.2)]',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';
