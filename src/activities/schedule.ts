import type { InterleaveBlock } from '../lib/chapter.ts';

/**
 * A tiny machine for thread schedules. Steps are written in chapters as:
 *   r = x + 1       read shared variables or the thread's own, add or subtract, and store
 *   lock m          wait until m is free, then take it
 *   unlock m
 *   cas x old new r compare and swap; r is 1 if it worked
 *   wait x == 1     cannot run until this is true
 *   skip r == 0 2   jump over the next 2 steps if this is true
 */
export interface Schedule {
  shared: Record<string, number>;
  own: Record<string, number>[];
  /** Steps each thread has finished. */
  past: number[][];
}

export const begin = (block: InterleaveBlock): Schedule => ({
  shared: { ...block.shared },
  own: block.threads.map(() => ({})),
  past: block.threads.map(() => []),
});

type Vars = Record<string, number>;

const valueOf = (word: string, own: Vars, shared: Vars): number =>
  /^-?\d+$/.test(word) ? Number(word) : (own[word] ?? shared[word] ?? 0);

export function isTrue(test: string, own: Vars, shared: Vars): boolean {
  return test.split('&&').every((part) => {
    const [a, op, b] = part.trim().split(/\s+/);
    const x = valueOf(a, own, shared);
    const y = valueOf(b, own, shared);
    return op === '==' ? x === y : op === '!=' ? x !== y : op === '<' ? x < y : x > y;
  });
}

/** Whether a thread may run this step now. */
export function canRun(block: InterleaveBlock, s: Schedule, thread: number, step: number): boolean {
  const { steps, reorder } = block.threads[thread];
  if (s.past[thread].includes(step)) return false;
  if (!reorder && steps.some((_, i) => i < step && !s.past[thread].includes(i))) return false;
  return steps[step].ops.every((op) => {
    const [verb, ...rest] = op.split(/\s+/);
    if (verb === 'lock') return !s.shared[rest[0]];
    if (verb === 'wait') return isTrue(rest.join(' '), s.own[thread], s.shared);
    return true;
  });
}

export function run(block: InterleaveBlock, s: Schedule, thread: number, step: number): Schedule {
  const shared = { ...s.shared };
  const own = { ...s.own[thread] };
  const done = [...s.past[thread], step];
  const store = (name: string, value: number) => {
    if (name in shared) shared[name] = value;
    else own[name] = value;
  };
  for (const op of block.threads[thread].steps[step].ops) {
    const words = op.split(/\s+/);
    if (words[0] === 'lock') shared[words[1]] = 1;
    else if (words[0] === 'unlock') shared[words[1]] = 0;
    else if (words[0] === 'cas') {
      const [, name, old, next, result] = words;
      const worked = shared[name] === valueOf(old, own, shared);
      if (worked) shared[name] = valueOf(next, own, shared);
      store(result, worked ? 1 : 0);
    } else if (words[0] === 'skip') {
      if (isTrue(words.slice(1, 4).join(' '), own, shared)) {
        for (let i = 1; i <= Number(words[4]); i++) done.push(step + i);
      }
    } else if (words[1] === '=') {
      const [name, , a, sign, b] = words;
      const left = valueOf(a, own, shared);
      store(name, b === undefined ? left : left + (sign === '-' ? -1 : 1) * valueOf(b, own, shared));
    }
  }
  return {
    shared,
    own: s.own.map((o, i) => (i === thread ? own : o)),
    past: s.past.map((p, i) => (i === thread ? done : p)),
  };
}

export const isOver = (block: InterleaveBlock, s: Schedule): boolean =>
  block.threads.every((t, i) => s.past[i].length >= t.steps.length);

/** All thread variables together, so a goal can mention two threads' own variables. */
export const everything = (s: Schedule): Vars => Object.assign({}, ...s.own, s.shared);
