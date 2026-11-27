import { isAxiosError } from 'axios';

/** Map API error codes to user-facing messages */
const CODE_MESSAGES: Record<string, string> = {
  VALIDATION_ERROR:        'Please check your input and try again.',
  UNAUTHENTICATED:         'You need to log in to do that.',
  ACCOUNT_SUSPENDED:       'Your account has been suspended.',
  FORBIDDEN:               "You don't have permission to do that.",
  NOT_FOUND:               'That page or resource could not be found.',
  EMAIL_TAKEN:             'An account with that email already exists.',
  USERNAME_TAKEN:          'That username is already taken.',
  INVALID_CREDENTIALS:     'Incorrect email, username or password.',
  INVALID_TOKEN:           'That link has expired or already been used. Request a new one.',
  RATE_LIMITED:            "You're doing that too quickly. Please wait a moment.",
  CONFLICT:                'That action conflicts with an existing record.',
  ALREADY_FRIENDS:         "You're already friends with this reader.",
  SELF_FRIEND:             "You can't send yourself a friend request.",
  BLOCKED:                 "This action isn't available between you and this user.",
  IMAGE_LIMIT_REACHED:     'A listing can have at most 5 photos.',
  FILE_TOO_LARGE:          'That file exceeds the 5 MB limit.',
  UNSUPPORTED_MEDIA_TYPE:  'Only JPEG, PNG and WebP images are allowed.',
  INTERNAL_SERVER_ERROR:   'Something went wrong on our end. Try again.',
};

const FALLBACK = 'Something went wrong. Try again.';

export function getErrorMessage(err: unknown): string {
  if (isAxiosError(err)) {
    const code: string | undefined = err.response?.data?.data?.code;
    if (code && CODE_MESSAGES[code]) return CODE_MESSAGES[code];
    // Never show raw server messages or stack traces
    return FALLBACK;
  }
  if (err instanceof Error) return FALLBACK;
  return FALLBACK;
}

export function getValidationErrors(err: unknown): Record<string, string> {
  if (!isAxiosError(err)) return {};
  const errors: Array<{ path: string; message: string }> | undefined =
    err.response?.data?.data?.errors;
  if (!errors) return {};
  return Object.fromEntries(errors.map((e) => [e.path, e.message]));
}
