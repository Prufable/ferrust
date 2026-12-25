/** HTML made from our own chapters while the site is built. */
export const Html = ({ html, className }: { html: string; className?: string }) => (
  <span className={className} dangerouslySetInnerHTML={{ __html: html }} />
);

export const Code = ({ html }: { html: string }) => (
  // biome-ignore lint/a11y/noNoninteractiveTabindex: wide code scrolls, and keyboards need to reach it
  <pre tabIndex={0}>
    <code dangerouslySetInnerHTML={{ __html: html }} />
  </pre>
);
