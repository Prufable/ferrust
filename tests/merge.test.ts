import assert from 'node:assert/strict';
import { test } from 'node:test';
import { merge, parseProgress } from '../src/progress/merge.ts';
import { emptyProgress, type Progress } from '../src/progress/types.ts';

const at = (chapters: Progress['chapters'], rest: Partial<Progress> = {}): Progress => ({
  ...emptyProgress(),
  chapters,
  ...rest,
});

const phone = at(
  { moves: { value: true, at: 5 }, borrows: { value: false, at: 9 } },
  { last: { value: 'borrows', at: 9 } },
);
const laptop = at(
  { borrows: { value: true, at: 4 }, drop: { value: true, at: 2 } },
  { last: { value: 'drop', at: 4 } },
);

test('keeps work from both devices, and the newer of two changes', () => {
  const both = merge(phone, laptop);
  assert.deepEqual(both.chapters, {
    moves: { value: true, at: 5 },
    borrows: { value: false, at: 9 },
    drop: { value: true, at: 2 },
  });
  assert.equal(both.last?.value, 'borrows');
});

test('the order does not matter, even for changes at the same moment', () => {
  assert.deepEqual(merge(phone, laptop), merge(laptop, phone));
  const a = at({ moves: { value: true, at: 5 } });
  const b = at({ moves: { value: false, at: 5 } });
  assert.deepEqual(merge(a, b), merge(b, a));
});

test('merging again changes nothing', () => {
  const both = merge(phone, laptop);
  assert.deepEqual(merge(both, laptop), both);
  assert.deepEqual(merge(both, both), both);
});

test('reading drops anything that is not progress', () => {
  assert.deepEqual(parseProgress(null), emptyProgress());
  const read = parseProgress({
    chapters: { moves: { value: true, at: 1 }, bad: { value: 'yes', at: 1 }, worse: 3 },
    drafts: { 'moves/rust-1': { value: 'fn main() {}', at: Number.NaN } },
  });
  assert.deepEqual(read, at({ moves: { value: true, at: 1 } }));
});
