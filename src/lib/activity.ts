import saved from '../../content/recorded.json';
import type { Activity } from '../activities/types.ts';
import type { Block } from './chapter.ts';
import { highlight, highlightLines, inline } from './html.ts';
import { keyOf, type Recorded } from './recorded.ts';

const records = saved as Record<string, Recorded>;

/** Turns a chapter block into what its activity needs, or null if it is plain text or code. */
export function toActivity(block: Block): Activity | null {
  switch (block.type) {
    case 'run':
      return {
        kind: 'run',
        block,
        html: highlight(block.code, 'rust'),
        saved: records[keyOf(block.code, block.tests)] ?? null,
      };
    case 'exercise':
      return {
        kind: 'exercise',
        block: { ...block, solution: '' },
        html: highlight(block.starter, 'rust'),
        solutionHtml: highlight(block.solution, 'rust'),
        hintHtml: block.hint ? inline(block.hint) : '',
      };
    case 'life':
      return {
        kind: 'life',
        block: { ...block, code: '', notes: [] },
        lines: highlightLines(block.code, 'rust'),
        notes: block.notes.map((n) => ({ line: n.line, html: inline(n.text) })),
      };
    case 'memory':
      return { kind: 'memory', block, captions: block.steps.map((s) => inline(s.caption)) };
    case 'order':
      return { kind: 'order', block: { ...block, items: [] }, items: block.items.map(inline) };
    case 'interleave':
      return { kind: 'interleave', block, won: inline(block.won) };
    case 'quiz':
      return {
        kind: 'quiz',
        block,
        html: block.questions.map((q) => ({
          question: inline(q.question),
          options: q.options.map((o) => inline(o.text)),
          why: inline(q.why),
        })),
      };
    default:
      return null;
  }
}
