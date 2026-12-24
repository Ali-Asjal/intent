export const formatBytes = (bytes: number) =>
  bytes < 1_000_000
    ? `${String(Math.ceil(bytes / 1000))} KB`
    : `${(bytes / 1_000_000).toFixed(1)} MB`;

/** A clip's length, such as `0:12`. Under ten seconds, tenths matter: `0:06.4`. */
export function formatClip(ms: number) {
  const tenths = Math.round(ms / 100);
  const minutes = Math.floor(tenths / 600);
  const rest = (tenths % 600) / 10;
  const seconds = tenths < 100 ? rest.toFixed(1).padStart(4, '0') : String(Math.floor(rest));
  return `${String(minutes)}:${seconds.padStart(2, '0')}`;
}
