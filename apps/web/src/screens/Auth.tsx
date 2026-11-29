import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { Button } from '@/components/Button';
import { PasswordField, TextField } from '@/components/Field';
import { AlertIcon } from '@/components/icons';
import { LoadingState } from '@/components/States';
import { authErrorMessage, signIn, signUp } from '@/lib/auth-client';
import { ME_KEY, useMe, usePageMeta } from '@/lib/hooks';

/** Only same-site paths are followed after sign-in. */
export function safeNext(raw: string | null): string {
  if (raw && raw.startsWith('/') && !raw.startsWith('//')) return raw;
  return '/studio';
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function SignIn() {
  return <AuthScreen mode="sign-in" />;
}

export function SignUp() {
  return <AuthScreen mode="sign-up" />;
}

type Errors = { name?: string; email?: string; password?: string };

function AuthScreen({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  const signingUp = mode === 'sign-up';
  usePageMeta(
    signingUp ? 'Create a studio account' : 'Sign in',
    signingUp
      ? 'Create a free studio account to run race galleries and sell photos by bib number.'
      : 'Sign in to your studio to manage events, upload photos and see sales.',
  );
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useMe();

  const [name, setName] = useState('');
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (me.isPending) return <LoadingState />;
  if (me.data) return <Navigate to={next} replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const nextErrors: Errors = {};
    if (signingUp && name.trim().length < 2) nextErrors.name = 'Enter your name, at least 2 characters.';
    if (!EMAIL_RE.test(email.trim())) nextErrors.email = "That email address doesn't look right.";
    if (password.length < 8) nextErrors.password = 'Use at least 8 characters.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setPending(true);
    setFormError(null);
    try {
      const result = signingUp
        ? await signUp.email({ name: name.trim(), email: email.trim(), password })
        : await signIn.email({ email: email.trim(), password });
      if (result.error) {
        setFormError(authErrorMessage(result.error));
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ME_KEY });
      navigate(next, { replace: true });
    } catch {
      setFormError(authErrorMessage({ status: 0 }));
    } finally {
      setPending(false);
    }
  }

  const other = signingUp ? '/sign-in' : '/sign-up';
  const otherHref = params.get('next') ? `${other}?next=${encodeURIComponent(next)}` : other;

  return (
    <div className="page-col">
      <section className="auth-page" aria-labelledby="auth-title">
        <header>
          <h1 id="auth-title" className="auth-page__title">
            {signingUp ? 'Create your studio' : 'Sign in to your studio'}
          </h1>
          <p className="auth-page__lede">
            {signingUp
              ? 'For organizers and photographers. Free, no card needed. Runners never need an account.'
              : 'Manage events, upload photos and see your sales.'}
          </p>
        </header>
        <form className="auth-page__form" onSubmit={submit} noValidate>
          {signingUp ? (
            <TextField
              label="Name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={errors.name}
              required
            />
          ) : null}
          <TextField
            label="Email"
            type="email"
            autoComplete={signingUp ? 'email' : 'username'}
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
            required
          />
          <PasswordField
            label="Password"
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            hint={signingUp ? 'At least 8 characters.' : undefined}
            aside={
              signingUp ? undefined : (
                <Link
                  to={`/forgot-password${email.trim() ? `?email=${encodeURIComponent(email.trim())}` : ''}`}
                  className="font-medium text-foreground underline underline-offset-3"
                >
                  Forgot password?
                </Link>
              )
            }
            minLength={8}
            maxLength={128}
            required
          />
          {formError ? (
            <p className="note note--error" role="alert">
              <AlertIcon size={18} />
              <span>{formError}</span>
            </p>
          ) : null}
          <Button type="submit" variant="primary" size="lg" block pending={pending}>
            {pending ? 'One moment…' : signingUp ? 'Create account' : 'Sign in'}
          </Button>
        </form>
        <p className="auth-page__foot">
          {signingUp ? 'Already have an account? ' : 'New to Finishroll? '}
          <Link to={otherHref}>{signingUp ? 'Sign in' : 'Create a free account'}</Link>
        </p>
        {signingUp ? (
          <p className="auth-page__foot">
            By creating an account you agree to the <Link to="/terms">terms</Link> and the{' '}
            <Link to="/privacy">privacy policy</Link>.
          </p>
        ) : null}
      </section>
    </div>
  );
}
