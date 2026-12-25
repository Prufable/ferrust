import { useRef, useState } from 'react';
import type { ChapterLink } from '../lib/course.ts';
import type { Part } from '../lib/parts.ts';
import { to, toChapter } from '../lib/url.ts';
import { progress } from '../progress/store.ts';
import type { Entry } from '../progress/types.ts';
import { useProgress } from '../progress/useProgress.ts';
import { useNext } from './CourseMap.tsx';

interface Props {
  chapters: ChapterLink[];
  parts: Part[];
  /** Every exercise in the course. */
  exercises: { id: string; title: string }[];
  /** Quiz questions, including predictions. */
  questions: number;
}

export default function ProgressPage({ chapters, parts, exercises, questions }: Props) {
  const mine = useProgress();
  const { next, isDone, started, done } = useNext(chapters);
  const [note, setNote] = useState('');
  const [sure, setSure] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const solved = exercises.filter((e) => mine.exercises[e.id]?.value).length;
  const answers = Object.values(mine.answers) as Entry<boolean>[];
  const right = answers.filter((a) => a.value).length;
  const begun = exercises.filter((e) => mine.drafts[e.id]?.value && !mine.exercises[e.id]?.value);

  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(mine, null, 1)], { type: 'application/json' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: 'ferrust-progress.json' });
    link.click();
    URL.revokeObjectURL(url);
  }
  async function add(chosen: File | undefined) {
    if (!chosen) return;
    try {
      const data = JSON.parse(await chosen.text());
      if (data?.version !== 1) throw new Error();
      progress.add(data);
      setNote('The file was combined with the progress in this browser.');
    } catch {
      setNote('This file does not contain Ferrust progress.');
    }
  }

  return (
    <>
      <dl className="totals">
        {[
          ['Chapters completed', done, chapters.length],
          ['Exercises solved', solved, exercises.length],
          ['Questions answered correctly at the first attempt', right, questions],
        ].map(([label, n, of]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <span className="big">{n}</span> <span className="soft">of {of}</span>
            </dd>
          </div>
        ))}
      </dl>
      {done < chapters.length && (
        <div className="row">
          <a className="btn main" href={toChapter(next.slug)}>
            {started ? `Continue: ${next.title.replaceAll('`', '')}` : 'Start the course'}
          </a>
        </div>
      )}
      <section className="section">
        <h2>Parts</h2>
        <ul className="rows">
          {parts.map((part) => {
            const list = chapters.filter((c) => c.part === part.number);
            const n = list.filter((c) => isDone(c.slug)).length;
            return (
              <li key={part.number}>
                <a href={`${to('/chapters/')}#part-${part.number}`}>
                  <span>{part.name}</span>
                  <span className="soft">
                    {n} of {list.length}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </section>
      {begun.length > 0 && (
        <section className="section">
          <h2>Exercises in progress</h2>
          <ul className="rows">
            {begun.map((e) => (
              <li key={e.id}>
                <a href={`${toChapter(e.id.split('/')[0])}#${e.id}`}>
                  <span>{e.title}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="section">
        <h2>Your data</h2>
        <p>
          Progress is stored in this browser only. To use another device, export a file there and import it
          here. Importing combines both, and the most recent change of each entry is kept. Sign-in with GitHub
          and Google is planned.
        </p>
        <div className="row">
          <button type="button" className="btn quiet" onClick={download}>
            Export
          </button>
          <button type="button" className="btn quiet" onClick={() => file.current?.click()}>
            Import
          </button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            hidden
            aria-label="Progress file"
            onChange={(e) => {
              void add(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {sure ? (
            <>
              <button
                type="button"
                className="btn quiet bad"
                onClick={() => {
                  progress.clear();
                  setSure(false);
                  setNote('All progress was deleted.');
                }}
              >
                Delete permanently
              </button>
              <button type="button" className="btn quiet" onClick={() => setSure(false)}>
                Cancel
              </button>
            </>
          ) : (
            <button type="button" className="btn quiet" onClick={() => setSure(true)}>
              Delete
            </button>
          )}
        </div>
        <p role="status">{sure ? 'This deletes all progress and all edited code.' : note}</p>
      </section>
    </>
  );
}
