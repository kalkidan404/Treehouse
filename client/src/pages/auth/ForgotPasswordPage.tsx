import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../../components/common/BrandLogo';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { FormField } from '../../components/ui/FormField';
import { apiClient } from '../../lib/axios';
import { ROUTES } from '../../constants';

const schema = z.object({ email: z.string().email('Enter a valid email address') });
type FormData = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const [submitted, setSubmitted] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  async function onSubmit(data: FormData) {
    try {
      await apiClient.post('/auth/password/forgot', data);
      setSubmitted(true);
    } catch {
      // Always show the neutral message — do not reveal if the email exists
      setSubmitted(true);
    }
  }

  return (
    <main id="main-content" className="min-h-screen flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center gap-6 mb-8">
          <BrandLogo />
          <div className="text-center">
            <h1 className="font-serif text-2xl text-[var(--text-main)]">Reset your password</h1>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              Enter your email and we'll send you a reset link.
            </p>
          </div>
        </div>

        <div className="card p-6">
          {submitted ? (
            <div className="text-center py-4 flex flex-col gap-3">
              <p className="text-sm text-[var(--text-muted)]">
                If that email address exists in our system, a password reset link has been sent.
                Check your inbox.
              </p>
              <Link
                to={ROUTES.LOGIN}
                className="text-sm text-[var(--primary)] hover:underline"
              >
                Back to log in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
              {errors.root && (
                <p role="alert" className="text-sm text-[var(--error-text)] bg-[var(--error)] px-3 py-2 rounded">
                  {errors.root.message}
                </p>
              )}

              <FormField label="Email" htmlFor="email" error={errors.email?.message} required>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  error={!!errors.email}
                  placeholder="you@example.com"
                  {...register('email')}
                />
              </FormField>

              <Button type="submit" variant="primary" fullWidth loading={isSubmitting}>
                Send reset link
              </Button>

              <p className="text-sm text-center">
                <Link to={ROUTES.LOGIN} className="text-[var(--text-muted)] hover:text-[var(--primary)] transition-colors">
                  Back to log in
                </Link>
              </p>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
