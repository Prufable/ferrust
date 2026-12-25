import { Marked } from 'marked';
import { type BundledLanguage, createCssVariablesTheme, createHighlighter } from 'shiki';

const highlighter = await createHighlighter({
  themes: [createCssVariablesTheme({ name: 'ferrust', variablePrefix: '--c-' })],
  langs: ['rust', 'cpp', 'toml', 'bash'],
});

const LANGS: Record<string, BundledLanguage> = {
  sh: 'bash',
  bash: 'bash',
  rust: 'rust',
  cpp: 'cpp',
  c: 'cpp',
  toml: 'toml',
};

const CLASSES: [RegExp, string][] = [
  [/token-keyword/, 'k'],
  [/token-string/, 's'],
  [/token-comment/, 'c'],
];

const toText = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

/** One HTML string per line. Highlighting is weight and grey only: colour is kept for ownership. */
export function highlightLines(code: string, lang: string): string[] {
  const known = LANGS[lang];
  if (!known) return code.split('\n').map(toText);
  const { tokens } = highlighter.codeToTokens(code, { lang: known, theme: 'ferrust' });
  return tokens.map((line) =>
    line
      .map((t) => {
        const cls = CLASSES.find(([re]) => re.test(t.color ?? ''))?.[1];
        // Operators count as keywords here, but bold arrows and ampersands are only noise.
        if (cls === 'k' && !/\w/.test(t.content)) return toText(t.content);
        return cls ? `<span class="${cls}">${toText(t.content)}</span>` : toText(t.content);
      })
      .join(''),
  );
}

export const highlight = (code: string, lang: string): string => highlightLines(code, lang).join('\n');

export const slugify = (s: string): string =>
  s
    .toLowerCase()
    .replace(/<[^>]+>|&[a-z#\d]+;/g, '')
    .replace(/[^\w]+/g, '-')
    .replace(/^-|-$/g, '');

const base = import.meta.env.BASE_URL.replace(/\/$/, '');

const marked = new Marked({
  renderer: {
    heading({ tokens, depth }) {
      const text = this.parser.parseInline(tokens);
      return `<h${depth} id="${slugify(text)}">${text}</h${depth}>\n`;
    },
    /** `/learn/moves/` means a page of this site, wherever it is hosted. */
    link({ href, tokens }) {
      const url = href.startsWith('/') ? `${base}${href}` : href;
      return `<a href="${url}">${this.parser.parseInline(tokens)}</a>`;
    },
    table(token) {
      const row = (cells: typeof token.header, tag: string) =>
        `<tr>${cells.map((c) => `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`).join('')}</tr>`;
      const body = token.rows.map((r) => row(r, 'td')).join('');
      return `<div class="table"><table><thead>${row(token.header, 'th')}</thead><tbody>${body}</tbody></table></div>`;
    },
  },
});

export const markdown = (text: string): string => marked.parse(text, { async: false });
export const inline = (text: string): string => marked.parseInline(text, { async: false });
