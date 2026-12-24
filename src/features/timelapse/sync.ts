/** Keeps what is in this browser and what the account says in step. */
import { sessionListSchema } from '@/contracts/sessions';
import { timelapseListSchema, type CreateTimelapse } from '@/contracts/timelapses';
import type { FrameStore, Render } from '@/media/storage/frame-store';
import { send } from '../api-client';

const deviceKey = 'intent:device';

/** A random name for this browser, so that it knows which videos it holds. */
export function deviceId() {
  const known = window.localStorage.getItem(deviceKey);
  if (known) return known;
  const made = crypto.randomUUID();
  window.localStorage.setItem(deviceKey, made);
  return made;
}

/** Tells the account about a clip. The file stays here. */
async function noteRender(render: Render) {
  const details: CreateTimelapse = {
    id: render.id,
    focusSessionId: render.sessionId,
    deviceId: deviceId(),
    aspectRatio: render.aspectRatio,
    width: render.width,
    height: render.height,
    fps: render.fps,
    durationMs: render.durationMs,
    sizeBytes: render.video.size,
    mimeType: render.mimeType === 'video/webm' ? 'video/webm' : 'video/mp4',
    renderer: 'webcodecs',
  };
  await send('/timelapses', 'POST', details);
}

/**
 * Deletes footage of sessions that are gone, such as ones deleted on another device, then sends the
 * details of new clips and removes those of deleted ones. Each list is read after the one it is
 * checked against, so that nothing new looks left over.
 */
export async function tidyFootage(store: FrameStore) {
  const captures = await store.list();
  if (captures.length > 0) {
    const response = await send('/sessions');
    const { sessions } = sessionListSchema.parse(await response.json());
    const kept = new Set(sessions.map((session) => session.id));
    for (const { sessionId } of captures) {
      if (!kept.has(sessionId)) await store.remove(sessionId);
    }
  }

  const response = await send('/timelapses');
  const { timelapses } = timelapseListSchema.parse(await response.json());
  const renders = await store.renders();
  const noted = new Set(timelapses.map((one) => one.id));
  const held = new Set(renders.map((one) => one.id));
  for (const render of renders) if (!noted.has(render.id)) await noteRender(render);
  const here = deviceId();
  for (const one of timelapses) {
    if (one.deviceId === here && !held.has(one.id)) await send(`/timelapses/${one.id}`, 'DELETE');
  }
}
