/** The app's own fonts, for words drawn on a canvas. That doesn't wait for a font as a page does. */
const files = [
  { family: 'Satoshi', url: '/fonts/satoshi-variable-1.woff2', weight: '300 900' },
  { family: 'Instrument Serif', url: '/fonts/instrument-serif-5.3.1.woff2', weight: '400' },
];

/** Loads the page's fonts for drawing. If one can't be, a font of the system takes its place. */
export async function loadPageFonts(): Promise<void> {
  await Promise.allSettled(files.map(({ family }) => document.fonts.load(`40px '${family}'`)));
}

/** The same for a worker, which knows nothing of the page's fonts. */
export async function loadWorkerFonts(): Promise<void> {
  const { fonts } = self as unknown as { fonts: FontFaceSet };
  await Promise.allSettled(
    files.map(async ({ family, url, weight }) => {
      const face = new FontFace(family, `url(${new URL(url, self.location.origin).href})`, {
        weight,
      });
      fonts.add(await face.load());
    }),
  );
}
