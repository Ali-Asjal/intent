import { useId } from 'react';
import { cn } from './cn';

/** The letter in the logo, drawn in the space of `logoViewBox`. */
export const logoGlyph =
  'M627 297 688 359.5 627 421.5 566 360ZM605 436C610 436 616 440 622 444 640 456 654 467 668 473 692 483 706 474 718 463 714 482 690 505 667 517V755C667 805 676 838 694 863 710 886 725 891 741 881 739 890 733 897 726 903L662 960C634 931 611 893 597 848 584 865 571 877 554 886 575 860 588 830 588 785V523C566 499 542 494 531 516 533 494 552 476 566 463 580 450 598 436 605 436Z';
export const logoViewBox = '193 191 868 868';

type LogoProps = {
  className?: string;
  /** The line around it, in the logo's own units. Small logos need a thicker one to show. */
  line?: number;
};

/** Intent's logo: black in the dark theme and white in the light one. */
export function Logo({ className, line = 10 }: Readonly<LogoProps>) {
  const gold = useId();
  return (
    <svg
      role="img"
      aria-label="Intent"
      viewBox={logoViewBox}
      className={cn('shrink-0 overflow-visible', className)}
    >
      <linearGradient id={gold} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffd400" />
        <stop offset="1" stopColor="#fdb90d" />
      </linearGradient>
      <rect
        x={205 + line / 2}
        y={203 + line / 2}
        width={844 - line}
        height={844 - line}
        rx="225"
        className="fill-[light-dark(#fff,#050505)]"
        stroke="#ffcb05"
        strokeWidth={line}
      />
      <path d={logoGlyph} fill={`url(#${gold})`} />
    </svg>
  );
}
