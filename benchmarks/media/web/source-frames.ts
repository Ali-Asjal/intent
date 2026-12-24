// Stand-ins for webcam frames: a soft scene with moving shapes and sensor-like noise, so that the
// encoders have roughly as much to do as with a real desk.

function noiseTile(size: number): OffscreenCanvas {
  const tile = new OffscreenCanvas(size, size);
  const context = tile.getContext('2d');
  if (!context) throw new Error('No 2D canvas');
  const image = context.createImageData(size, size);
  // Seeded, so every engine gets the same frames.
  let seed = 1;
  for (let index = 0; index < image.data.length; index += 4) {
    seed = (seed * 16807) % 2147483647;
    const value = seed % 256;
    image.data.set([value, value, value, 26], index);
  }
  context.putImageData(image, 0, 0);
  return tile;
}

/** Hands over one frame at a time, so that they are never all in memory. */
export async function makeFrames(
  count: number,
  width: number,
  height: number,
  keep: (index: number, frame: Blob) => Promise<void>,
): Promise<void> {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas');
  const tile = noiseTile(512);
  for (let index = 0; index < count; index += 1) {
    const wall = context.createLinearGradient(0, 0, width, height);
    wall.addColorStop(0, '#6b6258');
    wall.addColorStop(1, '#22262c');
    context.fillStyle = wall;
    context.fillRect(0, 0, width, height);

    const sway = Math.sin(index / 9) * width * 0.04;
    context.fillStyle = '#b98a6c';
    context.beginPath();
    context.arc(width / 2 + sway, height * 0.42, height * 0.17, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#31415c';
    context.fillRect(width * 0.3 + sway, height * 0.6, width * 0.4, height * 0.4);
    context.fillStyle = '#e8e2d6';
    context.font = `${String(Math.round(height / 18))}px sans-serif`;
    context.fillText(`frame ${String(index)}`, width * 0.05, height * 0.1);

    const offset = (index * 97) % 512;
    for (let x = -offset; x < width; x += 512) {
      for (let y = -offset; y < height; y += 512) context.drawImage(tile, x, y);
    }
    await keep(index, await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 }));
  }
}
