/** The icon's mark, for the images made from code. A planned block and the work done on it. */
export function BrandMark({ size }: Readonly<{ size: number }>) {
  const unit = size / 64;
  return (
    <div style={{ display: 'flex', position: 'relative', width: size, height: size }}>
      <div
        style={{
          position: 'absolute',
          left: 17 * unit,
          top: 13 * unit,
          width: 34 * unit,
          height: 38 * unit,
          borderRadius: 7 * unit,
          background: '#e9ab55',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 13 * unit,
          top: 17 * unit,
          width: 5 * unit,
          height: 26 * unit,
          borderRadius: 2.5 * unit,
          background: '#eeebe4',
        }}
      />
    </div>
  );
}
