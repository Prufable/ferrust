import type { Progress } from './types.ts';

/**
 * What signing in has to provide. Nothing implements it yet: docs/accounts.md explains how to add
 * GitHub and Google.
 */
export type Provider = 'github' | 'google';

export interface Reader {
  id: string;
  name: string;
  picture?: string;
}

export type AccountState = { status: 'signed-out' } | { status: 'signed-in'; reader: Reader };

export interface Account {
  state(): AccountState;
  subscribe(listener: (state: AccountState) => void): () => void;
  /** Must leave the page and come back. Sign-in pop-ups cannot report back to a page that runs the compiler. */
  signIn(provider: Provider, returnTo: string): Promise<void>;
  signOut(): Promise<void>;
  load(): Promise<unknown | null>;
  save(progress: Progress): Promise<void>;
}
