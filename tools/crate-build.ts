/** Builds the crates chapters use, once, so examples can be compiled one by one with rustc. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const DIR = '.cache/crates';

const MANIFEST = `[package]
name = "crates"
version = "0.0.0"
edition = "2024"

[lints.cargo]
unused_dependencies = "allow"

[dependencies]
anyhow = "1"
crossbeam = "0.8"
futures-util = "0.3"
itertools = "0.15"
parking_lot = "0.12"
proc-macro2 = "1"
quote = "1"
rand = "0.8"
rayon = "1"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
syn = { version = "3", features = ["full", "extra-traits"] }
thiserror = "2"
tokio = { version = "1", features = ["rt-multi-thread", "macros", "time", "sync", "io-util"] }
tokio-stream = "0.1"
`;

let built: Promise<Map<string, string>> | null = null;

async function build(): Promise<Map<string, string>> {
  mkdirSync(`${DIR}/src`, { recursive: true });
  writeFileSync(`${DIR}/Cargo.toml`, MANIFEST);
  writeFileSync(`${DIR}/src/lib.rs`, '');
  const out = execFileSync('cargo', ['build', '--message-format=json', '--quiet'], {
    cwd: DIR,
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  });
  const files = new Map<string, string>();
  for (const line of out.split('\n').filter(Boolean)) {
    const m = JSON.parse(line);
    if (m.reason !== 'compiler-artifact') continue;
    const file = m.filenames.find((f: string) => /\.(rlib|so|dylib|dll)$/.test(f));
    if (file) files.set(m.target.name.replaceAll('-', '_'), file);
  }
  return files;
}

export async function crateFlags(crates: string[]): Promise<string[]> {
  built ??= build();
  const files = await built;
  return [
    // Each crate has a folder of its own.
    ...[...new Set([...files.values()].map(dirname))].flatMap((dir) => ['-L', `dependency=${dir}`]),
    ...crates.flatMap((c) => {
      const file = files.get(c.replaceAll('-', '_'));
      if (!file) throw new Error(`No crate called ${c}. Add it to tools/crate-build.ts.`);
      return ['--extern', `${c.replaceAll('-', '_')}=${file}`];
    }),
  ];
}
