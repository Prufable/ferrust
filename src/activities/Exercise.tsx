import { lazy, Suspense, useState } from 'react';
import { withTests } from '../lib/recorded.ts';
import { progress } from '../progress/store.ts';
import { useProgress } from '../progress/useProgress.ts';
import type { Result } from '../runner/runner.ts';
import { Code, Html } from './Html.tsx';
import { Output, RunnerNotes } from './Output.tsx';
import { readTests } from './tests.ts';
import type { Activity } from './types.ts';
import { useRunner } from './useRunner.ts';

const Editor = lazy(() => import('./Editor.tsx'));

type Props = Extract<Activity, { kind: 'exercise' }>;

/** Code to finish or repair, checked by tests that run in the page. */
export function Exercise({ block, html, solutionHtml, hintHtml }: Props) {
  const mine = useProgress();
  const code = mine.drafts[block.id]?.value || block.starter;
  const solved = mine.exercises[block.id]?.value ?? false;
  const [open, setOpen] = useState(false);
  const [help, setHelp] = useState<'hint' | 'solution' | null>(null);
  const runner = useRunner(
    block.id,
    () => ({ code: withTests(code, block.tests), tests: true }),
    (r) => {
      if (readTests(r).passed) progress.solveExercise(block.id);
    },
  );
  const tests = runner.result && readTests(runner.result);
  const editing = open || code !== block.starter;

  return (
    <section className="block" id={block.id} aria-label={`Exercise: ${block.title}`}>
      <h3>
        {block.title}
        {solved && <span className="good"> Solved</span>}
      </h3>
      {editing ? (
        <Suspense fallback={<Code html={html} />}>
          <Editor
            code={code}
            label={block.title}
            onChange={(c) => progress.saveDraft(block.id, c === block.starter ? '' : c)}
            onRun={runner.run}
          />
        </Suspense>
      ) : (
        <Code html={html} />
      )}
      {tests && (
        <p role="status">
          <strong className={tests.passed ? 'good' : 'bad'}>{tests.summary}</strong>
        </p>
      )}
      {runner.result && !tests?.passed && <Output result={shorten(runner.result)} />}
      <RunnerNotes runner={runner} code={withTests(code, block.tests)} />
      {help === 'hint' && <Html className="say" html={hintHtml} />}
      {help === 'solution' && <Code html={solutionHtml} />}
      <div className="row acts">
        {editing ? (
          <button type="button" className="btn main" onClick={runner.run} disabled={runner.busy}>
            Check my answer
          </button>
        ) : (
          <button type="button" className="btn main" onClick={() => setOpen(true)}>
            Start
          </button>
        )}
        {hintHtml && help === null && (
          <button type="button" className="btn" onClick={() => setHelp('hint')}>
            Hint
          </button>
        )}
        <button
          type="button"
          className="btn"
          onClick={() => setHelp(help === 'solution' ? null : 'solution')}
          aria-expanded={help === 'solution'}
        >
          {help === 'solution' ? 'Hide the solution' : 'Solution'}
        </button>
        {code !== block.starter && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              progress.saveDraft(block.id, '');
              runner.clear();
            }}
          >
            Start again
          </button>
        )}
      </div>
    </section>
  );
}

/** The test harness repeats itself. Readers only need what failed. */
const shorten = (r: Result): Result => ({
  ...r,
  stdout: r.stdout.replace(/^\s*running \d+ tests?\n/m, '').replace(/\ntest result:[\s\S]*$/, '\n'),
});
