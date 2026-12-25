import { useEffect } from 'react';
import type { ChapterLink } from '../lib/course.ts';
import { to, toChapter } from '../lib/url.ts';
import { progress } from '../progress/store.ts';
import { useProgress } from '../progress/useProgress.ts';

/** Marks a chapter as finished, and leads to the next one. */
export default function Finish({ slug, next }: { slug: string; next: ChapterLink | null }) {
  const done = useProgress().chapters[slug]?.value ?? false;
  useEffect(() => progress.visit(slug), [slug]);
  return (
    <div className="row done-row">
      <a
        className="btn main"
        href={next ? toChapter(next.slug) : to('/progress/')}
        onClick={() => !done && progress.finishChapter(slug)}
      >
        {next ? `${done ? 'Next' : 'Finish, then'}: ${next.title}` : 'Finish the course'}
      </a>
      <button type="button" className="btn quiet" onClick={() => progress.finishChapter(slug, !done)}>
        {done ? 'Mark as not finished' : 'Mark as finished'}
      </button>
    </div>
  );
}
