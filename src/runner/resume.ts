/** Where the activity to go on with is kept, while the page reloads for the compiler. */
export const RESUME = 'ferrust.resume';

/** Activities start when they come into view, so the page has to go back to the one that asked. */
export function returnToActivity(): void {
  const id = sessionStorage.getItem(RESUME);
  if (!id) return;
  history.scrollRestoration = 'manual';
  document.getElementById(id)?.scrollIntoView({ block: 'center' });
}
