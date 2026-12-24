import { ImageResponse } from 'next/og';
import { BrandMark } from './brand-mark';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    <div style={{ display: 'flex', width: '100%', height: '100%', background: '#050505' }}>
      {/* The phone cuts its own rounded corners, which would clip the logo's line. */}
      <BrandMark size={180} framed={false} />
    </div>,
    size,
  );
}
