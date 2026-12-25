/**
 * Fetches the Rust compiler that runs in the page into public/toolchain.
 *
 * It is Rust in the Browser by Ryan Buckley (Apache-2.0), taken from its published site at a fixed commit.
 * Only the crates that chapters use are kept: the full set is 124 MB.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { CRATES } from './crates.ts';

const REPO = 'https://github.com/ryancbuckley/rust-playground-inbrowser-site';
const COMMIT = '47377dd2ff6b725548e7847e7bd9a37efeed2c96';
const CACHE = '.cache/toolchain';
const OUT = 'public/toolchain';

const git = (...args: string[]) => execFileSync('git', ['-C', CACHE, ...args], { stdio: 'inherit' });

if (!existsSync(`${CACHE}/.git`)) {
  mkdirSync(CACHE, { recursive: true });
  git('init', '-q');
  git('remote', 'add', 'origin', REPO);
}
if (!existsSync(`${CACHE}/dist/rustc.wasm.gz`)) {
  console.log('Downloading the compiler (about 190 MB, once)');
  git('fetch', '-q', '--depth', '1', 'origin', COMMIT);
  git('checkout', '-q', 'FETCH_HEAD');
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(`${OUT}/dist/crates`, { recursive: true });
for (const path of [
  'browser-kernel',
  'kernel',
  'dist/rustc.wasm.gz',
  'dist/wild.wasm.gz',
  'dist/sysroot.bundle',
  'dist/licenses.html',
  'dist/toolchain.json',
]) {
  cpSync(`${CACHE}/${path}`, `${OUT}/${path}`, { recursive: true });
}

// Show what a failing test printed. A panic ends the program here, so the harness cannot print it later.
const worker = `${OUT}/kernel/kernel-worker.js`;
const source = readFileSync(worker, 'utf8');
const patch = (text: string, from: string, by: string) => {
  if (!text.includes(from)) throw new Error(`The compiler worker has changed: ${from} is gone.`);
  return text.replace(from, by);
};
// Nightly already uses the next borrow checker and trait solver. Chapters describe stable Rust, so use its ones.
const patched = patch(
  patch(source, '"--force-run-in-process"]', '"--force-run-in-process", "--nocapture"]'),
  '"-Zthreads=1"',
  '"-Zthreads=1", "-Zpolonius=off", "-Znext-solver=coherence"',
);
writeFileSync(worker, patched);

// Programs that use proc-macro2 import this function, although only macros inside rustc ever call it.
const threads = `${OUT}/browser-kernel/thread-worker.js`;
writeFileSync(
  threads,
  patch(
    readFileSync(threads, 'utf8'),
    'env: { memory }',
    'env: { memory, __rustc_proc_macro_dispatch: () => 0 }',
  ),
);

interface Index {
  crates: { name: string; version: string; id: string }[];
  externs: Record<string, string[]>;
  files: Record<string, { crate: string; packed: number }>;
}
const index: Index = JSON.parse(readFileSync(`${CACHE}/dist/crates/index.json`, 'utf8'));
const keep = new Set(CRATES);
index.files = Object.fromEntries(
  Object.entries(index.files).filter(([, f]) => keep.has(f.crate.split(' ')[0])),
);
index.crates = index.crates.filter((c) => keep.has(c.name));
index.externs = Object.fromEntries(
  Object.entries(index.externs).filter(([, files]) => files.every((f) => f in index.files)),
);
for (const name of Object.keys(index.files)) {
  cpSync(`${CACHE}/dist/crates/${name}.gz`, `${OUT}/dist/crates/${name}.gz`);
}
writeFileSync(`${OUT}/dist/crates/index.json`, JSON.stringify(index));

const megabytes = Object.values(index.files).reduce((n, f) => n + f.packed, 0) / 1e6;
console.log(
  `Compiler ready, with ${index.crates.length} crates (${megabytes.toFixed(0)} MB, loaded when used)`,
);
