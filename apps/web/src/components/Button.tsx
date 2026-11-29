import type { ComponentPropsWithRef } from 'react';
import { button, type ButtonVariants } from './button-variants';
import { LoadingMark } from './LoadingMark';

export type ButtonProps = ComponentPropsWithRef<'button'> &
  ButtonVariants & {
    /** Work in flight: disabled, but keeps its fill and width and shows the spokes mark. */
    pending?: boolean;
  };

export function Button({
  variant,
  size,
  pill,
  block,
  pending = false,
  disabled,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={button({ variant, size, pill, block, class: className })}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      data-pending={pending || undefined}
      {...rest}
    >
      {pending ? <LoadingMark size={16} /> : null}
      {children}
    </button>
  );
}
