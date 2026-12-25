/**
 * Counts visits with Umami, without cookies. Sends the page and a few named events, never code, answers or
 * anything typed.
 *
 * This replaces Umami's own script, which browsers block once a page is isolated for the compiler.
 */
const WEBSITE = 'a0c15f0d-3af5-4344-8cdc-869cd9ab0e48';
const ENDPOINT = 'https://gateway.umami.is/api/send';
const HOST = 'prufable.github.io';

export type VisitEvent = 'chapter-finished' | 'exercise-solved' | 'compiler-loaded';

/** Umami's reply, which ties the events of one visit together. */
let visit: string | undefined;

export async function count(name?: VisitEvent, data?: Record<string, string>): Promise<void> {
  if (location.hostname !== HOST || navigator.webdriver || navigator.doNotTrack === '1') return;
  try {
    const answer = await fetch(ENDPOINT, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', ...(visit ? { 'x-umami-cache': visit } : {}) },
      body: JSON.stringify({
        type: 'event',
        payload: {
          website: WEBSITE,
          hostname: HOST,
          language: navigator.language,
          referrer: document.referrer,
          screen: `${screen.width}x${screen.height}`,
          title: document.title,
          url: location.pathname,
          name,
          data,
        },
      }),
    });
    visit = (await answer.json()).cache;
  } catch {
    // Offline or blocked. A lost count does not matter.
  }
}
