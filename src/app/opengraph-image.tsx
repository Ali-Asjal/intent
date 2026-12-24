import { ImageResponse } from 'next/og';
import { BrandMark } from './brand-mark';

export const alt = 'Intent: plan your time, move goals forward and record focus sessions.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** The picture shown when a link to the site is shared. */
export default function ShareImage() {
  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        padding: 96,
        background: '#121418',
        color: '#eeebe4',
      }}
    >
      <div style={{ display: 'flex', marginLeft: -40 }}>
        <BrandMark size={200} />
      </div>
      <div style={{ fontSize: 112, marginTop: 8 }}>Intent</div>
      <div style={{ fontSize: 40, marginTop: 16, color: '#a5a198' }}>
        Plan your time, move goals forward and record focus sessions.
      </div>
    </div>,
    size,
  );
}
