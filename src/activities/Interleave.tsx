import { useState } from 'react';
import { progress } from '../progress/store.ts';
import { Html } from './Html.tsx';
import { begin, canRun, everything, isOver, isTrue, run } from './schedule.ts';
import type { Activity } from './types.ts';

type Props = Extract<Activity, { kind: 'interleave' }>;

/** The reader is the scheduler, and tries to make the bug happen. */
export function Interleave({ block, won }: Props) {
  const [s, setS] = useState(() => begin(block));
  const over = isOver(block, s);
  const stuck = !over && !block.threads.some((t, i) => t.steps.some((_, step) => canRun(block, s, i, step)));
  const found = block.bug === 'stuck' ? stuck : over && isTrue(block.bug, {}, everything(s));

  function choose(thread: number, step: number) {
    const next = run(block, s, thread, step);
    setS(next);
    if (isOver(block, next) && block.bug !== 'stuck') {
      progress.answer(block.id, isTrue(block.bug, {}, everything(next)));
    }
  }

  return (
    <section className="block" id={block.id} aria-label={block.title}>
      <h3>{block.title}</h3>
      <div className="vars" aria-live="polite">
        {Object.entries(everything(s)).map(([k, v]) => (
          <span key={k}>
            {k} = {v}
          </span>
        ))}
      </div>
      <div className="threads">
        {block.threads.map((t, i) => (
          <div key={t.name}>
            <h4 style={{ margin: '0 0 8px', fontWeight: 600, fontSize: 16 }}>Thread {t.name}</h4>
            <ol className="steps">
              {t.steps.map((step, j) => (
                <li key={step.label}>
                  <button
                    type="button"
                    className={`pick ${s.past[i].includes(j) ? 'past' : ''}`}
                    disabled={!canRun(block, s, i, j)}
                    onClick={() => choose(i, j)}
                  >
                    {step.label}
                  </button>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      <p className="say" role="status">
        {found ? (
          <>
            <strong className="good">Failure reproduced.</strong> <Html html={won} />
          </>
        ) : over || stuck ? (
          <strong>
            {stuck ? 'No thread can continue.' : 'This schedule does not fail. Try another order.'}
          </strong>
        ) : (
          <span className="soft">Select the step that runs next.</span>
        )}
      </p>
      <div className="row acts">
        <button type="button" className="btn" onClick={() => setS(begin(block))}>
          Reset
        </button>
      </div>
    </section>
  );
}
