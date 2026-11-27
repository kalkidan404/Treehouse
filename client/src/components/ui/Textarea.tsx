import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { clsx } from 'clsx';

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ error, className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={clsx(
        'input-base w-full px-3 py-2 text-sm resize-y min-h-[80px]',
        error && 'border-[var(--error-text)]',
        className
      )}
      {...props}
    />
  )
);
Textarea.displayName = 'Textarea';
