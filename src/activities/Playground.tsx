import { useEffect, useState } from 'react';
import { progress } from '../progress/store.ts';
import { useProgress } from '../progress/useProgress.ts';
import { fromHash, toHash } from '../runner/share.ts';
import Editor from './Editor.tsx';
import { Output, RunnerNotes } from './Output.tsx';
import { useRunner } from './useRunner.ts';

const ID = 'playground';
const START = `fn main() {
    let words = ["ownership", "borrowing", "lifetimes"];
    for (i, word) in words.iter().enumerate() {
        println!("{i} {word}");
    }
}
`;

/** An empty page for any program. The code is kept as a draft, or comes from a link. */
export default function Playground() {
  const draft = useProgress().drafts[ID]?.value;
  const [shared, setShared] = useState<string | null>(null);
  const [copied, setCopied] = useState('');
  const code = shared ?? (draft || START);
  const program = useRunner(ID, () => ({ code }));
  const tests = useRunner(`${ID}-tests`, () => ({ code, tests: true }));
  const [last, setLast] = useState<'program' | 'tests'>('program');
  const runner = last === 'program' ? program : tests;

  useEffect(() => {
    void fromHash(location.hash).then(setShared);
  }, []);

  function change(next: string) {
    progress.saveDraft(ID, next === START ? '' : next);
    if (shared === null) return;
    setShared(null);
    history.replaceState(null, '', location.pathname);
  }
  function run(kind: 'program' | 'tests') {
    setLast(kind);
    (kind === 'program' ? program : tests).run();
  }
  async function share() {
    const url = `${location.origin}${location.pathname}${await toHash(code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied('Link copied.');
    } catch {
      history.replaceState(null, '', url);
      setCopied('The link is in the address bar.');
    }
  }

  return (
    <section className="block" id={ID} aria-label="Playground">
      <Editor code={code} label="Rust program" onChange={change} onRun={() => run('program')} />
      <div className="row acts">
        <button type="button" className="btn main" onClick={() => run('program')} disabled={runner.busy}>
          Run
        </button>
        <button type="button" className="btn" onClick={() => run('tests')} disabled={runner.busy}>
          Run tests
        </button>
        <button type="button" className="btn" onClick={() => void share()}>
          Copy link
        </button>
        {code !== START && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              change(START);
              program.clear();
              tests.clear();
            }}
          >
            Reset
          </button>
        )}
      </div>
      <p className="soft" role="status">
        {copied}
      </p>
      <RunnerNotes runner={runner} code={code} />
      {runner.result && <Output result={runner.result} />}
    </section>
  );
}
