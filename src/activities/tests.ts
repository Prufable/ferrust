import type { Result } from '../runner/runner.ts';

/** Reads what Rust's test harness printed. */
export function readTests(r: Pick<Result, 'compiled' | 'stdout' | 'code' | 'timedOut'>): {
  passed: boolean;
  summary: string;
} {
  if (!r.compiled) return { passed: false, summary: 'The code does not compile.' };
  if (r.timedOut) return { passed: false, summary: 'The tests exceeded the time limit.' };
  const total = Number(r.stdout.match(/running (\d+) tests?/)?.[1] ?? 0);
  const ok = r.stdout.match(/\.\.\. ok$/gm)?.length ?? 0;
  if (r.code === 0 && total > 0 && ok === total) {
    return { passed: true, summary: total === 1 ? 'The test passed.' : `All ${total} tests passed.` };
  }
  return { passed: false, summary: `A test failed. ${ok} of ${total} passed.` };
}
