import { useEffect, useRef } from 'react';
import { mountEditor } from './codemirror.ts';

interface Props {
  code: string;
  label: string;
  onChange: (code: string) => void;
  onRun: () => void;
}

/** The code editor. Loaded only when a reader starts to edit. */
export default function Editor({ code, label, onChange, onRun }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const calls = useRef({ onChange, onRun });
  calls.current = { onChange, onRun };
  const editor = useRef<ReturnType<typeof mountEditor> | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: made once; later code arrives below
  useEffect(() => {
    if (!box.current) return;
    editor.current = mountEditor(box.current, code, label, {
      change: (c) => calls.current.onChange(c),
      run: () => calls.current.onRun(),
    });
    return () => editor.current?.destroy();
  }, []);

  useEffect(() => editor.current?.set(code), [code]);

  return <div ref={box} />;
}
