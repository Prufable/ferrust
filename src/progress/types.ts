/**
 * What Ferrust remembers about a reader.
 *
 * Every entry carries the time it was last changed. That makes two copies easy to combine, so work done
 * before signing in, or on another device, is never lost. See docs/accounts.md.
 */

export interface Entry<T> {
  value: T;
  /** Milliseconds since 1970, from the device that made the change. */
  at: number;
}

export interface Progress {
  version: 1;
  /** Chapters marked as finished, by slug. */
  chapters: Record<string, Entry<boolean>>;
  /** Exercises whose tests passed, by block id. */
  exercises: Record<string, Entry<boolean>>;
  /** Quiz answers that were right the first time, by question id. */
  answers: Record<string, Entry<boolean>>;
  /** Code the reader changed, by block id. An empty string means they put it back. */
  drafts: Record<string, Entry<string>>;
  /** The chapter opened last. */
  last?: Entry<string>;
}

export const emptyProgress = (): Progress => ({
  version: 1,
  chapters: {},
  exercises: {},
  answers: {},
  drafts: {},
});
