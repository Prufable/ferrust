/**
 * Runs every example and every solution with the compiler that readers use, in a real browser, and checks
 * the built site: links, page widths and script errors.
 *
 *   CHROME=/path/to/chrome npm run check:browser            everything
 *   CHROME=/path/to/chrome npm run check:browser -- 46 47   only those chapters
 *
 * Build first. The compiler itself needs a few minutes for the whole course.
 */
import { existsSync, globSync, readFileSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';
import { parseChapter } from '../src/lib/chapter.ts';
import { keyOf, type Recorded, withTests } from '../src/lib/recorded.ts';
import { serve } from './server.ts';

const SITE = 'http://localhost:4330/ferrust';
const WIDTHS = [360, 768, 1280];
const only = process.argv
  .slice(2)
  .filter((a) => /^\d+$/.test(a))
  .map(Number);
const problems: string[] = [];
const report = (text: string) => {
  problems.push(text);
  console.error(`✗ ${text}`);
};

interface Job {
  where: string;
  code: string;
  tests: boolean;
  expect: 'ok' | 'fails' | 'panics' | 'passes';
  errorCode?: string;
  recorded?: Recorded;
  native?: string;
}

const saved: Record<string, Recorded> = JSON.parse(readFileSync('content/recorded.json', 'utf8'));
const jobs: Job[] = globSync('content/*/*.md')
  .map((path) => parseChapter(readFileSync(path, 'utf8'), `/${path.replaceAll('\\', '/')}`))
  .filter((c) => !only.length || only.includes(c.number))
  .sort((a, b) => a.number - b.number)
  .flatMap((c) =>
    c.blocks.flatMap((b): Job[] => {
      if (b.type === 'run')
        return [
          {
            where: b.id,
            code: b.code,
            tests: b.tests,
            expect: b.expect,
            errorCode: b.errorCode,
            recorded: saved[keyOf(b.code, b.tests)],
            native: b.native,
          },
        ];
      if (b.type === 'exercise')
        return [
          { where: `${b.id} solution`, code: withTests(b.solution, b.tests), tests: true, expect: 'passes' },
        ];
      return [];
    }),
  );

type Ran = Recorded & { timedOut: boolean };

/** Talks to the compiler worker directly, as src/runner/runner.ts does. */
const run = (page: Page, job: Job): Promise<Ran> =>
  page.evaluate(
    ({ code, tests }) =>
      new Promise<Ran>((resolve) => {
        const w = window as unknown as { rust?: Worker; next?: number };
        w.rust ??= new Worker('/ferrust/toolchain/kernel/kernel-worker.js', { type: 'module' });
        w.next = (w.next ?? 0) + 1;
        const id = w.next;
        const r: Ran = { compiled: false, messages: '', stdout: '', stderr: '', code: -1, timedOut: false };
        const listen = ({ data: m }: MessageEvent) => {
          if (m.id !== id) return;
          if (m.type === 'output') {
            if (m.stream === 'compiler') r.messages += m.text;
            else r[m.stream as 'stdout' | 'stderr'] += m.text;
          } else if (m.type === 'error' || m.type === 'done') {
            if (m.type === 'error') r.messages += m.text;
            if (m.stage === 'compile') r.compiled = m.code === 0;
            r.code = m.code ?? -1;
            r.timedOut = !!m.timedOut;
            if (m.type === 'error' || m.stage === 'run' || !m.runs) {
              w.rust?.removeEventListener('message', listen);
              resolve(r);
            }
          }
        };
        w.rust.addEventListener('message', listen);
        w.rust.postMessage({
          type: 'run',
          id,
          source: code,
          tests,
          edition: '2024',
          color: false,
          timeoutMs: 20_000,
        });
      }),
    { code: job.code, tests: job.tests },
  );

const VARIES = /0x[0-9a-f]{6,}|ThreadId\(|\b\d+(\.\d+)?\s?(ns|µs|ms|s)\b/;

function judge(job: Job, r: Ran): string | null {
  if (job.native) return null;
  if (job.expect === 'fails') {
    if (r.compiled) return 'compiles in the page, but not with stable Rust';
    return job.errorCode === 'any' || r.messages.includes(`[${job.errorCode}]`)
      ? null
      : `fails without ${job.errorCode}`;
  }
  if (!r.compiled) return 'does not compile in the page';
  if (r.timedOut) return 'takes too long';
  if (job.expect === 'panics') return r.code === 0 ? 'does not panic' : null;
  if (r.code !== 0) return `ends with ${r.code}`;
  if (job.expect === 'passes') return /[1-9]\d* passed/.test(r.stdout) ? null : 'runs no tests';
  const want = job.recorded?.stdout ?? '';
  if (!job.tests && r.stdout !== want && !VARIES.test(want))
    return `prints something else:\n${r.stdout}\ninstead of\n${want}`;
  return null;
}

function checkLinks() {
  const pages = globSync('dist/**/*.html').filter((p) => !p.includes('toolchain'));
  const ids = new Map<string, Set<string>>();
  const idsOf = (file: string) => {
    let found = ids.get(file);
    if (!found) {
      found = new Set(Array.from(readFileSync(file, 'utf8').matchAll(/\sid="([^"]+)"/g), (m) => m[1]));
      ids.set(file, found);
    }
    return found;
  };
  for (const page of pages) {
    for (const [, link] of readFileSync(page, 'utf8').matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
      const [path, hash] = link.split('#');
      let file = `dist${path.replace(/^\/ferrust/, '')}`;
      if (file.endsWith('/')) file += 'index.html';
      if (!path.startsWith('/ferrust/') || !existsSync(file)) report(`${page} links to ${link}`);
      else if (hash && !idsOf(file).has(hash)) report(`${page} links to ${link}, which has no such heading`);
    }
  }
  console.log(`${pages.length} pages, links checked`);
  return pages.map((p) =>
    p
      .replace(/^dist/, '')
      .replace(/index\.html$/, '')
      .replaceAll('\\', '/'),
  );
}

const server = await serve(4330);
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const paths = checkLinks();

if (!only.length) {
  for (const width of WIDTHS) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    let at = '';
    page.on('pageerror', (e) => report(`${at} at ${width} px: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && !/404/.test(at) && report(`${at}: ${m.text()}`));
    for (at of paths) {
      await page.goto(SITE + at);
      // Activities only start when they are seen.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 1500) {
          scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 15));
        }
      });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 0) report(`${at} is ${over} px too wide at ${width} px`);
    }
    await page.close();
  }
  console.log(`Pages opened at ${WIDTHS.join(', ')} px`);
}

const page = await browser.newPage();
await page.goto(`${SITE}/`);
await page.evaluate(async () => {
  await navigator.serviceWorker.register('/ferrust/sw.js');
  await navigator.serviceWorker.ready;
});
await page.reload();
let done = 0;
for (const job of jobs) {
  const r = await run(page, job);
  const problem = judge(job, r);
  if (problem) report(`${job.where} ${problem}\n${r.messages.slice(0, 700)}${r.stderr.slice(0, 400)}`);
  if (++done % 50 === 0) console.log(`${done} of ${jobs.length} programs`);
}
console.log(`${jobs.length} programs, ${problems.length} problems`);
await browser.close();
server.close();
process.exit(problems.length ? 1 : 0);
