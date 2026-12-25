import type {
  ExerciseBlock,
  InterleaveBlock,
  LifeBlock,
  MemoryBlock,
  OrderBlock,
  QuizBlock,
  RunBlock,
} from '../lib/chapter.ts';
import type { Recorded } from '../lib/recorded.ts';

/** A block as the page sends it to the browser: text already turned into HTML. */
export type Activity =
  | { kind: 'run'; block: RunBlock; html: string; saved: Recorded | null }
  | { kind: 'exercise'; block: ExerciseBlock; html: string; solutionHtml: string; hintHtml: string }
  | { kind: 'life'; block: LifeBlock; lines: string[]; notes: { line: number; html: string }[] }
  | { kind: 'memory'; block: MemoryBlock; captions: string[] }
  | { kind: 'order'; block: OrderBlock; items: string[] }
  | { kind: 'interleave'; block: InterleaveBlock; won: string }
  | { kind: 'quiz'; block: QuizBlock; html: { question: string; options: string[]; why: string }[] };
