import { logoGlyph, logoViewBox } from '@/components/ui/logo';

/** The logo for the images made from code, which can't follow the theme. */
export function BrandMark({ size, framed = true }: Readonly<{ size: number; framed?: boolean }>) {
  return (
    <svg width={size} height={size} viewBox={logoViewBox}>
      {framed && (
        <rect
          x="211"
          y="209"
          width="832"
          height="832"
          rx="225"
          fill="#050505"
          stroke="#ffcb05"
          strokeWidth="12"
        />
      )}
      <path d={logoGlyph} fill="#ffc709" />
    </svg>
  );
}
