import { tv, type VariantProps } from 'tailwind-variants';

/* 44px controls, 600 14px, a hairline inside the fill, scale(0.97) on press.
   Hover only where a fine pointer can hover (the `hover` variant in
   styles/theme.css). `pill` is the public header and hero shape. */
export const button = tv({
  base: [
    'relative inline-flex min-w-0 items-center justify-center gap-2 rounded-[var(--radius-button)] font-semibold whitespace-nowrap select-none cursor-pointer no-underline',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0',
    'transition-[background-color,color,box-shadow,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[var(--press-scale)]',
    'outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]',
    'disabled:pointer-events-none disabled:opacity-50',
    'aria-disabled:pointer-events-none aria-disabled:opacity-50',
    'data-pending:cursor-progress data-pending:!opacity-100',
  ],
  variants: {
    variant: {
      primary:
        'bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] hover:bg-[var(--accent-strong)] active:bg-[var(--accent-strong)]',
      secondary:
        'bg-secondary text-foreground shadow-[inset_0_0_0_1px_var(--line)] hover:bg-accent active:bg-accent',
      outline:
        'bg-transparent text-foreground shadow-[inset_0_0_0_1px_var(--line-strong)] hover:bg-secondary active:bg-accent',
      ghost: 'bg-transparent text-foreground hover:bg-secondary active:bg-accent',
      quiet:
        'bg-transparent text-muted-foreground hover:bg-secondary hover:text-foreground active:bg-accent',
      danger:
        'bg-error text-error-foreground hover:bg-[color-mix(in_oklch,var(--error)_86%,var(--fg))] active:bg-[color-mix(in_oklch,var(--error)_86%,var(--fg))]',
    },
    size: {
      sm: 'h-9 px-3 text-[13px] [&_svg]:size-4',
      md: 'h-11 px-4 text-sm [&_svg]:size-[18px]',
      lg: 'h-12 px-5 text-[15px] [&_svg]:size-5',
      xl: 'h-[52px] px-7 text-base [&_svg]:size-5',
      icon: 'size-11 [&_svg]:size-5',
    },
    pill: {
      true: 'rounded-full',
    },
    block: {
      true: 'w-full',
    },
  },
  defaultVariants: {
    variant: 'secondary',
    size: 'md',
  },
});

export type ButtonVariants = VariantProps<typeof button>;
