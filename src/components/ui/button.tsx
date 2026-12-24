import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from './cn';

const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,scale] active:scale-[0.97] motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        // Gold means this is the thing to do, so there is seldom more than one in sight.
        primary:
          'bg-primary font-semibold text-primary-foreground shadow-key hover:bg-[color-mix(in_oklab,var(--primary)_88%,white)] hover:shadow-key-glow',
        outline: 'border bg-raised hover:border-input hover:bg-muted',
        ghost: 'hover:bg-muted',
        /** Quiet until pointed at, then gold for changing something and red for removing it. */
        edit: 'text-muted-foreground hover:bg-highlight/12 hover:text-highlight active:text-highlight',
        remove: 'text-muted-foreground hover:bg-alert/12 hover:text-alert active:text-alert',
        /** For what can't be undone. */
        danger: 'bg-alert font-semibold text-alert-foreground hover:bg-alert/88',
      },
      size: {
        // Fingers need more than a pointer does.
        default: 'h-9 px-4 pointer-coarse:h-11',
        sm: 'h-8 px-3 pointer-coarse:h-10',
        icon: 'size-9 pointer-coarse:size-10',
      },
    },
    defaultVariants: { variant: 'primary', size: 'default' },
  },
);

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    /** Style the child element, such as a link, instead of rendering a button. */
    asChild?: boolean;
  };

export function Button({
  className,
  variant,
  size,
  asChild = false,
  type = 'button',
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className);

  if (asChild) return <Slot.Root className={classes} {...props} />;
  return <button type={type} className={classes} {...props} />;
}
