import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { FormField } from '../../components/ui/FormField';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../lib/errors';
import { apiClient } from '../../lib/axios';
import { ROUTES } from '../../constants';
import type { AuthUser } from '../../context/AuthContext';

const schema = z.object({
  identifier: z.string().min(1, 'Email or username is required'),
  password:   z.string().min(1, 'Password is required'),
});
type FormData = z.infer<typeof schema>;

interface LoginFormProps {
  onSuccess?: () => void;
  isModal?: boolean;
}

export function LoginForm({ onSuccess, isModal }: LoginFormProps) {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  async function onSubmit(data: FormData) {
    try {
      const res = await apiClient.post<{ data: { user: AuthUser; accessToken: string } }>(
        '/auth/login',
        data
      );
      setSession(res.data.data.user, res.data.data.accessToken);
      if (onSuccess) {
        onSuccess();
      } else {
        const from = searchParams.get('from') || ROUTES.HOME;
        navigate(from, { replace: true });
      }
    } catch (err) {
      setError('root', { message: getErrorMessage(err) });
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      {errors.root && (
        <p role="alert" className="text-sm text-[var(--error-text)] bg-[var(--error)] px-3 py-2 rounded">
          {errors.root.message}
        </p>
      )}

      <FormField label="Email or username" htmlFor="identifier" error={errors.identifier?.message} required>
        <Input
          id="identifier"
          autoComplete="username"
          error={!!errors.identifier}
          placeholder="you@example.com"
          {...register('identifier')}
        />
      </FormField>

      <FormField label="Password" htmlFor="password" error={errors.password?.message} required>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          error={!!errors.password}
          placeholder="••••••••"
          {...register('password')}
        />
      </FormField>

      <div className="flex items-center justify-between">
        <Link
          to={ROUTES.FORGOT_PASSWORD}
          className="text-xs text-[var(--text-muted)] hover:text-[var(--primary)] transition-colors"
        >
          Forgot password?
        </Link>
      </div>

      <Button type="submit" variant="primary" fullWidth loading={isSubmitting}>
        Log in
      </Button>

      {!isModal && (
        <p className="text-sm text-center text-[var(--text-muted)]">
          Don't have an account?{' '}
          <Link to={ROUTES.REGISTER} className="text-[var(--primary)] hover:underline">
            Join the library
          </Link>
        </p>
      )}
    </form>
  );
}
