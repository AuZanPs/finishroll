import { useRef, useState, type ComponentPropsWithRef } from 'react';

type Props = Omit<ComponentPropsWithRef<'input'>, 'onChange' | 'value' | 'inputMode'> & {
  value: string;
  onChange: (value: string) => void;
  /** Class for the wrapper that holds the field and its ABC switch. */
  wrapperClassName?: string;
  /** Class for the ABC switch. */
  toggleClassName?: string;
};

/**
 * A bib number field. Phones get the numeric keypad; the ABC switch brings
 * back the letter keyboard for bibs like F207 or HM-207, and turns itself
 * on when letters arrive from a paste or a hardware keyboard.
 */
export function BibInput({
  value,
  onChange,
  wrapperClassName = 'bib-entry',
  toggleClassName = 'bib-entry__keys',
  className = 'input',
  ref,
  ...rest
}: Props) {
  const inner = useRef<HTMLInputElement | null>(null);
  const [letters, setLetters] = useState(() => /[a-z]/i.test(value));
  return (
    <div className={wrapperClassName}>
      <input
        ref={(node) => {
          inner.current = node;
          if (typeof ref === 'function') ref(node);
          else if (ref) ref.current = node;
        }}
        className={className}
        value={value}
        onChange={(e) => {
          if (/[a-z]/i.test(e.target.value)) setLetters(true);
          onChange(e.target.value);
        }}
        inputMode={letters ? 'text' : 'numeric'}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="characters"
        spellCheck={false}
        enterKeyHint="search"
        maxLength={12}
        {...rest}
      />
      <button
        type="button"
        className={`bib-keys ${toggleClassName}`.trim()}
        aria-pressed={letters}
        aria-label="Bib has letters"
        title={letters ? 'Switch to the number keypad' : 'Switch to the letter keyboard'}
        onClick={() => {
          setLetters((v) => !v);
          inner.current?.focus();
        }}
      >
        ABC
      </button>
    </div>
  );
}
