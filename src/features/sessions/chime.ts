'use client';

let context: AudioContext | undefined;

/** Two soft notes, made here so that there is no file to load. Falling to rest, rising to work. */
const tunes = { rest: [659.25, 493.88], work: [493.88, 659.25] } as const;

export function chime(tune: keyof typeof tunes) {
  context ??= new AudioContext();
  // Browsers hold sound back until the page has been used, as one just reloaded hasn't.
  if (context.state === 'suspended') void context.resume().catch(() => null);
  const { currentTime, destination } = context;
  for (const [index, frequency] of tunes[tune].entries()) {
    const start = currentTime + index * 0.22;
    const note = context.createOscillator();
    const volume = context.createGain();
    note.frequency.value = frequency;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(0.14, start + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.9);
    note.connect(volume).connect(destination);
    note.start(start);
    note.stop(start + 1);
  }
}
