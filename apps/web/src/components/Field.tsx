import { useId, useState, type ComponentPropsWithRef, type ReactNode } from 'react';
import { Button } from './Button';

type FieldShellProps = {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  className?: string;
  /** A short note at the label's far end ("Optional", a counter). */
  aside?: ReactNode;
  children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode;
};

/** Label, control, hint and error, wired together for assistive tech. */
export function FieldShell({ label, hint, error, className, aside, children }: FieldShellProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`field${className ? ` ${className}` : ''}`}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="field__label">
          {label}
        </label>
        {aside ? <span className="field__hint">{aside}</span> : null}
      </div>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {hint ? (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="field__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type InputProps = ComponentPropsWithRef<'input'> & {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  aside?: ReactNode;
  mono?: boolean;
  fieldClassName?: string;
};

export function TextField({ label, hint, error, aside, mono, fieldClassName, className, ...rest }: InputProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} aside={aside} className={fieldClassName}>
      {({ id, describedBy, invalid }) => (
        <input
          id={id}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          className={`input${mono ? ' input--mono' : ''}${className ? ` ${className}` : ''}`}
          {...rest}
        />
      )}
    </FieldShell>
  );
}

/** A password field with a Show / Hide switch inside its right edge. */
export function PasswordField({ label, hint, error, aside, fieldClassName, className, ...rest }: Omit<InputProps, 'type' | 'mono'>) {
  const [shown, setShown] = useState(false);
  return (
    <FieldShell label={label} hint={hint} error={error} aside={aside} className={fieldClassName}>
      {({ id, describedBy, invalid }) => (
        <div className="field-affix">
          <input
            id={id}
            type={shown ? 'text' : 'password'}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            className={`input${className ? ` ${className}` : ''}`}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            {...rest}
          />
          <Button
            variant="quiet"
            size="sm"
            className="field-affix__button"
            aria-pressed={shown}
            aria-controls={id}
            aria-label={shown ? 'Hide password' : 'Show password'}
            onClick={() => setShown((v) => !v)}
          >
            {shown ? 'Hide' : 'Show'}
          </Button>
        </div>
      )}
    </FieldShell>
  );
}

type TextAreaProps = ComponentPropsWithRef<'textarea'> & {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  aside?: ReactNode;
  fieldClassName?: string;
};

export function TextAreaField({ label, hint, error, aside, fieldClassName, className, ...rest }: TextAreaProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} aside={aside} className={fieldClassName}>
      {({ id, describedBy, invalid }) => (
        <textarea
          id={id}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          className={`input${className ? ` ${className}` : ''}`}
          {...rest}
        />
      )}
    </FieldShell>
  );
}
