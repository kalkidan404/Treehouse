import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useSearchParams } from 'react-router-dom';
import { BrandLogo } from '../../components/common/BrandLogo';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { FormField } from '../../components/ui/FormField';
import { apiClient } from '../../lib/axios';
import { getErrorMessage } from '../../lib/errors';
import { ROUTES, LIMITS } from '../../constants';

const schema = z.object({
  password: z
    .string()
    .min(LIMITS.PASSWORD_MIN, `At least ${LIMITS.PASSWORD_MIN} characters`)
    .max(LIMITS.PASSWORD_MAX, `At most ${LIMITS.PASSWORD_MAX} characters`),
});
type FormData = z.infer<typeof schema>;

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  async function onSubmit(data: FormData) {
    if (!token) return;
    try {
      await apiClient.post('/auth/password/reset', { token, password: data.password });
      setDone(true);
    } catch (err) {
      setError('root', { message: getErrorMessage(err) });
    }
  }

  return (
    <main id="main-content" className="min-h-screen flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center gap-6 mb-8">
          <BrandLogo />
          <h1 className="font-serif text-2xl text-[var(--text-main)]">Set a new password</h1>
        </div>

        <div className="card p-6">
          {!token ? (
            <div className="text-center py-4 flex flex-col gap-3">
              <p className="text-sm text-[var(--text-muted)]">
                This reset link is invalid or has expired.
              </p>
              <Link to={ROUTES.FORGOT_PASSWORD} className="text-sm text-[var(--primary)] hover:underline">
                Request a new link
              </Link>
            </div>
          ) : done ? (
            <div className="text-center py-4 flex flex-col gap-3">
              <p className="text-sm text-[var(--text-muted)]">
                Your password has been updated. You can now log in.
              </p>
              <Link to={ROUTES.LOGIN} className="text-sm text-[var(--primary)] hover:underline">
                Log in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
              {errors.root && (
                <p role="alert" className="text-sm text-[var(--error-text)] bg-[var(--error)] px-3 py-2 rounded">
                  {errors.root.message}
                </p>
              )}

              <FormField label="New password" htmlFor="password" error={errors.password?.message} required
                hint={`At least ${LIMITS.PASSWORD_MIN} characters.`}>
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  error={!!errors.password}
                  placeholder="••••••••"
                  {...register('password')}
                />
              </FormField>

              <Button type="submit" variant="primary" fullWidth loading={isSubmitting}>
                Update password
              </Button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
