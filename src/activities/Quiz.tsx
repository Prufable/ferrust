import { useState } from 'react';
import { progress } from '../progress/store.ts';
import { Html } from './Html.tsx';
import type { Activity } from './types.ts';

type Props = Extract<Activity, { kind: 'quiz' }>;

/** Three short questions. Each explains itself once answered. */
export function Quiz({ block, html }: Props) {
  const [picks, setPicks] = useState<Record<number, number>>({});

  return (
    <section className="block quiz" id={block.id} aria-label="Review questions">
      {html.map((q, i) => {
        const pick = picks[i];
        const answered = pick !== undefined;
        const { options } = block.questions[i];
        return (
          <fieldset key={q.question}>
            <legend>
              <Html html={q.question} />
            </legend>
            {q.options.map((option, j) => {
              const mark =
                answered && options[j].right ? 'Correct' : answered && pick === j ? 'Incorrect' : '';
              return (
                <button
                  key={option}
                  type="button"
                  className="pick"
                  disabled={answered}
                  onClick={() => {
                    setPicks({ ...picks, [i]: j });
                    progress.answer(`${block.id}/${i + 1}`, options[j].right);
                  }}
                >
                  {mark && <b className={mark === 'Incorrect' ? 'bad' : 'good'}>{mark}</b>}
                  <Html html={option} />
                </button>
              );
            })}
            <div role="status">{answered && <Html className="say" html={q.why} />}</div>
          </fieldset>
        );
      })}
    </section>
  );
}
