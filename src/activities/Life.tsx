import { Fragment, useState } from 'react';
import { Html } from './Html.tsx';
import type { Activity } from './types.ts';

type Props = Extract<Activity, { kind: 'life' }>;

const NAMES = { own: 'Owner', shared: 'Shared borrow', mut: 'Mutable borrow' } as const;

/** Code with a line beside it for each value: it starts where the value does and ends where it moves or drops. */
export function Life({ block, lines, notes }: Props) {
  const [step, setStep] = useState(0);
  const now = notes[step];
  const count = block.lines.length;
  const kinds = [...new Set(block.lines.map((l) => l.kind))];

  return (
    <section className="block" aria-label="Ownership, step by step">
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: wide code scrolls, and keyboards need to reach it */}
      <div className="life" tabIndex={0}>
        <div
          className="grid"
          style={{
            gridTemplateColumns: `repeat(${count}, minmax(clamp(12px, 3vw, 26px), auto)) clamp(22px, 4vw, 40px) minmax(max-content, 1fr)`,
            gridTemplateRows: `24px repeat(${lines.length}, 34px)`,
          }}
        >
          {block.lines.map((l, i) => (
            <Fragment key={`${l.name}${l.from}`}>
              <b className={l.kind} style={{ gridArea: `1 / ${i + 1}` }}>
                {l.name}
              </b>
              <i className={l.kind} style={{ gridArea: `${l.from + 1} / ${i + 1} / ${l.to + 2} / ${i + 2}` }}>
                <span className="sr">
                  {NAMES[l.kind]} {l.name}, lines {l.from} to {l.to}
                </span>
              </i>
            </Fragment>
          ))}
          {lines.map((html, i) => {
            const on = now?.line === i + 1 ? ' on' : '';
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: lines never move
              <Fragment key={i}>
                <span className={`n${on}`} style={{ gridArea: `${i + 2} / ${count + 1}` }}>
                  {i + 1}
                </span>
                <span
                  className={`l${on}`}
                  style={{ gridArea: `${i + 2} / ${count + 2}` }}
                  dangerouslySetInnerHTML={{ __html: html || ' ' }}
                />
              </Fragment>
            );
          })}
        </div>
      </div>
      <div className="legend">
        {kinds.map((k) => (
          <span key={k}>
            <i className={k} />
            {NAMES[k]}
          </span>
        ))}
      </div>
      {now && (
        <>
          <p className="say" aria-live="polite">
            <strong>Line {now.line}.</strong> <Html html={now.html} />
          </p>
          <Stepper step={step} count={notes.length} onStep={setStep} />
        </>
      )}
    </section>
  );
}

export function Stepper({
  step,
  count,
  onStep,
}: {
  step: number;
  count: number;
  onStep: (n: number) => void;
}) {
  return (
    <div className="row acts">
      <button type="button" className="btn main" onClick={() => onStep((step + 1) % count)}>
        {step === count - 1 ? 'Start again' : 'Next step'}
      </button>
      <button type="button" className="btn" onClick={() => onStep(step - 1)} disabled={step === 0}>
        Back
      </button>
      <span className="soft">
        {step + 1} of {count}
      </span>
    </div>
  );
}
