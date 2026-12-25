import { type Chapter, parseChapter } from './chapter.ts';
import { PARTS } from './parts.ts';

const files = import.meta.glob<string>('/content/*/*.md', { query: '?raw', import: 'default', eager: true });

export const chapters: Chapter[] = Object.entries(files)
  .map(([path, text]) => parseChapter(text, path))
  .sort((a, b) => a.number - b.number);

export interface ChapterLink {
  number: number;
  slug: string;
  title: string;
  part: number;
  minutes: number;
}

export const chapterLinks: ChapterLink[] = chapters.map(({ number, slug, title, part, minutes }) => ({
  number,
  slug,
  title,
  part,
  minutes,
}));

export { PARTS };
