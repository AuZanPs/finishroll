import { createAuthClient } from 'better-auth/react';

export const authClient = createAuthClient({ baseURL: window.location.origin });

export const { signIn, signUp, signOut, requestPasswordReset, resetPassword } = authClient;

/** An absolute link back into the app, for emails the API sends. */
export function appUrl(path: string): string {
  return `${window.location.origin}${path}`;
}

/** Better Auth's error codes, said plainly. */
export function authErrorMessage(error: { code?: string; message?: string; status?: number }): string {
  const code = (error.code ?? '').toUpperCase();
  if (code.includes('INVALID_EMAIL_OR_PASSWORD') || code.includes('INVALID_PASSWORD'))
    return "That email and password don't match.";
  if (code.includes('USER_ALREADY_EXISTS') || code.includes('EMAIL_ALREADY'))
    return 'This email already has an account. Try signing in.';
  if (code.includes('PASSWORD_TOO_SHORT')) return 'Use at least 8 characters.';
  if (code.includes('PASSWORD_TOO_LONG')) return 'That password is too long. Use 128 characters or fewer.';
  if (code.includes('INVALID_TOKEN')) return 'This link has expired or was already used. Ask for a new one.';
  if (code.includes('INVALID_EMAIL')) return "That email address doesn't look right.";
  if (code.includes('USER_NOT_FOUND')) return 'There is no account with this email yet.';
  if (error.status === 429) return 'Too many tries. Wait a few minutes and try again.';
  if (error.status === 0) return "We couldn't reach the server. Check your connection and try again.";
  return error.message?.trim() || 'That did not work. Try again in a moment.';
}
