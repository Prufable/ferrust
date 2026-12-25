import type { ChapterLink } from '../lib/course.ts';
import type { Part } from '../lib/parts.ts';
import { to, toChapter } from '../lib/url.ts';
import { useProgress } from '../progress/useProgress.ts';

interface Props {
  chapters: ChapterLink[];
  parts: Part[];
}

/** The chapter to go on with: the one opened last, or the first one not finished. */
export function useNext(chapters: ChapterLink[]) {
  const mine = useProgress();
  const isDone = (slug: string) => mine.chapters[slug]?.value ?? false;
  const last = chapters.find((c) => c.slug === mine.last?.value);
  const from = last ? chapters.indexOf(last) : 0;
  const next =
    chapters.slice(from).find((c) => !isDone(c.slug)) ?? chapters.find((c) => !isDone(c.slug)) ?? chapters[0];
  return { next, isDone, started: Boolean(last), done: chapters.filter((c) => isDone(c.slug)).length };
}

export function StartButtons({ chapters }: Pick<Props, 'chapters'>) {
  const { next, started } = useNext(chapters);
  return (
    <div className="go">
      <a className="btn main" href={toChapter(next.slug)}>
        {started ? `Continue: ${next.title}` : 'Start the course'}
      </a>
      <a className="btn quiet" href={to('/chapters/')}>
        See all chapters
      </a>
    </div>
  );
}

export function CourseMap({ chapters, parts }: Props) {
  const { next, isDone, started, done } = useNext(chapters);
  return (
    <section aria-label="Course map">
      <div className="count">
        <div className="big">{chapters.length}</div>
        <p>
          chapters, one line each.
          <br />
          <span className="soft">
            {done === 0 ? 'A finished chapter turns black.' : `You have finished ${done}.`}
          </span>
        </p>
      </div>
      <div className="map">
        {parts.map((part) => {
          const list = chapters.filter((c) => c.part === part.number);
          if (list.length === 0) return null;
          return (
            <a key={part.number} href={`${to('/chapters/')}#part-${part.number}`}>
              <span className="bars" aria-hidden="true">
                {list.map((c) => (
                  <i
                    key={c.slug}
                    className={started && c === next ? 'now' : isDone(c.slug) ? 'done' : undefined}
                  />
                ))}
              </span>
              <span className="label">
                <span className="name">{part.name}</span>
                <span className="soft">
                  {list[0].number} to {list.at(-1)?.number}
                </span>
              </span>
            </a>
          );
        })}
      </div>
    </section>
  );
}

export function ChapterList({ chapters, parts }: Props) {
  const { isDone } = useNext(chapters);
  return (
    <div className="parts">
      {parts.map((part) => (
        <section className="part" key={part.number} id={`part-${part.number}`}>
          <div>
            <h2>{part.name}</h2>
            <p className="soft">{part.about}</p>
          </div>
          <ol>
            {chapters
              .filter((c) => c.part === part.number)
              .map((c) => (
                <li key={c.slug}>
                  <a href={toChapter(c.slug)}>
                    <span className="soft">{c.number}</span>
                    <span>{c.title}</span>
                    <span className="state">{isDone(c.slug) ? 'Finished' : `${c.minutes} min`}</span>
                  </a>
                </li>
              ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

/** The thin row of lines above a chapter. */
export function Strip({ chapters, now }: { chapters: ChapterLink[]; now: string }) {
  const { isDone, done } = useNext(chapters);
  const number = chapters.find((c) => c.slug === now)?.number;
  return (
    <div
      className="strip"
      role="img"
      aria-label={`Chapter ${number} of ${chapters.length}. ${done} finished.`}
    >
      {chapters.map((c) => (
        <i key={c.slug} className={c.slug === now ? 'now' : isDone(c.slug) ? 'done' : undefined} />
      ))}
    </div>
  );
}
