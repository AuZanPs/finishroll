import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button } from '@/components/Button';
import { button } from '@/components/button-variants';
import { PasswordField, TextField } from '@/components/Field';
import { AlertIcon, MailIcon } from '@/components/icons';
import { useToast } from '@/components/Toast';
import { appUrl, authErrorMessage, requestPasswordReset, resetPassword } from '@/lib/auth-client';
import { usePageMeta } from '@/lib/hooks';
import { EMAIL_RE } from './Auth';

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className="note note--error" role="alert">
      <AlertIcon size={18} />
      <span>{message}</span>
    </p>
  );
}

/**
 * Ask for a reset link. The answer is the same whether or not the address
 * has an account, so the page can't be used to test addresses.
 */
export function ForgotPassword() {
  usePageMeta('Reset your password', 'Get a link to choose a new password for your Finishroll studio.');
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!EMAIL_RE.test(email.trim())) {
      setEmailError("That email address doesn't look right.");
      return;
    }
    setEmailError(null);
    setError(null);
    setPending(true);
    try {
      const result = await requestPasswordReset({
        email: email.trim(),
        redirectTo: appUrl('/reset-password'),
      });
      // Only a rate limit is worth saying; anything else gets the same answer.
      if (result.error?.status === 429) {
        setError(authErrorMessage(result.error));
        return;
      }
      setSent(true);
    } catch {
      setError(authErrorMessage({ status: 0 }));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="page-col">
      <section className="auth-page" aria-labelledby="forgot-title">
        <header>
          <h1 id="forgot-title" className="auth-page__title">
            Forgot your password?
          </h1>
          <p className="auth-page__lede">We'll email you a link to choose a new one.</p>
        </header>
        {sent ? (
          <div className="flex flex-col gap-4" role="status" aria-live="polite">
            <p className="note">
              <MailIcon size={18} />
              <span>If that email has an account, we've sent a link to reset the password.</span>
            </p>
            <p className="text-sm text-muted-foreground">
              The link works once and expires in an hour. Check your spam folder if it doesn't arrive in
              a few minutes.
            </p>
            <Link to="/sign-in" className={button({ variant: 'outline', class: 'self-start' })}>
              Back to sign in
            </Link>
          </div>
        ) : (
          <form className="auth-page__form" onSubmit={submit} noValidate>
            <TextField
              label="Email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={emailError}
              required
            />
            <FormError message={error} />
            <Button type="submit" variant="primary" size="lg" block pending={pending}>
              {pending ? 'One moment…' : 'Send reset link'}
            </Button>
            <Link to="/sign-in" className={button({ variant: 'quiet', class: 'self-start' })}>
              Back to sign in
            </Link>
          </form>
        )}
      </section>
    </div>
  );
}

/**
 * Choose a new password from the emailed link. The API sends the visitor
 * here with `?token=…`, or with `?error=INVALID_TOKEN` when the link was
 * used or has expired.
 */
export function ResetPassword() {
  usePageMeta('Choose a new password', 'Set a new password for your Finishroll studio.');
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const token = params.get('token');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(Boolean(params.get('error')) || !token);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!token) return;
    const next: typeof errors = {};
    if (password.length < 8) next.password = 'Use at least 8 characters.';
    else if (password.length > 128) next.password = 'Use 128 characters or fewer.';
    if (confirm !== password) next.confirm = "The passwords don't match.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setError(null);
    setPending(true);
    try {
      const result = await resetPassword({ newPassword: password, token });
      if (result.error) {
        if ((result.error.code ?? '').toUpperCase().includes('INVALID_TOKEN')) setExpired(true);
        else setError(authErrorMessage(result.error));
        return;
      }
      toast('Password changed. Sign in with your new password.');
      navigate('/sign-in', { replace: true });
    } catch {
      setError(authErrorMessage({ status: 0 }));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="page-col">
      <section className="auth-page" aria-labelledby="reset-title">
        <header>
          <h1 id="reset-title" className="auth-page__title">
            {expired ? 'This link has expired' : 'Choose a new password'}
          </h1>
          <p className="auth-page__lede">
            {expired
              ? 'Reset links work once and expire after an hour. Ask for a new one.'
              : 'After this, every other device signed in to your studio is signed out.'}
          </p>
        </header>
        {expired ? (
          <Link to="/forgot-password" className={button({ variant: 'primary', size: 'lg', class: 'self-start' })}>
            Ask for a new link
          </Link>
        ) : (
          <form className="auth-page__form" onSubmit={submit} noValidate>
            <PasswordField
              label="New password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
              hint="At least 8 characters."
              minLength={8}
              maxLength={128}
              required
            />
            <PasswordField
              label="Confirm new password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              error={errors.confirm}
              minLength={8}
              maxLength={128}
              required
            />
            <FormError message={error} />
            <Button type="submit" variant="primary" size="lg" block pending={pending}>
              {pending ? 'One moment…' : 'Save new password'}
            </Button>
            <Link to="/sign-in" className={button({ variant: 'quiet', class: 'self-start' })}>
              Back to sign in
            </Link>
          </form>
        )}
      </section>
    </div>
  );
}
