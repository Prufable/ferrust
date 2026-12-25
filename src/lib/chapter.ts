/**
 * Reads a chapter file into blocks: prose, notes and activities.
 * The website and the tools both use this, so an activity is only described once.
 * The format is explained in docs/writing.md.
 */

export interface Source {
  title: string;
  url: string;
}

export type LifeKind = 'own' | 'shared' | 'mut';

export interface CodeBlock {
  type: 'code';
  lang: string;
  code: string;
  title?: string;
}
export interface RunBlock {
  type: 'run';
  id: string;
  code: string;
  title?: string;
  /** What the compiler and the program are expected to do. */
  expect: 'ok' | 'fails' | 'panics';
  errorCode?: string;
  crates: string[];
  tests: boolean;
  /** Why the compiler in the page gives another result, if it does. */
  native?: string;
  /** Asks the reader to guess before showing the result. */
  predict: boolean;
}
export interface ExerciseBlock {
  type: 'exercise';
  id: string;
  title: string;
  starter: string;
  tests: string;
  solution: string;
  hint?: string;
  crates: string[];
}
export interface LifeBlock {
  type: 'life';
  lines: { name: string; kind: LifeKind; from: number; to: number }[];
  code: string;
  notes: { line: number; text: string }[];
}
export interface MemoryCell {
  text: string;
  mark?: 'new' | 'dead';
}
export interface MemoryStep {
  caption: string;
  stack: { name: string; cells: MemoryCell[]; mark?: 'new' | 'dead' }[];
  heap: { name: string; cells: MemoryCell[]; mark?: 'new' | 'dead' }[];
}
export interface MemoryBlock {
  type: 'memory';
  title?: string;
  steps: MemoryStep[];
}
export interface OrderBlock {
  type: 'order';
  id: string;
  title: string;
  items: string[];
}
export interface InterleaveBlock {
  type: 'interleave';
  id: string;
  title: string;
  shared: Record<string, number>;
  threads: { name: string; reorder: boolean; steps: { label: string; ops: string[] }[] }[];
  bug: string;
  won: string;
}
export interface QuizQuestion {
  question: string;
  options: { text: string; right: boolean }[];
  why: string;
}
export interface QuizBlock {
  type: 'quiz';
  id: string;
  questions: QuizQuestion[];
}
export interface CompareBlock {
  type: 'compare';
  cpp: string;
  rust: string;
}
export interface ProseBlock {
  type: 'prose';
  markdown: string;
}
export interface NoteBlock {
  type: 'note';
  kind: 'cpp' | 'rule' | 'deep' | 'local';
  title: string;
  markdown: string;
}

export type Block =
  | ProseBlock
  | NoteBlock
  | CodeBlock
  | RunBlock
  | ExerciseBlock
  | LifeBlock
  | MemoryBlock
  | OrderBlock
  | InterleaveBlock
  | QuizBlock
  | CompareBlock;

export interface Chapter {
  number: number;
  slug: string;
  part: number;
  title: string;
  lead: string;
  minutes: number;
  sources: Source[];
  blocks: Block[];
}

const NOTE_TITLES: Record<NoteBlock['kind'], string> = {
  cpp: 'Comparison with C++',
  rule: 'Precise definition',
  deep: 'Further detail',
  local: 'Requires a local installation',
};

/** Splits `rust fails=E0382 title="Two words"` into its words and settings. */
export function parseInfo(info: string): { words: string[]; settings: Record<string, string> } {
  const words: string[] = [];
  const settings: Record<string, string> = {};
  for (const m of info.matchAll(/([\w-]+)=(?:"([^"]*)"|(\S+))|(\S+)/g)) {
    if (m[4]) words.push(m[4]);
    else settings[m[1]] = m[2] ?? m[3];
  }
  return { words, settings };
}

const markOf = (s: string): { text: string; mark?: 'new' | 'dead' } => {
  if (s.startsWith('+')) return { text: s.slice(1).trim(), mark: 'new' };
  if (s.startsWith('~')) return { text: s.slice(1).trim(), mark: 'dead' };
  return { text: s };
};

function parseLife(body: string): LifeBlock {
  const [head, code, notes = ''] = body.split(/^---$/m).map((s) => s.replace(/^\n|\n$/g, ''));
  return {
    type: 'life',
    code,
    lines: head.split('\n').map((l) => {
      const [name, kind, from, to] = l.trim().split(/\s+/);
      return { name, kind: kind as LifeKind, from: Number(from), to: Number(to) };
    }),
    notes: notes
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        const at = l.indexOf(':');
        return { line: Number(l.slice(0, at)), text: l.slice(at + 1).trim() };
      }),
  };
}

function parseMemory(body: string, title?: string): MemoryBlock {
  const steps = body.split(/^===$/m).map((part) => {
    const step: MemoryStep = { caption: '', stack: [], heap: [] };
    for (const raw of part.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith('>')) {
        step.caption = `${step.caption} ${line.slice(1).trim()}`.trim();
        continue;
      }
      const { text, mark } = markOf(line);
      const heap = text.match(/^\[([^\]]+)\]\s*(.*)$/);
      const at = text.indexOf(':');
      const name = heap ? heap[1] : text.slice(0, at).trim();
      const cells = (heap ? heap[2] : text.slice(at + 1))
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean)
        .map(markOf);
      (heap ? step.heap : step.stack).push({ name, cells, mark });
    }
    return step;
  });
  return { type: 'memory', title, steps };
}

function parseInterleave(body: string, id: string, title: string): InterleaveBlock {
  const block: InterleaveBlock = { type: 'interleave', id, title, shared: {}, threads: [], bug: '', won: '' };
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('shared ')) {
      for (const pair of line.slice(7).split(/\s+/)) {
        const [k, v] = pair.split('=');
        block.shared[k] = Number(v);
      }
    } else if (line.startsWith('bug:')) block.bug = line.slice(4).trim();
    else if (line.startsWith('won:')) block.won = line.slice(4).trim();
    else if (/^thread /.test(line)) {
      const words = line.split(/\s+/);
      block.threads.push({ name: words[1], reorder: words[2] === 'reorder', steps: [] });
    } else {
      const [label, ops = ''] = line.split('::').map((s) => s.trim());
      block.threads.at(-1)?.steps.push({
        label,
        ops: ops
          .split(';')
          .map((s) => s.trim())
          .filter(Boolean),
      });
    }
  }
  return block;
}

function parseQuiz(body: string, id: string): QuizBlock {
  const questions: QuizQuestion[] = [];
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const now = questions.at(-1);
    if (/^[-+] /.test(line)) now?.options.push({ text: line.slice(2), right: line[0] === '+' });
    else if (line.startsWith('> ') && now) now.why = line.slice(2);
    else questions.push({ question: line, options: [], why: '' });
  }
  return { type: 'quiz', id, questions };
}

function parseExercise(body: string, id: string, settings: Record<string, string>): ExerciseBlock {
  const parts: Record<string, string> = {};
  let name = 'starter';
  for (const line of body.split('\n')) {
    const m = line.match(/^--- (hint|solution|tests)$/);
    if (m) name = m[1];
    else parts[name] = parts[name] === undefined ? line : `${parts[name]}\n${line}`;
  }
  return {
    type: 'exercise',
    id,
    title: settings.title ?? 'Exercise',
    starter: parts.starter ?? '',
    solution: parts.solution ?? '',
    tests: parts.tests ?? '',
    hint: parts.hint?.trim(),
    crates: settings.crates?.split(',') ?? [],
  };
}

function parseFence(info: string, body: string, id: string): Block {
  const { words, settings } = parseInfo(info);
  const [lang, kind] = words;
  const title = settings.title;
  switch (lang) {
    case 'life':
      return parseLife(body);
    case 'memory':
      return parseMemory(body, title);
    case 'order':
      return {
        type: 'order',
        id,
        title: title ?? 'Put these in order',
        items: body.split('\n').filter(Boolean),
      };
    case 'interleave':
      return parseInterleave(body, id, title ?? 'Find a failing schedule');
    case 'quiz':
      return parseQuiz(body, id);
    case 'compare': {
      const [cpp, rust] = body.split(/^---$/m).map((s) => s.replace(/^\n|\n$/g, ''));
      return { type: 'compare', cpp, rust };
    }
  }
  if (lang !== 'rust' || kind === 'show') return { type: 'code', lang: lang ?? 'text', code: body, title };
  if (kind === 'exercise') return parseExercise(body, id, settings);
  return {
    type: 'run',
    id,
    code: body,
    title,
    expect: settings.fails ? 'fails' : words.includes('panics') ? 'panics' : 'ok',
    errorCode: settings.fails,
    crates: settings.crates?.split(',') ?? [],
    tests: words.includes('test'),
    predict: words.includes('predict'),
    native: settings.native,
  };
}

export function parseChapter(text: string, path: string): Chapter {
  const file = path.match(/(\d+)-[^/]*\/(\d+)-([^/]+)\.md$/);
  if (!file) throw new Error(`${path}: expected content/NN-part/NN-chapter.md`);
  const head = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!head) throw new Error(`${path}: no header`);

  const meta: Record<string, string> = {};
  const sources: Source[] = [];
  for (const line of head[1].split('\n')) {
    const link = line.match(/^- (.+?) <(.+)>$/);
    const pair = line.match(/^(\w+): (.*)$/);
    if (link) sources.push({ title: link[1], url: link[2] });
    else if (pair) meta[pair[1]] = pair[2];
  }

  const slug = file[3];
  const blocks: Block[] = [];
  const counts: Record<string, number> = {};
  let prose: string[] = [];
  const flush = () => {
    const markdown = prose.join('\n').trim();
    if (markdown) blocks.push({ type: 'prose', markdown });
    prose = [];
  };

  const lines = text.slice(head[0].length).split('\n');
  for (let i = 0; i < lines.length; i++) {
    const fence = lines[i].match(/^```(.+)$/);
    const note = lines[i].match(/^:::(cpp|rule|deep|local)(?: (.*))?$/);
    if (!fence && !note) {
      prose.push(lines[i]);
      continue;
    }
    flush();
    const end = fence ? '```' : ':::';
    const body: string[] = [];
    while (++i < lines.length && lines[i] !== end) body.push(lines[i]);
    if (i >= lines.length) throw new Error(`${path}: a block is never closed`);
    if (note) {
      const kind = note[1] as NoteBlock['kind'];
      blocks.push({ type: 'note', kind, title: note[2] ?? NOTE_TITLES[kind], markdown: body.join('\n') });
    } else if (fence) {
      const kind = fence[1].includes('exercise') ? 'exercise' : fence[1].split(' ')[0];
      counts[kind] = (counts[kind] ?? 0) + 1;
      blocks.push(parseFence(fence[1], body.join('\n'), `${slug}/${kind}-${counts[kind]}`));
    }
  }
  flush();

  return {
    number: Number(file[2]),
    part: Number(file[1]),
    slug,
    title: meta.title,
    lead: meta.lead,
    minutes: Number(meta.minutes ?? 20),
    sources,
    blocks,
  };
}
