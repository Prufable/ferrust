import { lazy, Suspense, useState } from 'react';
import { progress } from '../progress/store.ts';
import { useProgress } from '../progress/useProgress.ts';
import { Code } from './Html.tsx';
import { Output, RunnerNotes } from './Output.tsx';
import type { Activity } from './types.ts';
import { useRunner } from './useRunner.ts';

const Editor = lazy(() => import('./Editor.tsx'));

type Props = Extract<Activity, { kind: 'run' }>;

/** A program to run, edit and run again. With `predict`, the reader guesses first. */
export function Run({ block, html, saved }: Props) {
  const draft = useProgress().drafts[block.id]?.value;
  const code = draft || block.code;
  const edited = code !== block.code;
  const [editing, setEditing] = useState(false);
  const [showSaved, setShowSaved] = useState(false);
  const [guess, setGuess] = useState<boolean | null>(null);
  const runner = useRunner(block.id, () => ({ code, tests: block.tests }));

  const compiles = block.expect !== 'fails';
  const waiting = block.predict && guess === null && !edited;

  function run() {
    if (!edited && saved) setShowSaved(true);
    else runner.run();
  }
  function change(next: string) {
    progress.saveDraft(block.id, next === block.code ? '' : next);
    setShowSaved(false);
  }

  const title = block.title ?? (block.predict ? 'Does this program compile?' : undefined);
  const result = runner.result && edited ? runner.result : showSaved && !edited ? saved : null;

  return (
    <section className="block" id={block.id} aria-label={title ?? 'Example'}>
      {title && <h3>{title}</h3>}
      {editing || edited ? (
        <Suspense fallback={<Code html={html} />}>
          <Editor code={code} label={title ?? 'Example code'} onChange={change} onRun={run} />
        </Suspense>
      ) : (
        <Code html={html} />
      )}
      {waiting ? (
        <div className="row acts">
          {[true, false].map((yes) => (
            <button
              key={String(yes)}
              type="button"
              className="btn"
              onClick={() => {
                setGuess(yes);
                setShowSaved(true);
                progress.answer(block.id, yes === compiles);
              }}
            >
              {yes ? 'It compiles' : 'It does not compile'}
            </button>
          ))}
        </div>
      ) : (
        <>
          {block.predict && guess !== null && !edited && (
            <p role="status">
              <strong className={guess === compiles ? 'good' : 'bad'}>
                {guess === compiles ? 'Correct.' : 'Incorrect.'}
              </strong>{' '}
              {compiles ? 'The program compiles.' : 'The compiler rejects this program.'}
            </p>
          )}
          {result && <Output result={result} />}
          {block.native && (result || edited) && <p className="soft">{block.native}</p>}
          <RunnerNotes runner={runner} code={code} />
          <div className="row acts">
            <button type="button" className="btn main" onClick={run} disabled={runner.busy}>
              {compiles || edited ? 'Run' : 'Compile'}
            </button>
            {!editing && !edited && (
              <button type="button" className="btn" onClick={() => setEditing(true)}>
                Edit
              </button>
            )}
            {edited && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  change(block.code);
                  runner.clear();
                }}
              >
                Reset
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
