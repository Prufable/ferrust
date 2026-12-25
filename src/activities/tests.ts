import type { Result } from '../runner/runner.ts';

/** Reads what Rust's test harness printed. */
export function readTests(r: Pick<Result, 'compiled' | 'stdout' | 'code' | 'timedOut'>): {
  passed: boolean;
  summary: string;
} {
  if (!r.compiled) return { passed: false, summary: 'It does not compile yet.' };
  if (r.timedOut) return { passed: false, summary: 'It ran for too long.' };
  const total = Number(r.stdout.match(/running (\d+) tests?/)?.[1] ?? 0);
  const ok = r.stdout.match(/\.\.\. ok$/gm)?.length ?? 0;
  if (r.code === 0 && total > 0 && ok === total) {
    return { passed: true, summary: total === 1 ? 'The test passes.' : `All ${total} tests pass.` };
  }
  return { passed: false, summary: `${ok} of ${total} tests passed before it stopped.` };
}
