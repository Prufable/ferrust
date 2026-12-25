const base = import.meta.env.BASE_URL.replace(/\/$/, '');

/** A link inside the site, wherever it is hosted. */
export const to = (path: string): string => `${base}${path}`;
export const toChapter = (slug: string): string => to(`/learn/${slug}/`);
