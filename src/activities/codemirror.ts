import { indentWithTab } from '@codemirror/commands';
import { rust } from '@codemirror/lang-rust';
import { HighlightStyle, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { minimalSetup } from 'codemirror';

const quiet = HighlightStyle.define([
  { tag: [tags.keyword, tags.definitionKeyword, tags.modifier, tags.controlKeyword], fontWeight: '600' },
  { tag: [tags.string, tags.character, tags.comment], color: 'var(--soft)' },
]);

const look = EditorView.theme({
  '.cm-content': { fontFamily: 'var(--mono)', padding: '14px 0', caretColor: 'var(--ink)' },
  '.cm-line': { padding: '0 16px' },
  '.cm-scroller': { lineHeight: '1.75', fontVariantLigatures: 'none' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
    background: 'var(--row) !important',
  },
  '.cm-cursor': { borderLeftColor: 'var(--ink)' },
});

export function mountEditor(
  parent: HTMLElement,
  code: string,
  label: string,
  on: { change: (code: string) => void; run: () => void },
) {
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: code,
      extensions: [
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              on.run();
              return true;
            },
          },
          // Tab indents; Escape then Tab leaves the editor.
          indentWithTab,
        ]),
        minimalSetup,
        rust(),
        indentUnit.of('    '),
        syntaxHighlighting(quiet),
        look,
        EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: 'false' }),
        EditorView.updateListener.of((u) => u.docChanged && on.change(u.state.doc.toString())),
      ],
    }),
  });
  return {
    destroy: () => view.destroy(),
    /** Replaces the text, unless the reader's own typing already made it so. */
    set(next: string) {
      const now = view.state.doc.toString();
      if (next !== now) view.dispatch({ changes: { from: 0, to: now.length, insert: next } });
    },
  };
}
