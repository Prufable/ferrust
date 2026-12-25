import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseChapter, parseInfo } from '../src/lib/chapter.ts';

const PATH = '/content/02-ownership/10-moves.md';
const chapter = (body: string) =>
  parseChapter(
    `---\ntitle: Moves\nlead: One line.\nminutes: 15\nsources:\n- The Book <https://x.test/a>\n---\n${body}`,
    PATH,
  );

test('reads the header and the file name', () => {
  const c = chapter('Hello.');
  assert.equal(c.number, 10);
  assert.equal(c.part, 2);
  assert.equal(c.slug, 'moves');
  assert.deepEqual(c.sources, [{ title: 'The Book', url: 'https://x.test/a' }]);
});

test('reads settings with and without quotes', () => {
  assert.deepEqual(parseInfo('rust predict fails=E0382 title="Two words"'), {
    words: ['rust', 'predict'],
    settings: { fails: 'E0382', title: 'Two words' },
  });
});

test('splits an exercise into its parts', () => {
  const [block] = chapter(
    '```rust exercise title="Add"\nfn add() {}\n--- hint\nThink.\n--- solution\nfn add() { }\n--- tests\n#[test]\n```',
  ).blocks;
  assert.equal(block.type, 'exercise');
  if (block.type !== 'exercise') return;
  assert.equal(block.starter, 'fn add() {}');
  assert.equal(block.hint, 'Think.');
  assert.equal(block.tests, '#[test]');
  assert.equal(block.id, 'moves/exercise-1');
});

test('reads memory steps with marks', () => {
  const [block] = chapter('```memory\n> First\nv: -> A | len 1\n+[A] 7\n===\n> Then\n~v: -> A\n```').blocks;
  if (block.type !== 'memory') throw new Error('not memory');
  assert.equal(block.steps.length, 2);
  assert.deepEqual(block.steps[0].heap[0], { name: 'A', cells: [{ text: '7' }], mark: 'new' });
  assert.equal(block.steps[1].stack[0].mark, 'dead');
});

test('an unclosed block is an error', () => {
  assert.throws(() => chapter('```rust\nfn main() {}'), /never closed/);
});
