/**
 * Compiles and runs Rust inside the page.
 *
 * Activities only use `compile`, `subscribe` and `prepare`, so the compiler behind them can be replaced
 * without touching a single chapter.
 */
import { to } from '../lib/url.ts';
import { count } from '../lib/visits.ts';
import { RESUME } from './resume.ts';

export interface Request {
  code: string;
  tests?: boolean;
  /** Milliseconds the program may run for. */
  limit?: number;
}

export interface Result {
  compiled: boolean;
  /** The compiler's messages. */
  messages: string;
  stdout: string;
  stderr: string;
  code: number;
  ms: number;
  timedOut: boolean;
}

export type RunnerState =
  | { status: 'idle' }
  | { status: 'loading'; text: string }
  | { status: 'ready' }
  | { status: 'failed'; text: string };

/** Roughly what the first run downloads. Shown to the reader before it starts. */
export const DOWNLOAD_MB = 58;

const AGREED = 'ferrust.compiler';
const OUTPUT_LIMIT = 200_000;

let state: RunnerState = { status: 'idle' };
let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let nextId = 1;
const listeners = new Set<() => void>();
const waiting = new Map<
  number,
  { result: Result; resolve: (r: Result) => void; reject: (e: Error) => void }
>();

function setState(next: RunnerState) {
  state = next;
  for (const l of listeners) l();
}

export const getState = (): RunnerState => state;
export const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const hasAgreed = (): boolean => localStorage.getItem(AGREED) === 'yes';
export const agree = (): void => localStorage.setItem(AGREED, 'yes');

/** Whether this browser can run the compiler at all. */
export const isSupported = (): boolean =>
  isSecureContext &&
  'serviceWorker' in navigator &&
  'DecompressionStream' in window &&
  'WebAssembly' in window;

/**
 * The compiler uses threads, which browsers only allow on isolated pages. A service worker adds the
 * headers that GitHub Pages cannot send, so the first run has to reload the page once.
 */
async function isolate(resume: string): Promise<never> {
  if (sessionStorage.getItem(RESUME)) {
    sessionStorage.removeItem(RESUME);
    throw new Error('This browser does not let the page run a compiler.');
  }
  await navigator.serviceWorker.register(to('/sw.js'), { updateViaCache: 'none' });
  await navigator.serviceWorker.ready;
  sessionStorage.setItem(RESUME, resume);
  location.reload();
  return new Promise(() => {});
}

/** The activity that asked for the reload, once. It should run again by itself. */
export function takeResume(id: string): boolean {
  if (sessionStorage.getItem(RESUME) !== id || !crossOriginIsolated) return false;
  sessionStorage.removeItem(RESUME);
  return true;
}

function start(): Promise<void> {
  return new Promise((resolve, reject) => {
    setState({ status: 'loading', text: 'Loading the compiler' });
    worker = new Worker(to('/toolchain/kernel/kernel-worker.js'), { type: 'module' });
    worker.onerror = () => fail('The compiler could not start.');
    worker.onmessage = ({ data: m }) => {
      const run = waiting.get(m.id);
      if (m.type === 'ready') {
        setState({ status: 'ready' });
        void count('compiler-loaded');
        resolve();
      } else if (m.type === 'status' && state.status === 'loading') {
        setState({ status: 'loading', text: m.text });
      } else if (m.type === 'error') {
        if (run) {
          waiting.delete(m.id);
          run.reject(new Error(m.text));
        } else fail(m.text);
      } else if (!run) {
        return;
      } else if (m.type === 'output') {
        const key = m.stream === 'compiler' ? 'messages' : (m.stream as 'stdout' | 'stderr');
        if (run.result[key].length < OUTPUT_LIMIT) run.result[key] += m.text;
      } else if (m.type === 'done') {
        if (m.stage === 'compile') run.result.compiled = m.code === 0;
        run.result.code = m.code;
        run.result.ms = m.ms;
        run.result.timedOut = !!m.timedOut;
        if (m.stage === 'run' || !m.runs) {
          waiting.delete(m.id);
          // How a panic ends here. The panic's own message has already been printed.
          run.result.stderr = run.result.stderr.replace(/error: the program trapped \(unreachable\)\n/, '');
          run.resolve(run.result);
        }
      }
    };
    const fail = (text: string) => {
      worker?.terminate();
      worker = null;
      ready = null;
      setState({ status: 'failed', text });
      for (const run of waiting.values()) run.reject(new Error(text));
      waiting.clear();
      reject(new Error(text));
    };
  });
}

/** Loads the compiler. `resume` names the activity to go on with if the page has to reload. */
export async function prepare(resume: string): Promise<void> {
  if (!isSupported()) throw new Error('This browser cannot run the compiler.');
  if (!crossOriginIsolated) await isolate(resume);
  ready ??= start();
  await ready;
}

export async function compile(request: Request, resume: string): Promise<Result> {
  await prepare(resume);
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const result: Result = {
      compiled: false,
      messages: '',
      stdout: '',
      stderr: '',
      code: -1,
      ms: 0,
      timedOut: false,
    };
    waiting.set(id, { result, resolve, reject });
    worker?.postMessage({
      type: 'run',
      id,
      source: request.code,
      tests: request.tests,
      edition: '2024',
      color: false,
      timeoutMs: request.limit ?? 10_000,
    });
  });
}

/** The official playground, for browsers that cannot run the compiler. It uses a server. */
export const playgroundUrl = (code: string): string =>
  `https://play.rust-lang.org/?version=stable&mode=debug&edition=2024&code=${encodeURIComponent(code)}`;
