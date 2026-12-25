import { count } from '../lib/visits.ts';
import type { Account, AccountState } from './account.ts';
import { merge, parseProgress } from './merge.ts';
import { emptyProgress, type Progress } from './types.ts';

const KEY = 'ferrust.progress';
const SAVE_DELAY = 1500;

/**
 * The reader's progress. It always lives in this browser first, so everything works signed out and offline.
 * When an account is connected, the same data is also kept there.
 */
class ProgressStore {
  #progress: Progress = emptyProgress();
  #loaded = false;
  #listeners = new Set<() => void>();
  #account: Account | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;

  get(): Progress {
    if (!this.#loaded && typeof window !== 'undefined') {
      this.#loaded = true;
      this.#progress = this.#read();
      // Another tab changed it.
      window.addEventListener('storage', (e) => {
        if (e.key === KEY) this.#set(merge(this.#progress, this.#read()), false);
      });
    }
    return this.#progress;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  finishChapter(slug: string, done = true): void {
    this.#put('chapters', slug, done);
    if (done) void count('chapter-finished', { chapter: slug });
  }
  solveExercise(id: string): void {
    if (this.get().exercises[id]?.value) return;
    this.#put('exercises', id, true);
    void count('exercise-solved', { exercise: id });
  }
  /** Only the first answer to a question counts. */
  answer(id: string, right: boolean): void {
    if (!this.get().answers[id]) this.#put('answers', id, right);
  }
  saveDraft(id: string, code: string): void {
    this.#put('drafts', id, code);
  }
  visit(slug: string): void {
    this.#set({ ...this.get(), last: { value: slug, at: Date.now() } });
  }

  /** Adds progress from a file or another device to what is here. */
  add(data: unknown): void {
    this.#set(merge(this.get(), parseProgress(data)));
  }
  clear(): void {
    this.#set(emptyProgress());
  }

  /** Connects an account: its progress and this browser's are combined, then kept the same. */
  async connect(account: Account): Promise<void> {
    this.#account = account;
    account.subscribe((state) => void this.#sync(state));
    await this.#sync(account.state());
  }

  async #sync(state: AccountState): Promise<void> {
    if (!this.#account || state.status !== 'signed-in') return;
    const theirs = await this.#account.load();
    this.#set(theirs ? merge(this.get(), parseProgress(theirs)) : this.get());
  }

  #put(kind: 'chapters' | 'exercises' | 'answers' | 'drafts', key: string, value: boolean | string): void {
    const now = this.get();
    this.#set({ ...now, [kind]: { ...now[kind], [key]: { value, at: Date.now() } } });
  }

  #read(): Progress {
    try {
      return parseProgress(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      return emptyProgress();
    }
  }

  #set(next: Progress, save = true): void {
    this.#progress = next;
    if (save) {
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // Storage is full or switched off. The page still works for this visit.
      }
      this.#saveToAccount();
    }
    for (const listener of this.#listeners) listener();
  }

  #saveToAccount(): void {
    if (this.#account?.state().status !== 'signed-in') return;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.#account?.save(this.#progress).catch(() => {
        // Offline. This browser still has it, and the next change tries again.
      });
    }, SAVE_DELAY);
  }
}

export const progress = new ProgressStore();
