/** Draws evenly spaced frames of a clip side by side, filling the canvas. */
export async function drawFilmstrip(canvas: HTMLCanvasElement, url: string, signal: AbortSignal) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';

  const reached = (event: 'loadeddata' | 'seeked') =>
    new Promise<void>((resolve, reject) => {
      const stop = () => {
        reject(new DOMException('Stopped', 'AbortError'));
      };
      video.addEventListener(
        event,
        () => {
          resolve();
        },
        { once: true },
      );
      video.addEventListener('error', stop, { once: true });
      signal.addEventListener('abort', stop, { once: true });
    });

  try {
    const loaded = reached('loadeddata');
    video.src = url;
    await loaded;
    const count = Math.max(1, Math.round(canvas.width / ((canvas.height * 16) / 9)));
    const width = canvas.width / count;
    const scale = Math.max(width / video.videoWidth, canvas.height / video.videoHeight);
    const cropWidth = width / scale;
    const cropHeight = canvas.height / scale;
    for (let index = 0; index < count; index += 1) {
      const seeked = reached('seeked');
      video.currentTime = ((index + 0.5) / count) * video.duration;
      await seeked;
      context.drawImage(
        video,
        (video.videoWidth - cropWidth) / 2,
        (video.videoHeight - cropHeight) / 2,
        cropWidth,
        cropHeight,
        index * width,
        0,
        width,
        canvas.height,
      );
    }
  } catch (error) {
    // The strip is only a guide. Trimming works without it.
    if (!(error instanceof DOMException)) throw error;
  } finally {
    // Lets go of the decoder.
    video.removeAttribute('src');
    video.load();
  }
}
