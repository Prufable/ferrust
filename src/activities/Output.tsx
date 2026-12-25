import type { Recorded } from '../lib/recorded.ts';
import { DOWNLOAD_MB, playgroundUrl, type Result } from '../runner/runner.ts';
import { type useRunner, useRunnerState } from './useRunner.ts';

/** The compiler's messages and the program's output. */
export function Output({ result }: { result: Recorded | Result }) {
  const timedOut = 'timedOut' in result && result.timedOut;
  const printed =
    result.stdout + (result.stderr && result.stdout && !result.stdout.endsWith('\n') ? '\n' : '');
  return (
    <div className="output" role="status">
      {result.messages.trim() && (
        <div className={result.compiled ? 'soft' : 'bad'}>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: 'inherit', lineHeight: 'inherit' }}>
            {result.messages.trim()}
          </pre>
        </div>
      )}
      {(printed || result.stderr) && (
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: 'inherit', lineHeight: 'inherit' }}>
          {printed}
          {result.stderr && <span className={result.code === 0 ? 'soft' : 'bad'}>{result.stderr}</span>}
        </pre>
      )}
      {timedOut && <p className="bad">Stopped after 10 seconds.</p>}
      {result.compiled && !printed && !result.stderr && !timedOut && (
        <span className="soft">It compiled and ran, and printed nothing.</span>
      )}
    </div>
  );
}

/** What is happening with the compiler: asking to load it, loading, or why it could not. */
export function RunnerNotes({ runner, code }: { runner: ReturnType<typeof useRunner>; code: string }) {
  const state = useRunnerState();
  if (runner.asking) {
    return (
      <div className="output" style={{ whiteSpace: 'normal', fontSize: 17 }}>
        <p>
          <strong>Load the Rust compiler?</strong> It downloads about {DOWNLOAD_MB} MB once, then stays in
          this browser. Your code is compiled on your own machine. The page reloads once to get ready.
        </p>
        <div className="row" style={{ marginTop: 12 }}>
          <button type="button" className="btn main" onClick={runner.agree}>
            Load it
          </button>
          <button type="button" className="btn quiet" onClick={runner.decline}>
            Not now
          </button>
        </div>
      </div>
    );
  }
  if (runner.error) {
    return (
      <p role="alert">
        <span className="bad">{runner.error}</span>{' '}
        <a href={playgroundUrl(code)} target="_blank" rel="noreferrer">
          Open this code in the Rust Playground
        </a>
        , which runs it on a server.
      </p>
    );
  }
  if (runner.busy) {
    return (
      <p className="soft" role="status">
        {state.status === 'loading'
          ? `${state.text.replace(/\.$/, '')}. The first time takes a while.`
          : 'Compiling'}
      </p>
    );
  }
  return null;
}
