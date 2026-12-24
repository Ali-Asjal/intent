'use client';

import { createContext, use, useSyncExternalStore } from 'react';
import { idle, type Recorder } from '@/media/capture/recorder';

export const RecorderContext = createContext<Recorder | null>(null);

export function useRecorder() {
  const recorder = use(RecorderContext);
  if (!recorder) throw new Error('useRecorder needs a RecordingProvider.');
  return recorder;
}

export function useRecording() {
  const recorder = useRecorder();
  return useSyncExternalStore(recorder.subscribe, recorder.getState, () => idle);
}

const channelName = 'intent:sessions';

/** Tells other tabs that a session changed, so that the one recording can follow it. */
export function announceSessions() {
  const channel = new BroadcastChannel(channelName);
  channel.postMessage(null);
  channel.close();
}

export function onSessionsAnnounced(listener: () => void) {
  const channel = new BroadcastChannel(channelName);
  channel.onmessage = listener;
  return () => {
    channel.close();
  };
}
