import { type Entry, emptyProgress, type Progress } from './types.ts';

/** The newer entry. On a tie the larger value wins, so every device picks the same one. */
function newer<T>(a: Entry<T> | undefined, b: Entry<T> | undefined): Entry<T> | undefined {
  if (!a || !b) return a ?? b;
  if (a.at !== b.at) return a.at > b.at ? a : b;
  return JSON.stringify(a.value) >= JSON.stringify(b.value) ? a : b;
}

function mergeRecords<T>(a: Record<string, Entry<T>>, b: Record<string, Entry<T>>): Record<string, Entry<T>> {
  const out = { ...a };
  for (const [key, entry] of Object.entries(b)) out[key] = newer(out[key], entry) as Entry<T>;
  return out;
}

/** Combines two copies. The order does not matter, and merging twice changes nothing. */
export function merge(a: Progress, b: Progress): Progress {
  const out: Progress = {
    version: 1,
    chapters: mergeRecords(a.chapters, b.chapters),
    exercises: mergeRecords(a.exercises, b.exercises),
    answers: mergeRecords(a.answers, b.answers),
    drafts: mergeRecords(a.drafts, b.drafts),
  };
  const last = newer(a.last, b.last);
  if (last) out.last = last;
  return out;
}

const isEntry = (v: unknown, type: 'boolean' | 'string'): boolean =>
  typeof v === 'object' &&
  v !== null &&
  typeof (v as Entry<unknown>).value === type &&
  Number.isFinite((v as Entry<unknown>).at);

/** Reads saved or imported data, dropping anything that is not progress. */
export function parseProgress(data: unknown): Progress {
  const out = emptyProgress();
  if (typeof data !== 'object' || data === null) return out;
  const from = data as Record<string, unknown>;
  for (const [key, type] of [
    ['chapters', 'boolean'],
    ['exercises', 'boolean'],
    ['answers', 'boolean'],
    ['drafts', 'string'],
  ] as const) {
    const entries = Object.entries((from[key] as Record<string, unknown>) ?? {}).filter(([, v]) =>
      isEntry(v, type),
    );
    out[key] = Object.fromEntries(entries) as never;
  }
  if (isEntry(from.last, 'string')) out.last = from.last as Entry<string>;
  return out;
}
