import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { begin, canRun, everything, isOver, isTrue, run, type Schedule } from '../src/activities/schedule.ts';
import { type InterleaveBlock, parseChapter } from '../src/lib/chapter.ts';

const chapters = globSync('content/*/*.md')
  .map((path) => parseChapter(readFileSync(path, 'utf8'), `/${path}`))
  .sort((a, b) => a.number - b.number);
const slugs = new Set(chapters.map((c) => c.slug));
const PAGES = ['/chapters/', '/playground/', '/cpp/', '/library/', '/glossary/', '/progress/', '/about/'];

/** Tries every schedule until one shows the failure. */
function canFail(block: InterleaveBlock): boolean {
  const seen = new Set<string>();
  const search = (s: Schedule): boolean => {
    const key = JSON.stringify([s.shared, s.own, s.past.map((p) => [...p].sort())]);
    if (seen.has(key)) return false;
    seen.add(key);
    const next = block.threads.flatMap((t, i) =>
      t.steps.flatMap((_, j) => (canRun(block, s, i, j) ? [run(block, s, i, j)] : [])),
    );
    if (isOver(block, s)) return block.bug !== 'stuck' && isTrue(block.bug, {}, everything(s));
    if (next.length === 0) return block.bug === 'stuck';
    return next.some(search);
  };
  return search(begin(block));
}

test('chapters are numbered without gaps, and have unique addresses', () => {
  assert.deepEqual(
    chapters.map((c) => c.number),
    chapters.map((_, i) => i + 1),
  );
  assert.equal(slugs.size, chapters.length);
});

for (const chapter of chapters) {
  test(`${chapter.number} ${chapter.slug}`, () => {
    assert.ok(chapter.title && chapter.lead && chapter.minutes > 0, 'has a title, a lead and a time');
    assert.ok(chapter.sources.length > 0, 'names its sources');
    assert.ok(
      chapter.blocks.some((b) => b.type === 'exercise'),
      'has an exercise',
    );
    assert.equal(chapter.blocks.at(-1)?.type, 'quiz', 'ends with questions');

    for (const block of chapter.blocks) {
      if (block.type === 'quiz') {
        for (const q of block.questions) {
          assert.equal(q.options.filter((o) => o.right).length, 1, `one right answer: ${q.question}`);
          assert.ok(q.options.length > 1 && q.why, `options and a reason: ${q.question}`);
        }
      } else if (block.type === 'interleave') {
        assert.ok(canFail(block), `${block.title} can be reached`);
      } else if (block.type === 'life') {
        const rows = block.code.split('\n').length;
        for (const l of block.lines)
          assert.ok(l.from >= 1 && l.from <= l.to && l.to <= rows, `line of ${l.name}`);
        for (const n of block.notes) assert.ok(n.line >= 1 && n.line <= rows, `note for line ${n.line}`);
      } else if (block.type === 'prose' || block.type === 'note') {
        assert.ok(!/^(```|:::)/m.test(block.markdown), 'has no unknown block');
        for (const [, link] of block.markdown.matchAll(/\]\((\/[^)]*)\)/g)) {
          const slug = link.match(/^\/learn\/([^/]+)\/$/)?.[1];
          assert.ok(slug ? slugs.has(slug) : PAGES.includes(link), `link to ${link}`);
        }
      }
    }
  });
}
