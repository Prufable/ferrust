import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import * as runner from '../runner/runner.ts';

const idle: runner.RunnerState = { status: 'idle' };
export const useRunnerState = (): runner.RunnerState =>
  useSyncExternalStore(runner.subscribe, runner.getState, () => idle);

/**
 * Runs code for one activity. `asking` is true while the reader has yet to agree to the first download.
 */
export function useRunner(id: string, request: () => runner.Request, onResult?: (r: runner.Result) => void) {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<runner.Result | null>(null);
  const [error, setError] = useState('');
  // Always the reader's latest code, also when a run was started by an earlier render.
  const latest = useRef({ request, onResult });
  latest.current = { request, onResult };

  async function run() {
    if (busy) return;
    if (!runner.isSupported()) {
      setError('This browser cannot run the compiler.');
      return;
    }
    if (!runner.hasAgreed()) {
      setAsking(true);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const r = await runner.compile(latest.current.request(), id);
      setResult(r);
      latest.current.onResult?.(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  }

  // Goes on by itself after the one reload that the first run needs.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the page opens
  useEffect(() => {
    // After this render, so the saved draft has been read.
    if (runner.takeResume(id)) setTimeout(() => void run());
  }, []);

  return {
    busy,
    asking,
    result,
    error,
    run: () => void run(),
    agree: () => {
      runner.agree();
      setAsking(false);
      void run();
    },
    decline: () => setAsking(false),
    clear: () => {
      setResult(null);
      setError('');
    },
  };
}
