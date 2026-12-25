import { useSyncExternalStore } from 'react';
import { progress } from './store.ts';
import { emptyProgress, type Progress } from './types.ts';

const none = emptyProgress();

/** The reader's progress, kept up to date. Empty while the page is being built. */
export const useProgress = (): Progress =>
  useSyncExternalStore(
    progress.subscribe,
    () => progress.get(),
    () => none,
  );
