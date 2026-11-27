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
import { ROUTES, LIMITS } from '../../constants';
import type { AuthUser } from '../../context/AuthContext';

const schema = z.object({
  username: z
    .string()
    .min(LIMITS.USERNAME_MIN, `At least ${LIMITS.USERNAME_MIN} characters`)
    .max(LIMITS.USERNAME_MAX, `At most ${LIMITS.USERNAME_MAX} characters`)
    .regex(/^[a-z0-9_]+$/, 'Lowercase letters, numbers and underscores only'),
  displayName: z
    .string()
    .min(LIMITS.DISPLAY_NAME_MIN, `At least ${LIMITS.DISPLAY_NAME_MIN} characters`)
    .max(LIMITS.DISPLAY_NAME_MAX, `At most ${LIMITS.DISPLAY_NAME_MAX} characters`),
  email:    z.string().email('Enter a valid email address'),
  password: z
    .string()
    .min(LIMITS.PASSWORD_MIN, `At least ${LIMITS.PASSWORD_MIN} characters`)
    .max(LIMITS.PASSWORD_MAX, `At most ${LIMITS.PASSWORD_MAX} characters`),
  confirmAge: z.literal(true, {
    errorMap: () => ({ message: 'You must confirm you are 18 or older.' }),
  }),
});
type FormData = z.infer<typeof schema>;

interface RegisterFormProps {
  onSuccess?: () => void;
  isModal?: boolean;
}

export function RegisterForm({ onSuccess, isModal }: RegisterFormProps) {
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
        '/auth/register',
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

      <FormField label="Username" htmlFor="username" error={errors.username?.message} required
        hint="3–30 characters. Letters, numbers and underscores only.">
        <Input
          id="username"
          autoComplete="username"
          error={!!errors.username}
          placeholder="your_username"
          {...register('username')}
        />
      </FormField>

      <FormField label="Display name" htmlFor="displayName" error={errors.displayName?.message} required>
        <Input
          id="displayName"
          autoComplete="name"
          error={!!errors.displayName}
          placeholder="Your Name"
          {...register('displayName')}
        />
      </FormField>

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

      <FormField label="Password" htmlFor="password" error={errors.password?.message} required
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

      <FormField error={typeof errors.confirmAge?.message === 'string' ? errors.confirmAge.message : undefined}>
        <label className="flex items-start gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-[var(--primary)] cursor-pointer"
            {...register('confirmAge')}
          />
          <span className="text-sm text-[var(--text-muted)] leading-snug">
            I confirm I am 18 years of age or older.
          </span>
        </label>
      </FormField>

      <Button type="submit" variant="primary" fullWidth loading={isSubmitting}>
        Create account
      </Button>

      {!isModal && (
        <p className="text-sm text-center text-[var(--text-muted)]">
          Already have an account?{' '}
          <Link to={ROUTES.LOGIN} className="text-[var(--primary)] hover:underline">
            Log in
          </Link>
        </p>
      )}
    </form>
  );
}
