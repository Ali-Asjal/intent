import { useId } from 'react';
import { logoGlyph, logoViewBox } from '@/domain/brand';
import { cn } from './cn';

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
