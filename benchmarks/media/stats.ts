/** A frame kept by the capture worker. */
export interface Sample {
  /** Which one-second slot, counted from the first frame's timestamp. */
  slot: number;
  /** The frame's own timestamp, in milliseconds. */
  timestampMs: number;
  /** Wall-clock time the frame was on disk. */
  savedAt: number;
  bytes: number;
}

export interface CaptureSummary {
  expected: number;
  captured: number;
  /** Share of expected frames, from 0 to 1. */
  completeness: number;
  /** Longest time between saved frames. The camera clock stops during sleep, the wall clock doesn't. */
  longestTimestampGapS: number;
  longestWallGapS: number;
  averageFrameKB: number;
}

function longestGap(values: number[]): number {
  let longest = 0;
  for (let index = 1; index < values.length; index += 1) {
    longest = Math.max(longest, (values[index] ?? 0) - (values[index - 1] ?? 0));
  }
  return longest;
}

/**
 * Expected frames come from the wall clock, so that a camera that stops delivering counts as
 * missing frames instead of shortening the run.
 */
export function summariseCapture(
  samples: Sample[],
  elapsedMs: number,
  intervalMs = 1000,
): CaptureSummary {
  const expected = Math.floor(elapsedMs / intervalMs) + 1;
  const captured = samples.length;
  const bytes = samples.reduce((total, sample) => total + sample.bytes, 0);
  return {
    expected,
    captured,
    completeness: Math.min(1, captured / expected),
    longestTimestampGapS: longestGap(samples.map((sample) => sample.timestampMs)) / 1000,
    longestWallGapS: longestGap(samples.map((sample) => sample.savedAt)) / 1000,
    averageFrameKB: captured === 0 ? 0 : bytes / captured / 1024,
  };
}

/** Growth per hour of a series of readings, as the slope of a least-squares line. */
export function growthPerHour(readings: { atMs: number; value: number }[]): number {
  if (readings.length < 2) return 0;
  const meanAt = readings.reduce((total, reading) => total + reading.atMs, 0) / readings.length;
  const meanValue = readings.reduce((total, reading) => total + reading.value, 0) / readings.length;
  let covariance = 0;
  let variance = 0;
  for (const reading of readings) {
    covariance += (reading.atMs - meanAt) * (reading.value - meanValue);
    variance += (reading.atMs - meanAt) ** 2;
  }
  return variance === 0 ? 0 : (covariance / variance) * 3_600_000;
}
