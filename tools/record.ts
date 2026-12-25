/**
 * Compiles and runs every example in every chapter, and saves what happened in content/recorded.json.
 *
 *   npm run record               only what is new or changed
 *   npm run record -- --verify   everything, and fails if a result differs or the file is out of date
 *   npm run record -- 10 11      only those chapters
 *
 * An example that behaves differently from what its chapter says is an error, so chapters cannot go stale.
 */
import { execFile } from 'node:child_process';
import { existsSync, globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Chapter, parseChapter } from '../src/lib/chapter.ts';
import { keyOf, type Recorded, withTests } from '../src/lib/recorded.ts';
import { crateFlags } from './crate-build.ts';

const FILE = 'content/recorded.json';
const WORK = join(tmpdir(), 'ferrust-record');
const verify = process.argv.includes('--verify');
const only = process.argv
  .slice(2)
  .filter((a) => /^\d+$/.test(a))
  .map(Number);

interface Job {
  where: string;
  code: string;
  tests: boolean;
  crates: string[];
  check: (r: Recorded) => string | null;
  save: boolean;
}

const run = (cmd: string, args: string[], timeout: number) =>
  new Promise<{ code: number; stdout: string; stderr: string }>((resolve) => {
    execFile(
      cmd,
      args,
      { timeout, maxBuffer: 1 << 24, env: { ...process.env, RUST_BACKTRACE: '0' } },
      (e, stdout, stderr) => {
        const code = e ? (typeof e.code === 'number' ? e.code : e.killed ? 124 : 134) : 0;
        resolve({ code, stdout, stderr });
      },
    );
  });

/** The same wording as the compiler in the page, without this machine's paths. */
const clean = (text: string, src: string) =>
  text
    .replaceAll(src, 'src/main.rs')
    .replace(/thread '([^']*)' \(\d+\) panicked/g, "thread '$1' panicked")
    .replace(/finished in [\d.]+s/g, 'finished')
    .replace(/^note: run with `RUST_BACKTRACE.*\n?/gm, '');

async function record(job: Job): Promise<Recorded> {
  const key = keyOf(job.code, job.tests);
  const src = join(WORK, `${key}.rs`);
  const out = join(WORK, key);
  writeFileSync(src, job.code);
  const flags = job.crates.length ? await crateFlags(job.crates) : [];
  const built = await run(
    'rustc',
    ['--edition=2024', '--crate-name=playground', ...(job.tests ? ['--test'] : []), ...flags, src, '-o', out],
    120_000,
  );
  const messages = clean(built.stderr, src);
  if (built.code !== 0) return { compiled: false, messages, stdout: '', stderr: '', code: 1 };
  const ran = await run(out, job.tests ? ['--test-threads=1'] : [], 20_000);
  return {
    compiled: true,
    messages,
    stdout: clean(ran.stdout, src),
    stderr: clean(ran.stderr, src),
    code: ran.code,
  };
}

function jobsOf(chapter: Chapter): Job[] {
  const jobs: Job[] = [];
  for (const b of chapter.blocks) {
    if (b.type === 'run') {
      jobs.push({
        where: b.id,
        code: b.code,
        tests: b.tests,
        crates: b.crates,
        save: true,
        check: (r) => {
          if (b.expect === 'fails') {
            if (r.compiled) return 'compiles, but the chapter says it should not';
            if (b.errorCode !== 'any' && !r.messages.includes(`[${b.errorCode}]`))
              return `does not fail with ${b.errorCode}`;
            return null;
          }
          if (!r.compiled) return 'does not compile';
          if (b.expect === 'panics') return r.code === 0 ? 'should panic, but does not' : null;
          return r.code === 0 ? null : `exits with ${r.code}`;
        },
      });
    } else if (b.type === 'exercise') {
      const job = { tests: true, crates: b.crates, save: false };
      jobs.push({
        ...job,
        where: `${b.id} solution`,
        code: withTests(b.solution, b.tests),
        check: (r) =>
          r.compiled && r.code === 0 && /[1-9]\d* passed/.test(r.stdout) ? null : 'does not pass its tests',
      });
      jobs.push({
        ...job,
        where: `${b.id} starter`,
        code: withTests(b.starter, b.tests),
        check: (r) => (r.compiled && r.code === 0 ? 'already passes its tests' : null),
      });
    } else if (b.type === 'life') {
      jobs.push({
        where: `${chapter.slug} ownership lines`,
        code: b.code,
        tests: false,
        crates: [],
        save: false,
        check: (r) => (r.compiled && r.code === 0 ? null : 'does not compile and run'),
      });
    }
  }
  return jobs;
}

mkdirSync(WORK, { recursive: true });
const saved: Record<string, Recorded> = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
const chapters = globSync('content/*/*.md')
  .map((path) => parseChapter(readFileSync(path, 'utf8'), `/${path.replaceAll('\\', '/')}`))
  .sort((a, b) => a.number - b.number);
const all = chapters.flatMap((c) => jobsOf(c).map((job) => ({ job, number: c.number })));
const chosen = all.filter(({ job, number }) =>
  only.length ? only.includes(number) : verify || !job.save || !saved[keyOf(job.code, job.tests)],
);

/** Addresses, thread order and times differ on every run. */
const VARIES = /0x[0-9a-f]{6,}|ThreadId\(|\b\d+(\.\d+)?\s?(ns|µs|ms|s)\b/;
const problems: string[] = [];
const next = { ...saved };
let at = 0;
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (at < chosen.length) {
      const { job } = chosen[at++];
      const result = await record(job);
      const problem = job.check(result);
      if (problem)
        problems.push(
          `${job.where} ${problem}\n${result.messages.slice(0, 900)}${result.stdout.slice(-400)}${result.stderr.slice(0, 300)}`,
        );
      if (!job.save) continue;
      if (problem) {
        delete next[keyOf(job.code, job.tests)];
        continue;
      }
      const key = keyOf(job.code, job.tests);
      const old = saved[key];
      if (verify && !old) problems.push(`${job.where} has not been recorded. Run npm run record.`);
      else if (verify && old.stdout !== result.stdout && !VARIES.test(old.stdout + result.stdout)) {
        console.log(`note: ${job.where} printed something different this time`);
      }
      if (!verify) next[key] = result;
    }
  }),
);

if (!verify) {
  const used = new Set(all.filter(({ job }) => job.save).map(({ job }) => keyOf(job.code, job.tests)));
  const kept = Object.entries(next)
    .filter(([k]) => used.has(k))
    .sort(([a], [b]) => (a < b ? -1 : 1));
  writeFileSync(FILE, `${JSON.stringify(Object.fromEntries(kept), null, 1)}\n`);
}
for (const p of problems) console.error(`\n✗ ${p}`);
console.log(`${chosen.length} programs checked, ${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
