import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import { Label } from './Label';

interface FormFieldProps {
  label?: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}

export function FormField({
  label,
  htmlFor,
  error,
  hint,
  required,
  className,
  children,
}: FormFieldProps) {
  return (
    <div className={clsx('flex flex-col gap-1', className)}>
      {label && (
        <Label htmlFor={htmlFor}>
          {label}
          {required && <span className="text-[var(--primary)] ml-0.5">*</span>}
        </Label>
      )}
      {children}
      {hint && !error && (
        <p className="text-xs text-[var(--secondary-text)]">{hint}</p>
      )}
      {error && (
        <p role="alert" className="text-xs text-[var(--error-text)]">
          {error}
        </p>
      )}
    </div>
  );
}
